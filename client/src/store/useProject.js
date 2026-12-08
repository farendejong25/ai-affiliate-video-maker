import { create } from "zustand";
import { uid, clamp } from "../lib/format.js";
import { fetchTtsConfig } from "../lib/api.js";
import { recordingTiming } from "../lib/recording.js";

export const TEXT_PRESETS = {
  title: { text: "PRODUK VIRAL! 🔥", fontFamily: "Anton", fontSize: 110, bold: false, color: "#ffffff", mode: "outline", strokeColor: "#000000", y: 0.16 },
  price: { text: "DISKON 50% HARI INI", fontFamily: "Montserrat", fontSize: 72, bold: true, color: "#111111", mode: "box", boxColor: "#ffd60a", boxOpacity: 1, y: 0.28 },
  cta: { text: "Klik keranjang kuning 🛒", fontFamily: "Poppins", fontSize: 64, bold: true, color: "#ffffff", mode: "box", boxColor: "#000000", boxOpacity: 0.75, y: 0.62 },
  plain: { text: "Teks baru", fontFamily: "Inter", fontSize: 72, bold: true, color: "#ffffff", mode: "outline", strokeColor: "#000000", y: 0.4 },
};

const baseTextStyle = {
  fontFamily: "Inter", fontSize: 72, bold: true, color: "#ffffff", mode: "outline",
  strokeColor: "#000000", boxColor: "#000000", boxOpacity: 0.7, x: 0.5, y: 0.4, maxWidth: 0.86,
  uppercase: false, shadow: true,
};

const initial = {
  video: null, // {file, url, name, size, duration, width, height}
  trim: { start: 0, end: 0 },
  fit: "blur",
  tts: { provider: null, character: "female_natural", speed: 1 },
  script: "",
  voiceMode: "ai", // 'ai' | 'record'
  exportResolution: 720, // 720 (HD) | 1080 (Full HD)
  clips: [], // {id, source:'tts'|'recording'|'dub', text, start, duration, url, blob, words, ...}
  cues: [], // jadwal subtitle naskah untuk mode dubbing {id, text, start, end}
  readSpeed: 2.5, // kata per detik
  muteOnRecord: true,
  voiceFx: { preset: "none", strength: 0.75, studio: false },
  texts: [],
  subtitle: {
    enabled: true, split: "line", maxWords: 6, fontFamily: "Montserrat", fontSize: 70, bold: true, color: "#ffffff",
    mode: "outline", strokeColor: "#000000", boxColor: "#000000", boxOpacity: 0.65, x: 0.5, y: 0.78,
    maxWidth: 0.86, uppercase: true, shadow: true,
  },
  audio: { originalVolume: 0.6, voiceVolume: 1, musicVolume: 0.25, music: null },
  selection: null, // {type:'text'|'clip', id}
  tab: "video",
  toasts: [],
  exportOpen: false,
};

