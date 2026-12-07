import React, { useMemo, useRef, useState, useEffect } from "react";
import { useProject } from "../store/useProject.js";
import { getSubtitleChunks } from "../lib/derived.js";
import { clamp, fmtTime, round1 } from "../lib/format.js";
import { cx } from "./ui.jsx";
import { usesCues } from "../lib/cues.js";

const LABEL_W = 76;
const SNAP = 0.05;
const snap = (v) => Math.round(v / SNAP) * SNAP;

function Row({ label, children, h = "h-9" }) {
  return (
    <div className="flex">
      <div style={{ width: LABEL_W }} className={cx("flex shrink-0 items-center text-[11px] font-semibold text-neutral-500", h)}>{label}</div>
      <div className={cx("relative flex-1 rounded-md bg-neutral-100", h)}>{children}</div>
    </div>
  );
}

export default function Timeline() {
  const dur = useProject((s) => s.trim.end - s.trim.start);
  const texts = useProject((s) => s.texts);
  const clips = useProject((s) => s.clips);
  const subtitle = useProject((s) => s.subtitle);
  const selection = useProject((s) => s.selection);
  const cues = useProject((s) => s.cues);
  const chunks = useMemo(() => getSubtitleChunks(clips, subtitle, cues), [clips, subtitle.maxWords, subtitle.split, cues]);
  const cueMode = usesCues(clips, cues);
  const trackRef = useRef(null);
  const [width, setWidth] = useState(600);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(trackRef.current);
    return () => ro.disconnect();
  }, []);

  const pps = width / Math.max(0.1, dur); // piksel per detik

  // seek dengan klik/seret di ruler
  function seekFromEvent(e) {
    const r = trackRef.current.getBoundingClientRect();
    const s = useProject.getState();
    s.setTime(clamp((e.clientX - r.left) / pps, 0, dur));
  }
  function onRulerDown(e) {
    useProject.getState().setPlaying(false);
    seekFromEvent(e);
    const move = (ev) => seekFromEvent(ev);
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  // drag blok: mode = 'move' | 'start' | 'end'
  function startDrag(e, kind, item, mode) {
    e.stopPropagation();
    e.preventDefault();
    const s = useProject.getState();
    if (s.recordingLive) return;
    s.select({ type: kind, id: item.id });
    s.setTab(kind === "text" ? "teks" : "narasi");
    const x0 = e.clientX;
    const o = { start: item.start, end: item.end ?? item.start + item.duration };
    const len = o.end - o.start;
    const move = (ev) => {
      const dt = (ev.clientX - x0) / pps;
      const st = useProject.getState();
      if (kind === "cue") {
        const upd = (p) => st.updateCue(item.id, p);
        if (mode === "move") { const start = clamp(snap(o.start + dt), 0, Math.max(0, dur - len)); upd({ start, end: start + len }); }
        else if (mode === "start") upd({ start: clamp(snap(o.start + dt), 0, o.end - 0.3) });
        else upd({ end: clamp(snap(o.end + dt), o.start + 0.3, dur) });
      } else if (kind === "clip") {
        st.updateClip(item.id, { start: round1(clamp(snap(o.start + dt), 0, Math.max(0, dur - 0.1))) });
      } else if (mode === "move") {
        const start = clamp(snap(o.start + dt), 0, Math.max(0, dur - len));
        st.updateText(item.id, { start, end: start + len });
      } else if (mode === "start") {
        st.updateText(item.id, { start: clamp(snap(o.start + dt), 0, o.end - 0.2) });
      } else {
        st.updateText(item.id, { end: clamp(snap(o.end + dt), o.start + 0.2, dur) });
      }
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const ticks = useMemo(() => {
    const step = dur > 120 ? 15 : dur > 60 ? 10 : dur > 20 ? 5 : dur > 8 ? 2 : 1;
    const arr = [];
    for (let t = 0; t <= dur + 0.001; t += step) arr.push(t);
    return arr;
  }, [dur]);

  return (
    <div className="select-none rounded-xl border border-neutral-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">Timeline</h3>
        <span className="hidden text-[11px] text-neutral-400 sm:inline">Seret blok untuk mengatur waktu · tarik ujung teks untuk ubah durasi</span>
      </div>
      <div className="relative space-y-1.5 overflow-hidden">
        {/* Ruler */}
        <div className="flex">
          <div style={{ width: LABEL_W }} className="shrink-0" />
          <div ref={trackRef} onPointerDown={onRulerDown} className="relative h-6 flex-1 cursor-pointer border-b border-neutral-200">
            {ticks.map((t) => (
              <div key={t} style={{ left: t * pps }} className="absolute top-0 h-full">
                <div className="h-2 w-px bg-neutral-300" />
                <span className={cx("absolute top-1 text-[10px] tabular-nums text-neutral-400", t * pps > width - 34 ? "right-1" : "left-1")}>{fmtTime(t)}</span>
              </div>
            ))}
          </div>
        </div>

        <Row label="Video" h="h-7">
          <div className="absolute inset-0 rounded-md bg-gradient-to-r from-neutral-300 to-neutral-200" />
        </Row>

        <Row label="Teks" h={texts.length > 2 ? "h-14" : "h-9"}>
          {texts.map((t, i) => {
            const lanes = texts.length > 2 ? 2 : 1;
            const laneH = lanes === 2 ? "h-6" : "h-7";
            return (
              <div
                key={t.id}
                onPointerDown={(e) => startDrag(e, "text", t, "move")}
                style={{ left: t.start * pps, width: Math.max(8, (t.end - t.start) * pps), top: lanes === 2 ? (i % 2) * 26 + 2 : 4 }}
                className={cx(
                  "absolute flex cursor-grab items-center overflow-hidden rounded-md px-2 text-[11px] font-semibold text-white active:cursor-grabbing",
                  laneH,
                  selection?.id === t.id ? "bg-neutral-900 ring-2 ring-neutral-400" : "bg-neutral-600"
                )}
                title={t.text}
              >
                <span className="truncate">{t.text || "(kosong)"}</span>
                <span onPointerDown={(e) => startDrag(e, "text", t, "start")} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize hover:bg-white/30" />
                <span onPointerDown={(e) => startDrag(e, "text", t, "end")} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize hover:bg-white/30" />
              </div>
            );
          })}
        </Row>

        <Row label="Voice-over">
          {clips.map((c) => (
            <div
              key={c.id}
              onPointerDown={(e) => startDrag(e, "clip", c, "move")}
              style={{ left: c.start * pps, width: Math.max(8, c.duration * pps) }}
              className={cx(
                "absolute top-1 flex h-7 cursor-grab items-center overflow-hidden rounded-md px-2 text-[11px] font-medium text-neutral-900 active:cursor-grabbing",
                selection?.id === c.id ? "bg-amber-300 ring-2 ring-neutral-900" : "bg-amber-200",
                c.start + c.duration > dur + 0.05 && "opacity-60"
              )}
              title={c.text}
            >
              <span className="truncate">🎙 {c.source === "dub" ? "Rekaman suaramu" : c.text}</span>
            </div>
          ))}
        </Row>

        <Row label={cueMode ? "Subtitle naskah" : "Subtitle"} h={cueMode ? "h-9" : "h-6"}>
          {cueMode &&
            cues.map((c) => (
              <div
                key={c.id}
                onPointerDown={(e) => startDrag(e, "cue", c, "move")}
                style={{ left: c.start * pps, width: Math.max(8, (Math.min(c.end, dur) - c.start) * pps) }}
                className={cx("absolute top-1 flex h-7 cursor-grab items-center overflow-hidden rounded-md px-2 text-[11px] font-medium text-sky-950 active:cursor-grabbing", selection?.id === c.id ? "bg-sky-300 ring-2 ring-neutral-900" : "bg-sky-200")}
                title={c.text}
              >
                <span className="truncate">{c.text}</span>
                <span onPointerDown={(e) => startDrag(e, "cue", c, "start")} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize hover:bg-white/50" />
                <span onPointerDown={(e) => startDrag(e, "cue", c, "end")} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize hover:bg-white/50" />
              </div>
            ))}
          {!cueMode && subtitle.enabled &&
            chunks.map((ch) => (
              <div key={ch.id} style={{ left: ch.start * pps, width: Math.max(2, (ch.end - ch.start) * pps) }} className="absolute top-1 h-4 overflow-hidden rounded-sm border-r border-white bg-sky-200 px-1 text-[9px] leading-4 text-sky-900" title={ch.text}>
                {ch.text}
              </div>
            ))}
        </Row>

        <Playhead pps={pps} />
      </div>
    </div>
  );
}

function Playhead({ pps }) {
  const t = useProject((s) => s.currentTime);
  return (
    <div className="pointer-events-none absolute bottom-0 top-0" style={{ left: LABEL_W + t * pps }}>
      <div className="absolute -left-[5px] top-0 h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-neutral-900" />
      <div className="h-full w-0.5 -translate-x-1/4 bg-neutral-900" />
    </div>
  );
}
