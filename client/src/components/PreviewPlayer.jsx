import React, { useEffect, useRef, useState } from "react";
import { useProject } from "../store/useProject.js";
import { usePlaybackEngine } from "../hooks/usePlaybackEngine.js";
import { drawVideoFrame, layoutText, drawLayout } from "../lib/textRender.js";
import { getSubtitleChunks } from "../lib/derived.js";
import { fmtTime, clamp } from "../lib/format.js";
import { Icon } from "./ui.jsx";

export default function PreviewPlayer() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const boxRef = useRef(null);
  const blurRef = useRef(null);
  const hitRef = useRef([]); // [{type,id,bounds}]
  const dragRef = useRef(null);
  const dirtyRef = useRef(true);
  const lastFrameRef = useRef(-1);
  const [boxSize, setBoxSize] = useState({ w: 270, h: 480 });

  const video = useProject((s) => s.video);
  const playing = useProject((s) => s.playing);

  // tandai perlu digambar ulang saat state berubah
  useEffect(() => useProject.subscribe(() => (dirtyRef.current = true)), []);

  // ukuran canvas responsif 9:16
  useEffect(() => {
    const parent = boxRef.current?.parentElement;
    if (!parent) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      let h = height, w = (h * 9) / 16;
      if (w > width) { w = width; h = (w * 16) / 9; }
      setBoxSize({ w: Math.floor(w), h: Math.floor(h) });
    });
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvasRef.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.min(1080, Math.round(boxSize.w * dpr));
    c.height = Math.round((c.width * 16) / 9);
    if (!blurRef.current) blurRef.current = document.createElement("canvas");
    blurRef.current.width = Math.max(18, Math.round(c.width / 12));
    blurRef.current.height = Math.round((blurRef.current.width * 16) / 9);
    dirtyRef.current = true;
  }, [boxSize.w]);

  function draw(t, s) {
    const v = videoRef.current, c = canvasRef.current;
    if (!c || !v) return;
    const frameKey = v.currentTime;
    if (!s.playing && !dirtyRef.current && frameKey === lastFrameRef.current) return;
    dirtyRef.current = false;
    lastFrameRef.current = frameKey;

    const ctx = c.getContext("2d");
    const W = c.width, H = c.height;
    drawVideoFrame(ctx, v, W, H, s.fit, blurRef.current);
    const hits = [];

    for (const item of s.texts) {
      if (t < item.start || t >= item.end || !item.text.trim()) continue;
      const L = layoutText(ctx, item.text, item, W, H);
      drawLayout(ctx, L);
      hits.push({ type: "text", id: item.id, bounds: L.box });
    }
    if (s.subtitle.enabled) {
      const chunk = getSubtitleChunks(s.clips, s.subtitle.maxWords, s.cues).find((ch) => t >= ch.start && t < ch.end);
      const text = chunk?.text || (!s.playing && s.tab === "subtitle" && s.clips.length === 0 && s.cues.length === 0 ? "Contoh subtitle narasi" : null);
      if (text) {
        const L = layoutText(ctx, text, s.subtitle, W, H);
        drawLayout(ctx, L);
        hits.push({ type: "subtitle", id: "subtitle", bounds: L.box });
      }
    }
    // garis seleksi (hanya di preview)
    const sel = s.selection;
    const selHit = hits.find((h) => (sel?.type === "text" && h.id === sel.id) || (sel?.type === "subtitle" && h.type === "subtitle"));
    if (selHit && !s.playing) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1.5, W / 360);
      const b = selHit.bounds, p = W / 120;
      ctx.strokeRect(b.left - p, b.top - p, b.width + p * 2, b.height + p * 2);
      ctx.restore();
    }
    hitRef.current = hits;
  }

  usePlaybackEngine(videoRef, draw);

  // ---------- drag teks langsung di preview ----------
  function toCanvas(e) {
    const r = canvasRef.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvasRef.current.width, y: ((e.clientY - r.top) / r.height) * canvasRef.current.height };
  }
  function onPointerDown(e) {
    if (useProject.getState().recordingLive) return;
    const p = toCanvas(e);
    const hit = [...hitRef.current].reverse().find(({ bounds: b }) => p.x >= b.left && p.x <= b.left + b.width && p.y >= b.top && p.y <= b.top + b.height);
    const s = useProject.getState();
    if (!hit) { s.select(null); return; }
    const src = hit.type === "text" ? s.texts.find((t) => t.id === hit.id) : s.subtitle;
    s.select({ type: hit.type, id: hit.id });
    s.setTab(hit.type === "text" ? "teks" : "subtitle");
    dragRef.current = { hit, start: p, ox: src.x, oy: src.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d) return;
    const p = toCanvas(e);
    const W = canvasRef.current.width, H = canvasRef.current.height;
    const x = clamp(d.ox + (p.x - d.start.x) / W, 0.05, 0.95);
    const y = clamp(d.oy + (p.y - d.start.y) / H, 0.03, 0.97);
    const snapX = Math.abs(x - 0.5) < 0.015 ? 0.5 : x;
    const s = useProject.getState();
    if (d.hit.type === "text") s.updateText(d.hit.id, { x: snapX, y });
    else s.setSubtitle({ x: snapX, y });
  }
  const onPointerUp = () => (dragRef.current = null);

  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-3">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <div ref={boxRef} style={{ width: boxSize.w, height: boxSize.h }} className="relative overflow-hidden rounded-2xl bg-black shadow-xl ring-1 ring-black/5">
          <canvas
            ref={canvasRef}
            className="h-full w-full touch-none cursor-pointer"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={() => useProject.getState().setPlaying(!useProject.getState().playing)}
          />
          <RecordingOverlay />
          {!playing && (
            <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-medium text-white">
              9:16 · seret teks untuk memindahkan
            </span>
          )}
        </div>
        <video ref={videoRef} src={video?.url} className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0" playsInline preload="auto" onSeeked={() => (dirtyRef.current = true)} onLoadedData={() => (dirtyRef.current = true)} />
      </div>
      <Controls />
    </div>
  );
}

