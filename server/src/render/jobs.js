import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { FFMPEG } from "./ffmpeg.js";

const jobs = new Map();
const TTL_MS = 60 * 60 * 1000;

export function createJob(dir) {
  const id = crypto.randomUUID();
  const job = { id, dir, status: "queued", progress: 0, error: null, output: null, proc: null, createdAt: Date.now() };
  jobs.set(id, job);
  return job;
}

export const getJob = (id) => jobs.get(id);

export function runJob(job, args, duration, output) {
  job.status = "rendering";
  const proc = spawn(FFMPEG, args);
  job.proc = proc;
  let stderr = "";
  proc.stdout.on("data", (d) => {
    const m = /out_time_(?:ms|us)=(\d+)/.exec(d.toString());
    if (m) job.progress = Math.min(0.99, Number(m[1]) / 1e6 / duration);
  });
  proc.stderr.on("data", (d) => {
    stderr = (stderr + d).slice(-4000);
  });
  proc.on("error", (e) => {
    job.status = "error";
    job.error = `FFmpeg gagal dijalankan: ${e.message}`;
  });
  proc.on("close", (code) => {
    job.proc = null;
    if (job.status === "cancelled") return;
    if (code === 0) {
      job.status = "done";
      job.progress = 1;
      job.output = output;
    } else {
      job.status = "error";
      job.error = "Render gagal. " + stderr.split("\n").filter(Boolean).slice(-3).join(" | ");
      console.error("[ffmpeg]", stderr);
    }
  });
}

export async function cancelJob(id) {
  const job = jobs.get(id);
  if (!job) return false;
  job.status = "cancelled";
  job.proc?.kill("SIGKILL");
  await removeJob(id);
  return true;
}

async function removeJob(id) {
  const job = jobs.get(id);
  if (!job) return;
  jobs.delete(id);
  await fs.rm(job.dir, { recursive: true, force: true }).catch(() => {});
}

// Bersihkan job lama
setInterval(() => {
  for (const [id, job] of jobs) if (Date.now() - job.createdAt > TTL_MS && !job.proc) removeJob(id);
}, 5 * 60 * 1000).unref();
