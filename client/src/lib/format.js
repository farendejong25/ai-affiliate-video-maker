export const uid = () => Math.random().toString(36).slice(2, 10);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const round1 = (n) => Math.round(n * 10) / 10;

export function fmtTime(sec, withMs = false) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const base = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return withMs ? `${base}.${Math.floor((sec % 1) * 10)}` : base;
}

export function fmtBytes(b) {
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}
