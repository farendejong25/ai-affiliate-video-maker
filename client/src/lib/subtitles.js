// Membuat potongan subtitle yang sinkron dengan narasi.
// Jika provider memberi timing per kata (Edge/ElevenLabs) dipakai langsung,
// jika tidak, timing diestimasi proporsional terhadap panjang kata.

export function estimateWords(text, duration) {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const lead = Math.min(0.1, duration * 0.03);
  const usable = Math.max(0.1, duration - lead * 2);
  // bobot: panjang kata + jeda untuk tanda baca
  const weights = tokens.map((t) => t.length + 2 + (/[.,!?;:]$/.test(t) ? 4 : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  let t = lead;
  return tokens.map((tok, i) => {
    const d = (weights[i] / total) * usable;
    const w = { text: tok, start: t, end: t + d };
    t += d;
    return w;
  });
}

/** Gabungkan token asli (dengan tanda baca) dengan timing dari provider bila jumlahnya cocok. */
function alignWords(text, words, duration) {
  if (!words?.length) return estimateWords(text, duration);
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === words.length) return words.map((w, i) => ({ ...w, text: tokens[i] }));
  // Pencocokan longgar: tempelkan tanda baca dari token asli bila kata sama
  const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  let ti = 0;
  return words.map((w) => {
    const nw = norm(w.text);
    for (let j = ti; j < Math.min(tokens.length, ti + 4); j++) {
      if (norm(tokens[j]) === nw) { ti = j + 1; return { ...w, text: tokens[j] }; }
    }
    return w;
  });
}

export function clipWords(clip) {
  return alignWords(clip.text, clip.words, clip.duration);
}

/** @returns {{id:string,text:string,start:number,end:number}[]} waktu absolut di timeline */
export function buildSubtitleChunks(clips, maxWords = 4) {
  const chunks = [];
  for (const clip of clips) {
    const words = clipWords(clip);
    let group = [];
    const flush = () => {
      if (!group.length) return;
      chunks.push({
        id: `${clip.id}-${chunks.length}`,
        text: group.map((w) => w.text).join(" "),
        start: clip.start + group[0].start,
        end: clip.start + group[group.length - 1].end,
      });
      group = [];
    };
    for (const w of words) {
      group.push(w);
      if (group.length >= maxWords || /[.!?,;:]$/.test(w.text)) flush();
    }
    flush();
  }
  chunks.sort((a, b) => a.start - b.start);
  // Isi celah kecil agar subtitle tidak berkedip, dan cegah tumpang-tindih
  for (let i = 0; i < chunks.length; i++) {
    const next = chunks[i + 1];
    if (!next) continue;
    if (next.start - chunks[i].end < 0.35) chunks[i].end = next.start;
    if (chunks[i].end > next.start) chunks[i].end = next.start;
  }
  return chunks;
}
