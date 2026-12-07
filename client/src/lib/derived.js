import { buildSubtitleChunks } from "./subtitles.js";
import { usesCues, cuesAsClips } from "./cues.js";

let cache = { clips: null, maxWords: null, split: null, cues: null, chunks: [] };

/** Subtitle chunks dengan memo sederhana (dipakai di loop render, timeline, panel, export). */
export function getSubtitleChunks(clips, subtitle, cues = []) {
  const { maxWords, split = "line" } = subtitle;
  if (cache.clips !== clips || cache.maxWords !== maxWords || cache.split !== split || cache.cues !== cues) {
    const source = usesCues(clips, cues) ? cuesAsClips(cues) : clips.filter((c) => c.source !== "dub");
    cache = { clips, maxWords, split, cues, chunks: buildSubtitleChunks(source, maxWords, split) };
  }
  return cache.chunks;
}
