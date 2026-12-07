// Renderer teks bersama untuk preview (canvas) dan export (PNG overlay).
// Semua ukuran dalam piksel referensi output 1080x1920, lalu diskalakan.
import { fontWeightFor } from "./fonts.js";

export const OUT_W = 1080;
export const OUT_H = 1920;

function hexToRgba(hex, alpha = 1) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function wrapLines(ctx, text, maxWidth) {
  const out = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${line} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) line = test;
      else { out.push(line); line = words[i]; }
    }
    out.push(line);
  }
  return out;
}

/**
 * Hitung tata letak teks. Mengembalikan bounding box (dalam koordinat canvas W×H).
 * style: { fontFamily, fontSize, bold, color, mode: 'plain'|'outline'|'box', strokeColor,
 *          boxColor, boxOpacity, x, y (0..1, titik tengah), maxWidth (0..1), uppercase, shadow }
 */
export function layoutText(ctx, text, style, W, H) {
  const k = W / OUT_W;
  const fontSize = style.fontSize * k;
  const weight = fontWeightFor(style.fontFamily, style.bold);
  const font = `${weight} ${fontSize}px "${style.fontFamily}", "Noto Color Emoji", "Apple Color Emoji", sans-serif`;
  ctx.font = font;
  const content = style.uppercase ? text.toUpperCase() : text;
  const maxW = (style.maxWidth ?? 0.86) * W;
  const lines = wrapLines(ctx, content, maxW);
  const lineH = fontSize * 1.2;
  const widths = lines.map((l) => ctx.measureText(l).width);
  const textW = Math.max(1, ...widths);
  const textH = lineH * lines.length;
  const padX = style.mode === "box" ? fontSize * 0.45 : 0;
  const padY = style.mode === "box" ? fontSize * 0.25 : 0;
  const stroke = style.mode === "outline" ? Math.max(2, fontSize * 0.12) : 0;
  const shadow = style.shadow ? fontSize * 0.12 : 0;
  const margin = Math.ceil(stroke + shadow + 2);
  const boxW = textW + padX * 2;
  const boxH = textH + padY * 2;
  const cx = style.x * W;
  const cy = style.y * H;
  const left = cx - boxW / 2;
  const top = cy - boxH / 2;
  return {
    font, fontSize, lines, widths, lineH, padX, padY, stroke, shadow, style,
    box: { left, top, width: boxW, height: boxH },
    // area gambar termasuk outline/bayangan
    bounds: { left: Math.floor(left - margin), top: Math.floor(top - margin), width: Math.ceil(boxW + margin * 2), height: Math.ceil(boxH + margin * 2) },
  };
}

/** Gambar layout. dx/dy = offset (untuk render ke canvas yang dipotong). */
export function drawLayout(ctx, L, dx = 0, dy = 0) {
  const s = L.style;
  ctx.save();
  ctx.translate(-dx, -dy);
  ctx.font = L.font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  const cx = L.box.left + L.box.width / 2;

  if (s.mode === "box") {
    ctx.fillStyle = hexToRgba(s.boxColor || "#000000", s.boxOpacity ?? 0.7);
    const r = L.fontSize * 0.25;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(L.box.left, L.box.top, L.box.width, L.box.height, r);
    else ctx.rect(L.box.left, L.box.top, L.box.width, L.box.height);
    ctx.fill();
  }

  L.lines.forEach((line, i) => {
    const y = L.box.top + L.padY + L.lineH * i + L.lineH / 2;
    if (s.shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = L.shadow;
      ctx.shadowOffsetY = L.shadow * 0.4;
    }
    if (L.stroke) {
      ctx.strokeStyle = s.strokeColor || "#000000";
      ctx.lineWidth = L.stroke * 2;
      ctx.strokeText(line, cx, y);
      ctx.shadowColor = "transparent";
    }
    ctx.fillStyle = s.color;
    ctx.fillText(line, cx, y);
    ctx.shadowColor = "transparent";
  });
  ctx.restore();
}

/** Gambar frame video ke canvas sesuai mode fit (sama seperti filter FFmpeg). */
export function drawVideoFrame(ctx, video, W, H, fit, blurCanvas) {
  const vw = video.videoWidth, vh = video.videoHeight;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  if (!vw || !vh) return;
  const cover = Math.max(W / vw, H / vh);
  const contain = Math.min(W / vw, H / vh);
  if (fit === "fill") {
    ctx.drawImage(video, (W - vw * cover) / 2, (H - vh * cover) / 2, vw * cover, vh * cover);
    return;
  }
  if (fit === "blur" && blurCanvas) {
    // blur murah: gambar kecil lalu diperbesar
    const bw = blurCanvas.width, bh = blurCanvas.height;
    const bctx = blurCanvas.getContext("2d");
    const c2 = Math.max(bw / vw, bh / vh);
    bctx.filter = "blur(2px)";
    bctx.drawImage(video, (bw - vw * c2) / 2, (bh - vh * c2) / 2, vw * c2, vh * c2);
    bctx.filter = "none";
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(blurCanvas, 0, 0, W, H);
  }
  ctx.drawImage(video, (W - vw * contain) / 2, (H - vh * contain) / 2, vw * contain, vh * contain);
}

/** Render teks ke PNG terpotong (untuk export). */
export async function renderTextPng(text, style, W = OUT_W, H = OUT_H) {
  const measure = document.createElement("canvas").getContext("2d");
  const L = layoutText(measure, text, style, W, H);
  const c = document.createElement("canvas");
  c.width = Math.max(1, L.bounds.width);
  c.height = Math.max(1, L.bounds.height);
  drawLayout(c.getContext("2d"), L, L.bounds.left, L.bounds.top);
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  return { blob, x: L.bounds.left, y: L.bounds.top };
}
