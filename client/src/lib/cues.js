// "Cue" = satu baris naskah yang dijadwalkan tampil sebagai subtitle sebelum suara direkam.
const wordCount = (s) => s.split(/\s+/).filter(Boolean).length;

/**
 * Jadwalkan baris naskah berdasarkan kecepatan baca (kata/detik).
 * Jika fitTo diisi, jadwal diregangkan/dipadatkan agar selesai tepat di detik itu.
 */
export function buildCues(lines, { start = 0.5, wps = 2.5, gap = 0.35, fitTo = null } = {}) {
  const durs = lines.map((l) => Math.max(1, wordCount(l) / wps + 0.3));
  let scale = 1;
  if (fitTo != null) {
    const total = durs.reduce((a, b) => a + b, 0) + gap * Math.max(0, lines.length - 1);
    const avail = Math.max(1, fitTo - start);
    scale = avail / total;
  }
  let t = start;
  return lines.map((text, i) => {
    const d = durs[i] * scale;
    const cue = { id: Math.random().toString(36).slice(2, 10), text, start: round2(t), end: round2(t + d) };
    t += d + gap * scale;
    return cue;
  });
}

const round2 = (n) => Math.round(n * 100) / 100;

/** Subtitle memakai jadwal naskah bila belum ada suara AI (hanya rekaman dubbing atau belum ada klip). */
export const usesCues = (clips, cues) => cues.length > 0 && clips.every((c) => c.source === "dub");

/** Ubah cue menjadi bentuk "klip" agar bisa dipotong oleh buildSubtitleChunks. */
export const cuesAsClips = (cues) => cues.map((c) => ({ id: c.id, text: c.text, start: c.start, duration: c.end - c.start, words: [] }));
