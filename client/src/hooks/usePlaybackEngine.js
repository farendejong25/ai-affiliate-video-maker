import { useEffect, useRef } from "react";
import { useProject } from "../store/useProject.js";
import { voiceSrc } from "../lib/voiceFx.js";

// Mesin playback: video sebagai jam utama, voice-over & musik disinkronkan ke video.
// Volume diatur lewat Web Audio GainNode sehingga mendukung > 100% (sama seperti export).
const DRIFT = 0.2;

export function usePlaybackEngine(videoRef, onFrame) {
  const audioRef = useRef({ ctx: null, gains: null, els: new Map(), videoNode: null, music: null });
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  // Siapkan AudioContext (harus dari gesture pengguna)
  function ensureAudio() {
    const a = audioRef.current;
    if (!a.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      a.ctx = new AC();
      const mk = () => { const g = a.ctx.createGain(); g.connect(a.ctx.destination); return g; };
      a.gains = { video: mk(), voice: mk(), music: mk() };
    }
    if (a.ctx.state === "suspended") a.ctx.resume();
    const v = videoRef.current;
    if (v && a.videoNode?.el !== v) {
      try {
        a.videoNode = { el: v, node: a.ctx.createMediaElementSource(v) };
        a.videoNode.node.connect(a.gains.video);
      } catch { /* sudah terhubung */ }
    }
    return a;
  }

  function attach(el, gainKey) {
    const a = audioRef.current;
    if (!a.ctx || el._attached) return;
    try {
      a.ctx.createMediaElementSource(el).connect(a.gains[gainKey]);
      el._attached = true;
    } catch { /* noop */ }
  }

  function clipEl(clip) {
    const a = audioRef.current;
    let entry = a.els.get(clip.id);
    const src = voiceSrc(clip);
    if (!entry || entry.url !== src) {
      entry?.el.pause();
      const el = new Audio(src);
      el.preload = "auto";
      entry = { el, url: src };
      a.els.set(clip.id, entry);
    }
    attach(entry.el, "voice");
    return entry.el;
  }

  function musicEl(music) {
    const a = audioRef.current;
    if (!music) { a.music?.el.pause(); a.music = null; return null; }
    if (!a.music || a.music.url !== music.url) {
      a.music?.el.pause();
      const el = new Audio(music.url);
      el.loop = true;
      a.music = { el, url: music.url };
    }
    attach(a.music.el, "music");
    return a.music.el;
  }

  function applyVolumes(s) {
    const a = audioRef.current;
    const v = videoRef.current;
    // Saat merekam dubbing: bisukan video (opsional) agar suara tidak masuk ke mic
    if (v) v.muted = !!(s.recordingLive && s.muteOnRecord);
    if (a.ctx) {
      a.gains.video.gain.value = s.audio.originalVolume;
      a.gains.voice.gain.value = s.audio.voiceVolume;
      a.gains.music.gain.value = s.audio.musicVolume;
      if (v) v.volume = 1;
    } else if (v) {
      v.volume = Math.min(1, s.audio.originalVolume);
    }
  }

  function syncEl(el, local, shouldPlay, rate = 1) {
    if (shouldPlay) {
      if (el.playbackRate !== rate) {
        el.preservesPitch = true; // percepat tanpa suara jadi cempreng
        el.playbackRate = rate;
      }
      if (el.paused) {
        el.currentTime = local;
        el.play().catch(() => {});
      } else if (Math.abs(el.currentTime - local) > DRIFT * rate) {
        el.currentTime = local;
      }
    } else if (!el.paused) {
      el.pause();
    }
  }

  // Start/stop
  useEffect(() => {
    let prevPlaying = useProject.getState().playing;
    return useProject.subscribe((s) => {
      if (s.playing === prevPlaying) return;
      prevPlaying = s.playing;
      const v = videoRef.current;
      if (!v) return;
      if (s.playing) {
        ensureAudio();
        applyVolumes(s);
        const dur = s.duration();
        if (s.currentTime >= dur - 0.05) s.setTime(0);
        v.currentTime = s.trim.start + useProject.getState().currentTime;
        v.play().catch((e) => {
          useProject.getState().setPlaying(false);
          useProject.getState().toast(`Tidak dapat memutar video: ${e.message}`);
        });
      } else {
        v.pause();
        audioRef.current.els.forEach(({ el }) => el.pause());
        audioRef.current.music?.el.pause();
      }
    });
  }, []);

  // Loop utama
  useEffect(() => {
    let raf;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      const s = useProject.getState();
      if (!v || !s.video) return;
      const dur = s.duration();
      let t = s.currentTime;

      if (s.playing) {
        t = v.currentTime - s.trim.start;
        if (t >= dur - 0.02 || v.ended) {
          t = dur;
          s.setPlaying(false);
        } else if (t < -0.1) {
          v.currentTime = s.trim.start;
          t = 0;
        }
        if (Math.abs(t - s.currentTime) > 1 / 120) s.setTime(t);
      } else if (!v.seeking && Math.abs(v.currentTime - (s.trim.start + t)) > 0.03) {
        v.currentTime = s.trim.start + t;
      }

      applyVolumes(s);
      const live = new Set();
      for (const clip of s.clips) {
        live.add(clip.id);
        const el = clipEl(clip);
        const local = t - clip.start;
        const rate = clip.speed || 1;
        // posisi di file audio asli (memperhitungkan potong hening & kecepatan)
        const src = (clip.srcStart || 0) + local * rate;
        syncEl(el, src, s.playing && !s.recordingLive && local >= 0 && local < clip.duration - 0.02, rate);
      }
      // hapus elemen clip yang sudah dihapus
      audioRef.current.els.forEach((entry, id) => {
        if (!live.has(id)) { entry.el.pause(); audioRef.current.els.delete(id); }
      });
      const mEl = musicEl(s.audio.music);
      if (mEl && s.audio.music.duration) syncEl(mEl, t % s.audio.music.duration, s.playing && !s.recordingLive && s.audio.musicVolume > 0);

      onFrameRef.current?.(t, s);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      audioRef.current.els.forEach(({ el }) => el.pause());
      audioRef.current.music?.el.pause();
    };
  }, []);

  return { ensureAudio };
}
