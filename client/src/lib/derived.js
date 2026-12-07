import { buildSubtitleChunks } from "./subtitles.js";

let cache = { clips: null, maxWords: null, chunks: [] };

/** Subtitle chunks dengan memo sederhana (dipakai di loop render & komponen). */
export function getSubtitleChunks(clips, maxWords) {
  if (cache.clips !== clips || cache.maxWords !== maxWords) {
    cache = { clips, maxWords, chunks: buildSubtitleChunks(clips, maxWords) };
  }
  return cache.chunks;
}