function RecordingOverlay() {
  const live = useProject((s) => s.recordingLive);
  const countdown = useProject((s) => s.countdown);
  if (!live) return null;
  return (
    <>
      {countdown > 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white">
          <span className="text-8xl font-extrabold tabular-nums">{countdown}</span>
          <span className="mt-2 text-sm font-medium">Bersiap membaca…</span>
        </div>
      )}
      {countdown === 0 && (
        <>
          <span className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> MEREKAM
          </span>
          <button
            onClick={() => useProject.getState().setPlaying(false)}
            className="absolute right-2 top-2 flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-neutral-900 shadow"
          >
            <span className="h-2.5 w-2.5 rounded-sm bg-red-600" /> Stop
          </button>
        </>
      )}
    </>
  );
}

function Controls() {
  const playing = useProject((s) => s.playing);
  const t = useProject((s) => s.currentTime);
  const dur = useProject((s) => s.trim.end - s.trim.start);
  const setPlaying = useProject((s) => s.setPlaying);
  const setTime = useProject((s) => s.setTime);
  return (
    <div className="flex items-center gap-2">
      <button onClick={() => setTime(0)} className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-200" title="Ke awal">
        <Icon name="rewind" fill className="h-4 w-4" />
      </button>
      <button onClick={() => setPlaying(!playing)} className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-900 text-white hover:bg-neutral-800" title="Play/Pause (Spasi)">
        <Icon name={playing ? "pause" : "play"} fill className="h-5 w-5" />
      </button>
      <span className="whitespace-nowrap text-center text-sm font-medium tabular-nums text-neutral-700">
        {fmtTime(t, true)} / {fmtTime(dur, true)}
      </span>
    </div>
  );
}
