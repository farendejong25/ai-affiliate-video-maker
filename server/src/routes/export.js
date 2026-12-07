import { Router } from "express";
import multer from "multer";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import crypto from "node:crypto";
import { buildFfmpegArgs } from "../render/buildArgs.js";
import { probeHasAudio } from "../render/ffmpeg.js";
import { createJob, getJob, runJob, cancelJob } from "../render/jobs.js";

const router = Router();
const ROOT = path.join(os.tmpdir(), "avm-jobs");
const MAX_MB = Number(process.env.MAX_UPLOAD_MB) || 500;

const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"];
const VIDEO_EXT = [".mp4", ".mov", ".webm", ".m4v"];

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => cb(null, req.jobDir),
    filename: (_req, file, cb) => cb(null, `${file.fieldname}-${crypto.randomUUID()}${path.extname(file.originalname || "").slice(0, 8)}`),
  }),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 400 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === "video") {
      const ok = VIDEO_TYPES.includes(file.mimetype) || VIDEO_EXT.includes(path.extname(file.originalname).toLowerCase());
      return ok ? cb(null, true) : cb(new Error("Format video harus MP4, MOV, atau WebM."));
    }
    if (file.fieldname === "overlays" && file.mimetype !== "image/png") return cb(new Error("Overlay harus PNG."));
    cb(null, true);
  },
}).fields([
  { name: "video", maxCount: 1 },
  { name: "music", maxCount: 1 },
  { name: "clips", maxCount: 100 },
  { name: "overlays", maxCount: 298 },
]);

router.post(
  "/",
  (req, _res, next) => {
    req.jobDir = path.join(ROOT, crypto.randomUUID());
    fs.mkdirSync(req.jobDir, { recursive: true });
    next();
  },
  (req, res, next) =>
    upload(req, res, (err) => {
      if (!err) return next();
      fs.rmSync(req.jobDir, { recursive: true, force: true });
      const msg = err.code === "LIMIT_FILE_SIZE" ? `File terlalu besar (maks ${MAX_MB} MB).` : err.message;
      res.status(400).json({ error: msg });
    }),
  async (req, res) => {
    const fail = (status, error) => {
      fs.rmSync(req.jobDir, { recursive: true, force: true });
      res.status(status).json({ error });
    };
    try {
      const files = req.files || {};
      const video = files.video?.[0];
      if (!video) return fail(400, "Video belum diunggah.");
      let config;
      try {
        config = JSON.parse(req.body.config || "{}");
      } catch {
        return fail(400, "Konfigurasi export tidak valid.");
      }
      const clipMeta = Array.isArray(config.clips) ? config.clips : [];
      const ovMeta = Array.isArray(config.overlays) ? config.overlays : [];
      const clips = (files.clips || []).map((f, i) => ({
        path: f.path,
        start: Number(clipMeta[i]?.start) || 0,
        speed: Number(clipMeta[i]?.speed) || 1,
        srcStart: Number(clipMeta[i]?.srcStart) || 0,
        srcEnd: clipMeta[i]?.srcEnd ?? null,
      }));
      const overlays = (files.overlays || []).map((f, i) => ({
        path: f.path,
        x: Number(ovMeta[i]?.x) || 0,
        y: Number(ovMeta[i]?.y) || 0,
        start: Number(ovMeta[i]?.start) || 0,
        end: Number(ovMeta[i]?.end) || 0,
      }));

      const job = createJob(req.jobDir);
      const output = path.join(req.jobDir, "output.mp4");
      const args = buildFfmpegArgs({
        video: video.path,
        videoHasAudio: await probeHasAudio(video.path),
        music: files.music?.[0]?.path || null,
        clips,
        overlays,
        settings: config.settings || {},
        output,
      });
      runJob(job, args, Math.max(0.1, Number(config.settings?.duration) || 1), output);
      res.json({ jobId: job.id });
    } catch (e) {
      console.error("[export]", e);
      fail(500, `Export gagal: ${e.message}`);
    }
  }
);

router.get("/:id", (req, res) => {
  const job = getJob(req.params.id);
  if (!job) return res.status(404).json({ error: "Job tidak ditemukan atau sudah kedaluwarsa." });
  res.json({ status: job.status, progress: job.progress, error: job.error });
});

router.get("/:id/download", (req, res) => {
  const job = getJob(req.params.id);
  if (!job || job.status !== "done") return res.status(404).json({ error: "Video belum siap." });
  res.download(job.output, `affiliate-video-${Date.now()}.mp4`);
});

router.delete("/:id", async (req, res) => {
  res.json({ ok: await cancelJob(req.params.id) });
});

export default router;
