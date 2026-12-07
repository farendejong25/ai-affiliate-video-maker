// Utilitas audio untuk rekaman suara sendiri.

export async function decodeAudio(blob) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try {
    return await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    ctx.close();
  }
}

/** AudioBuffer -> WAV mono 16-bit (mudah di-seek di semua browser, aman untuk FFmpeg). */
export function encodeWav(buffer) {
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const mono = new Float32Array(len);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < len; i++) mono[i] += d[i] / buffer.numberOfChannels;
  }
  const out = new DataView(new ArrayBuffer(44 + len * 2));
  const str = (o, s) => [...s].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF"); out.setUint32(4, 36 + len * 2, true); str(8, "WAVE");
  str(12, "fmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, "data"); out.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) {
    const s = Math.max(-1, Math.min(1, mono[i]));
    out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([out], { type: "audio/wav" });
}

/** Cari awal & akhir suara (melewati hening di awal/akhir). */
export function detectSpeechBounds(buffer) {
  const sr = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const win = Math.floor(sr * 0.02);
  const rms = [];
  let peak = 0;
  for (let i = 0; i + win <= data.length; i += win) {
    let sum = 0;
    for (let j = i; j < i + win; j++) sum += data[j] * data[j];
    const v = Math.sqrt(sum / win);
    rms.push(v);
    if (v > peak) peak = v;
  }
  const thr = Math.max(0.008, peak * 0.08);
  const first = rms.findIndex((v) => v > thr);
  let last = -1;
  for (let i = rms.length - 1; i >= 0; i--) if (rms[i] > thr) { last = i; break; }
  if (first === -1) return { start: 0, end: buffer.duration };
  return {
    start: Math.max(0, first * 0.02 - 0.15),
    end: Math.min(buffer.duration, (last + 1) * 0.02 + 0.25),
  };
}

export function pickRecorderMime() {
  if (typeof MediaRecorder === "undefined") return null;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

export function micErrorMessage(e) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
    return "Browser tidak mengizinkan mikrofon di alamat ini. Buka aplikasi lewat http://localhost:5173 (bukan alamat IP), atau gunakan HTTPS.";
  if (e?.name === "NotAllowedError") return "Izin mikrofon ditolak. Klik ikon gembok di address bar, izinkan mikrofon, lalu coba lagi.";
  if (e?.name === "NotFoundError") return "Mikrofon tidak ditemukan. Sambungkan mikrofon atau earphone dengan mic.";
  if (e?.name === "NotReadableError") return "Mikrofon sedang dipakai aplikasi lain (Zoom/WhatsApp, dll). Tutup aplikasi itu lalu coba lagi.";
  return `Mikrofon tidak bisa dibuka: ${e?.message || e}`;
}
