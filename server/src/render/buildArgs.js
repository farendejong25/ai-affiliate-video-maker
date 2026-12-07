// Menyusun argumen FFmpeg untuk export 9:16, 30 FPS, MP4 (H.264 + AAC).
// Resolusi: HD 720x1280 (default) atau Full HD 1080x1920.
export const OUT_FPS = 30;
const RES = {
  720: { w: 720, h: 1280, maxrate: "5M", bufsize: "10M" },
  1080: { w: 1080, h: 1920, maxrate: "10M", bufsize: "20M" },
};

const num = (v, def, min, max) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
};
const f3 = (n) => Number(n).toFixed(3);

/**
 * @param {object} o
 * @param {string} o.video path video sumber
 * @param {boolean} o.videoHasAudio
 * @param {string|null} o.music path musik latar
 * @param {{path:string,start:number,speed?:number,srcStart?:number,srcEnd?:number|null}[]} o.clips voice-over
 * @param {{path:string,x:number,y:number,start:number,end:number}[]} o.overlays PNG teks/subtitle
 * @param {object} o.settings
 * @param {string} o.output
 */
export function buildFfmpegArgs({ video, videoHasAudio, music, clips, overlays, settings, output }) {
  const trimStart = num(settings.trimStart, 0, 0, 1e6);
  const duration = num(settings.duration, 0, 0.1, 600);
  const fit = ["blur", "fill", "fit"].includes(settings.fit) ? settings.fit : "blur";
  const vOrig = num(settings.originalVolume, 1, 0, 2);
  const vVoice = num(settings.voiceVolume, 1, 0, 2);
  const vMusic = num(settings.musicVolume, 0.3, 0, 2);
  const res = RES[Number(settings.resolution) === 1080 ? 1080 : 720];
  const OUT_W = res.w;
  const OUT_H = res.h;

  const args = ["-y", "-hide_banner", "-nostats", "-progress", "pipe:1"];
  args.push("-ss", f3(trimStart), "-t", f3(duration), "-i", video); // 0
  args.push("-f", "lavfi", "-t", f3(duration), "-i", "anullsrc=r=44100:cl=stereo"); // 1
  let idx = 2;

  const clipInputs = clips
    .filter((c) => c.start < duration)
    .map((c) => {
      args.push("-i", c.path);
      return { ...c, idx: idx++ };
    });

  let musicIdx = null;
  if (music) {
    args.push("-stream_loop", "-1", "-i", music);
    musicIdx = idx++;
  }

  const ovInputs = overlays
    .filter((o) => o.start < duration && o.end > o.start)
    .map((o) => {
      args.push("-i", o.path);
      return { ...o, idx: idx++ };
    });

  const f = [];
  // ---- Video ----
  const base = `[0:v]fps=${OUT_FPS},setpts=PTS-STARTPTS`;
  if (fit === "fill") {
    f.push(`${base},scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=increase,crop=${OUT_W}:${OUT_H},setsar=1[v0]`);
  } else if (fit === "fit") {
    f.push(
      `${base},scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=decrease,` +
        `pad=${OUT_W}:${OUT_H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1[v0]`
    );
  } else {
    f.push(`${base},split=2[bgsrc][fgsrc]`);
    f.push(
      `[bgsrc]scale=${OUT_W / 4}:${OUT_H / 4}:force_original_aspect_ratio=increase,crop=${OUT_W / 4}:${OUT_H / 4},` +
        `boxblur=10:2,scale=${OUT_W}:${OUT_H},setsar=1[bg]`
    );
    f.push(`[fgsrc]scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=decrease,setsar=1[fg]`);
    f.push(`[bg][fg]overlay=(W-w)/2:(H-h)/2[v0]`);
  }
  let last = "v0";
  ovInputs.forEach((o, i) => {
    const next = `v${i + 1}`;
    const x = Math.round(num(o.x, 0, -OUT_W, OUT_W * 2));
    const y = Math.round(num(o.y, 0, -OUT_H, OUT_H * 2));
    const s = f3(Math.max(0, o.start));
    const e = f3(Math.min(duration, o.end));
    f.push(`[${last}][${o.idx}:v]overlay=${x}:${y}:enable='between(t,${s},${e})':eof_action=repeat[${next}]`);
    last = next;
  });
  f.push(`[${last}]format=yuv420p[vout]`);

  // ---- Audio ----
  const fmt = "aformat=sample_rates=44100:channel_layouts=stereo";
  const mix = ["[1:a]"];
  if (videoHasAudio && vOrig > 0) {
    f.push(`[0:a]asetpts=PTS-STARTPTS,${fmt},volume=${vOrig}[aorig]`);
    mix.push("[aorig]");
  }
  clipInputs.forEach((c, i) => {
    const ms = Math.round(Math.max(0, c.start) * 1000);
    const speed = num(c.speed, 1, 0.5, 2);
    const s0 = num(c.srcStart, 0, 0, 1e5);
    const trim = c.srcEnd != null && Number.isFinite(Number(c.srcEnd)) && Number(c.srcEnd) > s0
      ? `atrim=start=${f3(s0)}:end=${f3(c.srcEnd)},asetpts=PTS-STARTPTS,`
      : s0 > 0 ? `atrim=start=${f3(s0)},asetpts=PTS-STARTPTS,` : "";
    const tempo = Math.abs(speed - 1) > 0.001 ? `atempo=${speed.toFixed(3)},` : "";
    f.push(`[${c.idx}:a]${trim}${tempo}${fmt},adelay=${ms}:all=1,volume=${vVoice}[avo${i}]`);
    mix.push(`[avo${i}]`);
  });
  if (musicIdx !== null && vMusic > 0) {
    f.push(`[${musicIdx}:a]${fmt},atrim=0:${f3(duration)},volume=${vMusic},afade=t=out:st=${f3(Math.max(0, duration - 1.5))}:d=1.5[amus]`);
    mix.push("[amus]");
  }
  f.push(`${mix.join("")}amix=inputs=${mix.length}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]`);

  args.push("-filter_complex", f.join(";"));
  args.push("-map", "[vout]", "-map", "[aout]");
  args.push(
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-maxrate", res.maxrate, "-bufsize", res.bufsize,
    "-profile:v", "high", "-level", "4.1",
    "-r", String(OUT_FPS), "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-ar", "44100",
    "-t", f3(duration), "-movflags", "+faststart", output
  );
  return args;
}
