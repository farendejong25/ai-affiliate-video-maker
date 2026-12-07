import { useEffect, useRef, useState } from "react";
import { useProject } from "../store/useProject.js";
import { decodeAudio, encodeWav, pickRecorderMime, micErrorMessage } from "../lib/audioUtils.js";

/**
 * Rekam suara sambil video + subtitle diputar (dubbing).
 * Sinkronisasi: catat waktu mulai MediaRecorder dan waktu video benar-benar mulai bergerak,
 * lalu potong selisihnya dari awal rekaman.
 */
export function useDubRecorder() {
  const [phase, setPhase] = useState("idle"); // idle|countdown|recording|processing
  const r = useRef({});

  useEffect(() => () => cleanup(), []);

  function cleanup() {
    const x = r.current;
    clearInterval(x.timer);
    cancelAnimationFrame(x.raf);
    x.unsub?.();
    try { if (x.rec?.state === "recording") x.rec.stop(); } catch { /* noop */ }
    x.stream?.getTracks().forEach((t) => t.stop());
    r.current = {};
    useProject.setState({ recordingLive: false, countdown: 0 });
  }

  async function start({ startAt = 0, onDone }) {
    const store = useProject.getState();
    if (phase !== "idle") return;
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia || pickRecorderMime() === null) throw new Error("unsupported");
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (e) {
      store.toast(micErrorMessage(e));
      return;
    }
    const x = (r.current = { stream, chunks: [], onDone, startAt });
    store.setPlaying(false);
    store.setTime(startAt);
    useProject.setState({ recordingLive: true, countdown: 3, selection: null });
    setPhase("countdown");
    window.scrollTo({ top: 0, behavior: "smooth" }); // di HP: pastikan preview terlihat

    let n = 3;
    x.timer = setInterval(() => {
      n -= 1;
      if (n > 0) { useProject.setState({ countdown: n }); return; }
      clearInterval(x.timer);
      useProject.setState({ countdown: 0 });
      begin();
    }, 900);
  }

  function begin() {
    const x = r.current;
    const mime = pickRecorderMime();
    const rec = new MediaRecorder(x.stream, mime ? { mimeType: mime } : undefined);
    x.rec = rec;
    rec.ondataavailable = (e) => e.data.size && x.chunks.push(e.data);
    rec.onstop = finish;
    rec.start(250);
    x.tRec0 = performance.now();
    setPhase("recording");
    useProject.getState().setPlaying(true);

    // Deteksi saat video benar-benar mulai bergerak
    const watch = () => {
      const s = useProject.getState();
      if (x.tVid0 == null && s.playing && s.currentTime > x.startAt + 0.01) {
        x.tVid0 = performance.now() - (s.currentTime - x.startAt) * 1000;
      }
      if (x.tVid0 == null) x.raf = requestAnimationFrame(watch);
    };
    x.raf = requestAnimationFrame(watch);

    // Berhenti saat video selesai / tombol Stop / Spasi
    let wasPlaying = true;
    x.unsub = useProject.subscribe((s) => {
      if (wasPlaying && !s.playing) {
        x.unsub?.();
        x.unsub = null;
        setPhase("processing");
        try { rec.stop(); } catch { /* noop */ }
      }
      wasPlaying = s.playing;
    });
  }

  async function finish() {
    const x = r.current;
    const store = useProject.getState();
    try {
      if (x.tVid0 == null) throw new Error("Video tidak berjalan saat merekam.");
      const raw = new Blob(x.chunks, { type: x.rec.mimeType || "audio/webm" });
      const buffer = await decodeAudio(raw);
      const srcStart = Math.max(0, (x.tVid0 - x.tRec0) / 1000);
      if (buffer.duration - srcStart < 0.5) throw new Error("Rekaman terlalu pendek.");
      const blob = encodeWav(buffer);
      x.onDone?.({
        blob,
        url: URL.createObjectURL(blob),
        rawDuration: buffer.duration,
        srcStart,
        start: x.startAt,
      });
    } catch (e) {
      store.toast(`Gagal menyimpan rekaman: ${e.message}`);
    } finally {
      cleanup();
      setPhase("idle");
    }
  }

  function cancel() {
    if (phase === "countdown") { cleanup(); setPhase("idle"); }
    else useProject.getState().setPlaying(false);
  }

  return { phase, start, cancel };
}
