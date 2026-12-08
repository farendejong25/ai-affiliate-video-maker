import { Router } from "express";
import multer from "multer";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { FFMPEG } from "../render/ffmpeg.js";
import { voiceFxFilter, FX_PRESETS } from "../render/voiceFx.js";

const router = Router();
const DIR = path.join(os.tmpdir(), "avm-fx");
await fs.mkdir(DIR, { recursive: true });

const upload = multer({
  dest: DIR,
  limits: { fileSize: 80 * 1024 * 1024, files: 1 },
});

router.post("/", upload.single("audio"), async (req, res) => {
  const input = req.file?.path;
  const output = path.join(DIR, `${crypto.randomUUID()}.wav`);
  const cleanup = () => Promise.all([input, output].filter(Boolean).map((p) => fs.rm(p, { force: true })));
  try {
    if (!input) return res.status(400).json({ error: "Audio belum dikirim." });
    let settings = {};
    try { settings = JSON.parse(req.body.settings || "{}"); } catch { /* default */ }
    if (!FX_PRESETS.includes(settings.preset)) settings.preset = "none";

    const args = ["-y", "-hide_banner", "-i", input, "-af", voiceFxFilter(settings), "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", output];
    const err = await new Promise((resolve) => {
      const p = spawn(FFMPEG, args);
      let log = "";
      p.stderr.on("data", (d) => (log = (log + d).slice(-2000)));
      const timer = setTimeout(() => p.kill("SIGKILL"), 120000);
      p.on("close", (code) => { clearTimeout(timer); resolve(code === 0 ? null : log); });
      p.on("error", (e) => { clearTimeout(timer); resolve(e.message); });
    });
    if (err) {
      console.error("[voicefx]", err);
      await cleanup();
      return res.status(500).json({ error: "Gagal memproses efek suara." });
    }
    res.type("audio/wav");
    res.sendFile(output, () => cleanup());
  } catch (e) {
    await cleanup();
    res.status(500).json({ error: `Gagal memproses efek suara: ${e.message}` });
  }
});

export default router;
