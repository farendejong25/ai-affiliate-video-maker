import React, { useEffect, useRef, useState } from "react";
import { Button, Icon, Spinner, cx } from "./ui.jsx";
import { decodeAudio, encodeWav, detectSpeechBounds } from "../lib/audioUtils.js";
import { wordsFromLineMarks } from "../lib/recording.js";
import { fmtTime, clamp } from "../lib/format.js";

const wordCount = (s) => s.split(/\s+/).filter(Boolean).length;

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

function micErrorMessage(e) {
  if (!navigator.mediaDevices?.getUserMedia)
    return "Browser tidak mengizinkan mikrofon di alamat ini. Buka aplikasi lewat http://localhost:5173 (bukan alamat IP), atau gunakan HTTPS.";
  if (e?.name === "NotAllowedError") return "Izin mikrofon ditolak. Klik ikon gembok/kamera di address bar, izinkan mikrofon, lalu coba lagi.";
  if (e?.name === "NotFoundError") return "Mikrofon tidak ditemukan. Sambungkan mikrofon atau earphone dengan mic.";
  if (e?.name === "NotReadableError") return "Mikrofon sedang dipakai aplikasi lain (Zoom/WhatsApp, dll). Tutup aplikasi itu lalu coba lagi.";
  return `Mikrofon tidak bisa dibuka: ${e?.message || e}`;
}

/**
 * Teleprompter + perekam suara.
 * onFinish({ blob, url, rawDuration, rawWords, bounds })
 */
