import { useProject } from "../store/useProject.js";

export const FX_PRESETS = [
  { id: "none", label: "Suara asli", desc: "Tanpa perubahan suara" },
  { id: "female", label: "👩 Suara cewek", desc: "Nada & warna suara dinaikkan" },
  { id: "calm_male", label: "🧔 Cowok halus", desc: "Lebih rendah, hangat & menenangkan" },
];

export const isFxActive = (fx) => fx.studio || (fx.preset !== "none" && fx.strength > 0);
const fxKey = (fx, clip) => JSON.stringify([fx.preset, Math.round(fx.strength * 100), fx.studio, clip.url]);

/** Sumber audio yang dipakai preview & export (hasil efek bila sudah diproses). */
export const voiceSrc = (clip) => clip.fxUrl || clip.url;
export const voiceBlob = (clip) => clip.fxBlob || clip.blob;

async function processBlob(blob, fx, signal) {
  const fd = new FormData();
  fd.append("audio", blob, "voice.wav");
  fd.append("settings", JSON.stringify({ preset: fx.preset, strength: fx.strength, studio: fx.studio }));
  let res;
  try {
    res = await fetch("/api/voicefx", { method: "POST", body: fd, signal });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("Gagal terhubung ke server untuk memproses efek suara.");
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { msg = (await res.json()).error || msg; } catch { /* noop */ }
    throw new Error(msg);
  }
  return res.blob();
}

let inflight = null;

/**
 * Pastikan semua klip voice-over sudah diproses dengan efek terbaru.
 * Dipanggil otomatis saat pengaturan berubah dan sebelum export.
 */
export async function ensureVoiceFx() {
  inflight?.abort();
  const ctrl = new AbortController();
  inflight = ctrl;
  const { voiceFx: fx, clips } = useProject.getState();
  const active = isFxActive(fx);
  useProject.setState({ fxProcessing: true });
  try {
    for (const clip of clips) {
      const cur = useProject.getState().clips.find((c) => c.id === clip.id);
      if (!cur) continue;
      if (!active) {
        if (cur.fxUrl) {
          URL.revokeObjectURL(cur.fxUrl);
          useProject.getState().updateClip(cur.id, { fxUrl: null, fxBlob: null, fxKey: null });
        }
        continue;
      }
      const key = fxKey(fx, cur);
      if (cur.fxKey === key) continue;
      const out = await processBlob(cur.blob, fx, ctrl.signal);
      const latest = useProject.getState().clips.find((c) => c.id === cur.id);
      if (!latest || ctrl.signal.aborted) continue;
      if (latest.fxUrl) URL.revokeObjectURL(latest.fxUrl);
      useProject.getState().updateClip(cur.id, { fxUrl: URL.createObjectURL(out), fxBlob: out, fxKey: key });
    }
  } finally {
    if (inflight === ctrl) {
      inflight = null;
      useProject.setState({ fxProcessing: false });
    }
  }
}

/** True bila ada klip yang efeknya belum sesuai pengaturan terbaru. */
export function fxPending() {
  const { voiceFx: fx, clips } = useProject.getState();
  if (!isFxActive(fx)) return clips.some((c) => c.fxUrl);
  return clips.some((c) => c.fxKey !== fxKey(fx, c));
}
