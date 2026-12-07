import { spawn } from "node:child_process";
import ffmpegStatic from "ffmpeg-static";

export const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg";

/** Cek apakah file video punya track audio. */
export function probeHasAudio(file) {
  return new Promise((resolve) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-i", file]);
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", () => resolve(/Stream #\d+:\d+.*Audio:/.test(err)));
    p.on("error", () => resolve(false));
  });
}
