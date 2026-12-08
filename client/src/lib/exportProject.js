import { renderTextPng } from "./textRender.js";
import { getSubtitleChunks } from "./derived.js";
import { preloadFonts } from "./fonts.js";
import { ensureVoiceFx, voiceBlob } from "./voiceFx.js";
import { useProject } from "../store/useProject.js";

const MAX_OVERLAYS = 290;

/** Susun FormData untuk dikirim ke backend render. */
export async function buildExportForm(state) {
  await preloadFonts();
  await ensureVoiceFx(); // pastikan efek suara terbaru sudah diterapkan
  state = useProject.getState();
  const duration = state.trim.end - state.trim.start;
  const height = state.exportResolution === 1080 ? 1920 : 1280;
  const width = (height * 9) / 16;
  const fd = new FormData();
  fd.append("video", state.video.file, state.video.name);

  const overlays = [];
  const pushOverlay = async (text, style, start, end) => {
    if (!text.trim() || start >= duration || end <= start) return;
    const { blob, x, y } = await renderTextPng(text, style, width, height);
    overlays.push({ blob, meta: { x, y, start: Math.max(0, start), end: Math.min(duration, end) } });
  };
  for (const t of state.texts) await pushOverlay(t.text, t, t.start, t.end);
  if (state.subtitle.enabled) {
    for (const ch of getSubtitleChunks(state.clips, state.subtitle, state.cues)) await pushOverlay(ch.text, state.subtitle, ch.start, ch.end);
  }
  if (overlays.length > MAX_OVERLAYS) throw new Error("Terlalu banyak teks/subtitle. Naikkan jumlah kata per baris subtitle.");
  overlays.forEach((o, i) => fd.append("overlays", o.blob, `ov${i}.png`));

  const clips = state.clips.filter((c) => c.start < duration);
  const ext = (b) => ({ "audio/wav": "wav", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/webm": "webm", "audio/ogg": "ogg" })[b.type.split(";")[0]] || "audio";
  clips.forEach((c, i) => {
    const b = voiceBlob(c);
    fd.append("clips", b, `clip${i}.${ext(b)}`);
  });
  if (state.audio.music) fd.append("music", state.audio.music.file, state.audio.music.name);

  fd.append(
    "config",
    JSON.stringify({
      settings: {
        trimStart: state.trim.start,
        duration,
        fit: state.fit,
        resolution: height,
        originalVolume: state.audio.originalVolume,
        voiceVolume: state.audio.voiceVolume,
        musicVolume: state.audio.musicVolume,
      },
      clips: clips.map((c) => ({ start: c.start, speed: c.speed || 1, srcStart: c.srcStart || 0, srcEnd: c.srcEnd ?? null })),
      overlays: overlays.map((o) => o.meta),
    })
  );
  return fd;
}
