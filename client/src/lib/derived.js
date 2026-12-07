import { buildSubtitleChunks } from "./subtitles.js";
import { usesCues, cuesAsClips } from "./cues.js";

let cache = { clips: null, maxWords: null, cues: null, chunks: [] };

/** Subtitle chunks dengan memo sederhana (dipakai di loop render, timeline, panel, export). */
export function getSubtitleChunks(clips, maxWords, cues = []) {
  if (cache.clips !== clips || cache.maxWords !== maxWords || cache.cues !== cues) {
    const source = usesCues(clips, cues) ? cuesAsClips(cues) : clips.filter((c) => c.source !== "dub");
    cache = { clips, maxWords, cues, chunks: buildSubtitleChunks(source, maxWords) };
  }
  return cache.chunks;
}