export default function Teleprompter({ lines, onCancel, onFinish }) {
  const [phase, setPhase] = useState("init"); // init|ready|countdown|recording|processing|error
  const [error, setError] = useState(null);
  const [count, setCount] = useState(3);
  const [cur, setCur] = useState(0);
  const [auto, setAuto] = useState(true);
  const [wps, setWps] = useState(2.4); // kata per detik
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const r = useRef({ stream: null, rec: null, chunks: [], t0: 0, marks: [], ctx: null, analyser: null, raf: 0, timer: 0 });
  const lineRefs = useRef([]);
  const stateRef = useRef({});
  stateRef.current = { phase, cur, auto, wps };

  // Buka mikrofon + meter level
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia || pickMime() === null) throw new Error("unsupported");
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        r.current.stream = stream;
        const AC = window.AudioContext || window.webkitAudioContext;
        const ctx = new AC();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(analyser);
        r.current.ctx = ctx;
        r.current.analyser = analyser;
        setPhase("ready");
      } catch (e) {
        setError(micErrorMessage(e));
        setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(r.current.raf);
      clearInterval(r.current.timer);
      try { r.current.rec?.state === "recording" && r.current.rec.stop(); } catch { /* noop */ }
      r.current.stream?.getTracks().forEach((t) => t.stop());
      r.current.ctx?.close();
    };
  }, []);

  // Loop: meter level, timer, auto-gulir
  useEffect(() => {
    const buf = new Uint8Array(1024);
    const tick = () => {
      r.current.raf = requestAnimationFrame(tick);
      const a = r.current.analyser;
      if (a) {
        a.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      }
      const s = stateRef.current;
      if (s.phase !== "recording") return;
      const now = (performance.now() - r.current.t0) / 1000;
      setElapsed(now);
      if (s.auto && s.cur < lines.length - 1) {
        const lineStart = r.current.marks[s.cur] ?? 0;
        const dur = Math.max(1.2, wordCount(lines[s.cur]) / s.wps + 0.35);
        if (now - lineStart >= dur) goTo(s.cur + 1);
      }
    };
    r.current.raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(r.current.raf);
  }, [lines]);

  useEffect(() => {
    lineRefs.current[cur]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [cur]);

  function goTo(next) {
    next = clamp(next, 0, lines.length - 1);
    const s = stateRef.current;
    if (next === s.cur) return;
    if (s.phase === "recording") {
      const now = (performance.now() - r.current.t0) / 1000;
      r.current.marks = r.current.marks.slice(0, next); // mundur = baca ulang baris itu
      r.current.marks[next] = now;
    }
    stateRef.current.cur = next;
    setCur(next);
  }

  function start() {
    setCur(0);
    stateRef.current.cur = 0;
    setPhase("countdown");
    setCount(3);
    let n = 3;
    r.current.timer = setInterval(() => {
      n -= 1;
      if (n > 0) { setCount(n); return; }
      clearInterval(r.current.timer);
      const mime = pickMime();
      const rec = new MediaRecorder(r.current.stream, mime ? { mimeType: mime } : undefined);
      r.current.rec = rec;
      r.current.chunks = [];
      rec.ondataavailable = (e) => e.data.size && r.current.chunks.push(e.data);
      rec.onstop = finish;
      rec.start(250);
      r.current.t0 = performance.now();
      r.current.marks = [0];
      setElapsed(0);
      setPhase("recording");
    }, 800);
  }

  function stop() {
    if (r.current.rec?.state === "recording") {
      setPhase("processing");
      r.current.rec.stop();
    }
  }

  async function finish() {
    try {
      const raw = new Blob(r.current.chunks, { type: r.current.rec.mimeType || "audio/webm" });
      const buffer = await decodeAudio(raw);
      if (buffer.duration < 0.5) throw new Error("Rekaman terlalu pendek.");
      const blob = encodeWav(buffer);
      const bounds = detectSpeechBounds(buffer);
      const rawWords = wordsFromLineMarks(lines, r.current.marks, buffer.duration);
      onFinish({ blob, url: URL.createObjectURL(blob), rawDuration: buffer.duration, rawWords, bounds });
    } catch (e) {
      setError(`Gagal memproses rekaman: ${e.message}`);
      setPhase("error");
    }
  }

  // Keyboard
  useEffect(() => {
    const onKey = (e) => {
      const s = stateRef.current;
      if (e.code === "Escape" && s.phase !== "recording" && s.phase !== "processing") onCancel();
      if (s.phase !== "recording") {
        if (e.code === "Enter" && s.phase === "ready") start();
        return;
      }
      if (["Space", "ArrowDown", "ArrowRight", "PageDown"].includes(e.code)) { e.preventDefault(); goTo(s.cur + 1); }
      if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.code)) { e.preventDefault(); goTo(s.cur - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const recording = phase === "recording";

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-neutral-950 text-white">
      {/* Bar atas */}
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <p className="font-bold">Rekam suara</p>
        {recording && (
          <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> REC {fmtTime(elapsed)}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2" title="Level mikrofon">
          <Icon name="mic" className="h-4 w-4 text-white/60" />
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/15">
            <div className={cx("h-full rounded-full transition-[width] duration-75", level > 0.85 ? "bg-red-500" : "bg-emerald-400")} style={{ width: `${level * 100}%` }} />
          </div>
        </div>
        {!recording && phase !== "processing" && (
          <button onClick={onCancel} className="rounded p-1 text-white/70 hover:bg-white/10" title="Tutup"><Icon name="x" className="h-5 w-5" /></button>
        )}
      </div>

      {/* Teks */}
      <div className="relative flex-1 overflow-y-auto px-6 sm:px-16" onClick={() => recording && goTo(cur + 1)}>
        <div className="mx-auto max-w-3xl py-[40vh]">
          {lines.map((line, i) => (
            <p
              key={i}
              ref={(el) => (lineRefs.current[i] = el)}
              className={cx(
                "mb-6 text-2xl font-semibold leading-snug transition-colors duration-300 sm:text-4xl",
                i === cur ? "text-white" : i < cur ? "text-white/25" : "text-white/45"
              )}
            >
              {line}
            </p>
          ))}
        </div>
        {phase === "countdown" && (
          <div className="pointer-events-none fixed inset-0 flex items-center justify-center bg-black/60">
            <span className="text-9xl font-extrabold tabular-nums">{count}</span>
          </div>
        )}
        {phase === "processing" && (
          <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-black/70">
            <Spinner className="h-10 w-10" />
            <p>Memproses rekaman…</p>
          </div>
        )}
        {phase === "error" && (
          <div className="fixed inset-0 flex items-center justify-center bg-black/80 p-6">
            <div className="max-w-md rounded-2xl bg-white p-5 text-neutral-900">
              <p className="font-semibold">Tidak bisa merekam</p>
              <p className="mt-2 text-sm text-neutral-600">{error}</p>
              <Button className="mt-4 w-full" onClick={onCancel}>Tutup</Button>
            </div>
          </div>
        )}
      </div>

      {/* Kontrol */}
      <div className="border-t border-white/10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="h-4 w-4 accent-white" />
            Gulir otomatis
          </label>
          {auto && (
            <label className="flex flex-1 items-center gap-2 text-xs text-white/70">
              Lambat
              <input type="range" min={1.2} max={4} step={0.1} value={wps} onChange={(e) => setWps(Number(e.target.value))} className="min-w-24 flex-1" />
              Cepat
            </label>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button disabled={!recording} onClick={() => goTo(cur - 1)} className="rounded-full p-2.5 hover:bg-white/10 disabled:opacity-30" title="Baris sebelumnya (↑)">
              <Icon name="rewind" fill className="h-4 w-4" />
            </button>
            <button disabled={!recording} onClick={() => goTo(cur + 1)} className="rounded-full px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-30" title="Baris berikutnya (Spasi)">
              Lanjut ↓
            </button>
            {recording ? (
              <button onClick={stop} className="flex h-12 items-center gap-2 rounded-full bg-white px-5 font-bold text-neutral-900">
                <span className="h-3 w-3 rounded-sm bg-red-600" /> Selesai
              </button>
            ) : (
              <button
                onClick={start}
                disabled={phase !== "ready"}
                className="flex h-12 items-center gap-2 rounded-full bg-red-600 px-5 font-bold hover:bg-red-500 disabled:opacity-40"
              >
                {phase === "init" ? <Spinner className="h-4 w-4" /> : <span className="h-3 w-3 rounded-full bg-white" />} Mulai rekam
              </button>
            )}
          </div>
        </div>
        <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-white/50">
          {recording ? "Ketuk teks atau tekan Spasi untuk pindah baris · ↑ untuk mengulang baris" : "Rekaman dimulai setelah hitungan 3-2-1. Bicara santai, nanti suara bisa dipercepat."}
        </p>
      </div>
    </div>
  );
}
