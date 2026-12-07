import { estimateWords } from "./subtitles.js";

/**
 * Timing kata pada audio mentah berdasarkan tanda baris dari teleprompter.
 * marks[i] = detik saat baris i mulai dibaca (relatif awal rekaman).
 */
export function wordsFromLineMarks(lines, marks, total) {
  const words = [];
  lines.forEach((line, i) => {
    if (marks[i] == null) return;
    const start = marks[i];
    const end = marks.slice(i + 1).find((m) => m != null) ?? total;
    if (end - start < 0.15) return;
    for (const w of estimateWords(line, end - start)) words.push({ text: w.text, start: start + w.start, end: start + w.end });
  });
  return words;
}

/**
 * Hitung durasi di timeline & timing kata untuk klip rekaman berdasarkan
 * kecepatan (speed) dan potongan hening (srcStart..srcEnd).
 */
export function recordingTiming(clip) {
  const speed = clip.speed || 1;
  const srcStart = clip.trimSilence ? clip.bounds.start : 0;
  const srcEnd = clip.trimSilence ? clip.bounds.end : clip.rawDuration;
  const words = (clip.rawWords || [])
    .filter((w) => w.end > srcStart && w.start < srcEnd)
    .map((w) => ({
      text: w.text,
      start: (Math.max(w.start, srcStart) - srcStart) / speed,
      end: (Math.min(w.end, srcEnd) - srcStart) / speed,
    }));
  return { srcStart, srcEnd, duration: (srcEnd - srcStart) / speed, words };
}
