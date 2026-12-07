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