export const useProject = create((set, get) => ({
  ...initial,
  currentTime: 0,
  playing: false,
  fxProcessing: false,
  recordingLive: false, // sedang merekam sambil video diputar
  countdown: 0,
  ttsConfig: null, // {providers, voices, defaultProvider, maxChars} | {error}
  hasPreviewed: false,
  hasExported: false,

  loadTtsConfig: async () => {
    set({ ttsConfig: null });
    try {
      const cfg = await fetchTtsConfig();
      set({ ttsConfig: cfg, tts: { ...get().tts, provider: get().tts.provider || cfg.defaultProvider } });
    } catch (e) {
      set({ ttsConfig: { error: e.message } });
    }
  },

  duration: () => {
    const { trim } = get();
    return Math.max(0, trim.end - trim.start);
  },

  // ---------- Video ----------
  setVideo: (video) => {
    const prev = get().video;
    if (prev?.url) URL.revokeObjectURL(prev.url);
    set({
      video,
      trim: { start: 0, end: video.duration },
      fit: video.width > video.height ? "blur" : "fill",
      currentTime: 0,
      playing: false,
      tab: "narasi",
    });
  },
  resetProject: () => {
    const { video, clips, audio } = get();
    if (video?.url) URL.revokeObjectURL(video.url);
    if (audio.music?.url) URL.revokeObjectURL(audio.music.url);
    clips.forEach((c) => c.ownUrl && URL.revokeObjectURL(c.url));
    set({ ...initial, tts: get().tts, currentTime: 0, playing: false, hasPreviewed: false, hasExported: false });
  },
  setTrim: (patch) => {
    const { trim, video } = get();
    const next = { ...trim, ...patch };
    next.start = clamp(next.start, 0, video.duration - 0.5);
    next.end = clamp(next.end, next.start + 0.5, video.duration);
    set({ trim: next, currentTime: clamp(get().currentTime, 0, next.end - next.start) });
  },
  setFit: (fit) => set({ fit }),

  // ---------- Playback ----------
  setTime: (t) => set({ currentTime: clamp(t, 0, get().duration()) }),
  setPlaying: (playing) => set(playing ? { playing, hasPreviewed: true } : { playing }),

  // ---------- TTS ----------
  setTts: (patch) => set({ tts: { ...get().tts, ...patch } }),
  setScript: (script) => set({ script }),
  setClips: (clips) => set({ clips }),
  addClip: (clip) => set({ clips: [...get().clips, { id: uid(), ...clip }] }),
  updateClip: (id, patch) => set({ clips: get().clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) }),
  /** Ubah kecepatan / potong hening klip rekaman lalu hitung ulang durasi & subtitle. */
  updateRecording: (id, patch) =>
    set({
      clips: get().clips.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        return { ...next, ...recordingTiming(next) };
      }),
    }),
  setVoiceMode: (voiceMode) => set({ voiceMode }),
  setCues: (cues) => set({ cues }),
  updateCue: (id, patch) => set({ cues: get().cues.map((c) => (c.id === id ? { ...c, ...patch } : c)) }),
  setReadSpeed: (readSpeed) => set({ readSpeed }),
  setMuteOnRecord: (muteOnRecord) => set({ muteOnRecord }),
  setVoiceFx: (patch) => set({ voiceFx: { ...get().voiceFx, ...patch } }),
  setExportResolution: (exportResolution) => set({ exportResolution }),
  removeClip: (id) => set({ clips: get().clips.filter((c) => c.id !== id), selection: null }),

  // ---------- Teks ----------
  addText: (presetKey = "plain") => {
    const preset = TEXT_PRESETS[presetKey] || TEXT_PRESETS.plain;
    const t = get().currentTime;
    const dur = get().duration();
    const start = clamp(t, 0, Math.max(0, dur - 0.5));
    const item = { ...baseTextStyle, ...preset, id: uid(), start, end: Math.min(dur, start + 3) };
    set({ texts: [...get().texts, item], selection: { type: "text", id: item.id }, tab: "teks" });
  },
  updateText: (id, patch) => set({ texts: get().texts.map((t) => (t.id === id ? { ...t, ...patch } : t)) }),
  removeText: (id) => set({ texts: get().texts.filter((t) => t.id !== id), selection: null }),
  duplicateText: (id) => {
    const src = get().texts.find((t) => t.id === id);
    if (!src) return;
    const copy = { ...src, id: uid(), y: clamp(src.y + 0.06, 0.05, 0.95) };
    set({ texts: [...get().texts, copy], selection: { type: "text", id: copy.id } });
  },

  // ---------- Subtitle & audio ----------
  setSubtitle: (patch) => set({ subtitle: { ...get().subtitle, ...patch } }),
  setAudio: (patch) => set({ audio: { ...get().audio, ...patch } }),

  // ---------- UI ----------
  select: (selection) => set({ selection }),
  setTab: (tab) => set({ tab }),
  setExportOpen: (exportOpen) => set({ exportOpen, playing: false }),
  toast: (message, type = "error") => {
    const id = uid();
    set({ toasts: [...get().toasts, { id, message, type }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), type === "error" ? 7000 : 3500);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));
