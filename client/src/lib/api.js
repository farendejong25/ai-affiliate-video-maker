async function parseError(res) {
  try {
    const j = await res.json();
    return j.error || `HTTP ${res.status}`;
  } catch {
    return `Server tidak merespons dengan benar (HTTP ${res.status}). Pastikan backend berjalan.`;
  }
}

export async function fetchTtsConfig() {
  let res;
  try {
    res = await fetch("/api/tts/config");
  } catch {
    throw new Error("Tidak dapat terhubung ke backend. Jalankan server terlebih dahulu.");
  }
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

const ttsCache = new Map();

/** Generate TTS. Hasil: { blob, url, words, duration } */
export async function synthesize({ text, character, speed, provider }, signal) {
  const key = JSON.stringify([text, character, speed, provider]);
  if (ttsCache.has(key)) return ttsCache.get(key);
  let res;
  try {
    res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, character, speed, provider }),
      signal,
    });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("Gagal terhubung ke server TTS.");
  }
  if (!res.ok) throw new Error(await parseError(res));
  const json = await res.json();
  const bytes = Uint8Array.from(atob(json.audioBase64), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: json.mime });
  const duration = await audioDuration(blob);
  const out = { blob, url: URL.createObjectURL(blob), words: json.words || [], duration };
  ttsCache.set(key, out);
  return out;
}

export async function audioDuration(blob) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    ctx.close();
    return buf.duration;
  } catch {
    return new Promise((resolve, reject) => {
      const a = new Audio(URL.createObjectURL(blob));
      a.onloadedmetadata = () => resolve(a.duration);
      a.onerror = () => reject(new Error("Audio tidak dapat dibaca."));
    });
  }
}

/** Upload proyek untuk dirender. onUpload(0..1) */
export function startExport(formData, onUpload) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/export");
    xhr.upload.onprogress = (e) => e.lengthComputable && onUpload(e.loaded / e.total);
    xhr.onload = () => {
      let j = {};
      try { j = JSON.parse(xhr.responseText); } catch { /* noop */ }
      if (xhr.status >= 200 && xhr.status < 300 && j.jobId) resolve(j.jobId);
      else reject(new Error(j.error || `Upload gagal (HTTP ${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("Koneksi ke server terputus saat upload."));
    xhr.send(formData);
  });
}

export async function getExportStatus(jobId) {
  const res = await fetch(`/api/export/${jobId}`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export const cancelExport = (jobId) => fetch(`/api/export/${jobId}`, { method: "DELETE" }).catch(() => {});
export const downloadUrl = (jobId) => `/api/export/${jobId}/download`;
