export const FONTS = [
  { family: "Inter", weights: [400, 800] },
  { family: "Poppins", weights: [400, 800] },
  { family: "Montserrat", weights: [400, 800] },
  { family: "Bebas Neue", weights: [400] },
  { family: "Anton", weights: [400] },
  { family: "Playfair Display", weights: [400, 800] },
];

export const fontWeightFor = (family, bold) => {
  const f = FONTS.find((x) => x.family === family);
  if (!f || f.weights.length === 1) return f?.weights[0] ?? 400;
  return bold ? Math.max(...f.weights) : Math.min(...f.weights);
};

/** Pastikan semua font siap sebelum digambar ke canvas. */
export function preloadFonts() {
  const jobs = [];
  for (const f of FONTS) for (const w of f.weights) jobs.push(document.fonts.load(`${w} 48px "${f.family}"`));
  return Promise.allSettled(jobs).then(() => document.fonts.ready);
}
