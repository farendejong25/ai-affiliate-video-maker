import React, { useEffect, useRef, useState } from "react";
import { useProject } from "../../store/useProject.js";
import { synthesize } from "../../lib/api.js";
import { Section, Slider, Button, Icon, Select, NumberInput, Spinner, Segmented, Toggle, cx } from "../ui.jsx";
import { useDubRecorder } from "../../hooks/useDubRecorder.js";
import VoiceFxSection from "./VoiceFxSection.jsx";
import { voiceSrc } from "../../lib/voiceFx.js";
import { buildCues } from "../../lib/cues.js";
import { decodeAudio, encodeWav, detectSpeechBounds } from "../../lib/audioUtils.js";
import { estimateWords } from "../../lib/subtitles.js";
import { recordingTiming } from "../../lib/recording.js";
import { fmtTime, round1 } from "../../lib/format.js";

const SAMPLE = "Halo kak! Produk ini lagi diskon besar hari ini, jangan sampai kehabisan ya.";
const GAP = 0.3;

// Satu elemen audio bersama untuk preview suara
const previewAudio = typeof Audio !== "undefined" ? new Audio() : null;

function splitParagraphs(script) {
  return script.split(/\n+/).map((p) => p.trim()).filter(Boolean);
}

export default function NarrationPanel() {
  const config = useProject((s) => s.ttsConfig);
  const tts = useProject((s) => s.tts);
  const script = useProject((s) => s.script);
  const clips = useProject((s) => s.clips);
  const dur = useProject((s) => s.trim.end - s.trim.start);
  const voiceMode = useProject((s) => s.voiceMode);
  const { setTts, setScript, setClips, updateClip, updateRecording, removeClip, toast, select, setTab, setVoiceMode } = useProject.getState();

  const [busy, setBusy] = useState(null); // {kind:'generate'|'preview'|'clip', id, progress}
  const [playingId, setPlayingId] = useState(null);
  const [offset, setOffset] = useState(0.3);
  const abortRef = useRef(null);
  const uploadRef = useRef(null);
  const recorder = useDubRecorder();
  const recBusy = recorder.phase !== "idle";
  const cues = useProject((s) => s.cues);
  const readSpeed = useProject((s) => s.readSpeed);
  const muteOnRecord = useProject((s) => s.muteOnRecord);
  const { setCues, updateCue, setReadSpeed, setMuteOnRecord, setTime } = useProject.getState();

  useEffect(() => {
    if (!previewAudio) return;
    const end = () => setPlayingId(null);
    previewAudio.addEventListener("ended", end);
    previewAudio.addEventListener("pause", end);
    return () => {
      previewAudio.pause();
      previewAudio.removeEventListener("ended", end);
      previewAudio.removeEventListener("pause", end);
    };
  }, []);

  const aiReady = config && !config.error;
  const provider = aiReady ? config.providers.find((p) => p.id === tts.provider) || config.providers[0] : null;
  const paragraphs = splitParagraphs(script);
  const req = (text, character = tts.character) => ({ text, character, speed: tts.speed, provider: provider.id });

  // ---------- Rekam suara sendiri (dubbing) ----------
  const cuesStale = cues.length > 0 && cues.map((c) => c.text).join("\n") !== paragraphs.join("\n");

  function makeCues(fit) {
    const next = buildCues(paragraphs, { start: Math.max(0, offset), wps: readSpeed, fitTo: fit ? Math.max(offset + 1, dur - 0.3) : null });
    setCues(next);
    // klip AI/upload lama tidak cocok lagi dengan jadwal baru
    if (clips.some((c) => c.source !== "dub")) setClips([]);
    useProject.getState().setTime(0);
    const end = next.at(-1).end;
    toast(`Subtitle dijadwalkan (${next.length} baris, selesai di ${end.toFixed(1)} dtk). Putar preview untuk latihan.`, "success");
    if (end > dur + 0.05) toast("Subtitle melewati durasi video. Naikkan kecepatan baca atau klik Pas-kan dengan durasi video.", "warning");
  }

  function addDub({ blob, url, rawDuration, srcStart, start }) {
    const clip = {
      id: Math.random().toString(36).slice(2, 10),
      source: "dub", text: "", start, url, blob, rawDuration,
      speed: 1, srcStart, srcEnd: null, duration: rawDuration - srcStart, words: [],
    };
    setClips([clip]);
    toast(`Rekaman tersimpan (${clip.duration.toFixed(1)} dtk). Putar preview untuk mendengarkan.`, "success");
  }

  // ---------- Upload rekaman ----------
  function addRecording({ blob, url, rawDuration, rawWords, bounds }, text) {
    const prev = clips.find((c) => c.source === "recording");
    const clip = {
      id: Math.random().toString(36).slice(2, 10),
      source: "recording", text, start: Math.round(Math.max(0, offset) * 10) / 10, url, blob,
      rawDuration, rawWords, bounds, trimSilence: true, speed: prev?.speed || 1,
    };
    Object.assign(clip, recordingTiming(clip));
    setClips([clip]);
    const end = clip.start + clip.duration;
    toast(`Rekaman tersimpan (${clip.duration.toFixed(1)} dtk)`, "success");
    if (end > dur + 0.05) toast(`Rekaman (${end.toFixed(1)} dtk) lebih panjang dari video (${dur.toFixed(1)} dtk). Naikkan kecepatan suara agar tidak terpotong.`, "warning");
  }

  async function uploadRecording(file) {
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|aac|ogg|webm|opus)$/i.test(file.name)) {
      toast("File harus berupa audio (MP3, M4A, WAV, OGG).");
      return;
    }
    if (file.size > 80 * 1024 * 1024) { toast("Ukuran rekaman maksimal 80 MB."); return; }
    setBusy({ kind: "upload" });
    try {
      const buffer = await decodeAudio(file);
      const blob = encodeWav(buffer);
      const bounds = detectSpeechBounds(buffer);
      const text = paragraphs.join(" ");
      const rawWords = estimateWords(text, bounds.end - bounds.start).map((w) => ({ ...w, start: w.start + bounds.start, end: w.end + bounds.start }));
      setCues([]);
      addRecording({ blob, url: URL.createObjectURL(blob), rawDuration: buffer.duration, rawWords, bounds }, text);
      if (!text) toast("Tulis naskah di kolom teks agar subtitle bisa dibuat dari rekaman ini.", "warning");
    } catch {
      toast("Rekaman tidak dapat dibaca. Coba format MP3 atau M4A.");
    } finally {
      setBusy(null);
      uploadRef.current.value = "";
    }
  }

  function playUrl(url, id) {
    if (playingId === id) { previewAudio.pause(); return; }
    useProject.getState().setPlaying(false);
    previewAudio.src = url;
    previewAudio.currentTime = 0;
    previewAudio.play().then(() => setPlayingId(id)).catch((e) => toast(`Audio tidak dapat diputar: ${e.message}`));
  }

  async function previewVoice(character) {
    const id = `sample-${character}`;
    if (playingId === id) { previewAudio.pause(); return; }
    setBusy({ kind: "preview", id });
    try {
      const text = paragraphs[0]?.slice(0, 160) || SAMPLE;
      const out = await synthesize(req(text, character));
      playUrl(out.url, id);
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    if (!paragraphs.length) { toast("Tulis teks promosi / narasi terlebih dahulu."); return; }
    const total = paragraphs.join(" ").length;
    if (total > config.maxChars * 3) { toast("Teks narasi terlalu panjang untuk satu video."); return; }
    previewAudio.pause();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy({ kind: "generate", progress: 0 });
    try {
      const result = [];
      let cursor = Math.max(0, offset);
      for (let i = 0; i < paragraphs.length; i++) {
        setBusy({ kind: "generate", progress: i, total: paragraphs.length });
        const out = await synthesize(req(paragraphs[i]), ctrl.signal);
        result.push({
          id: Math.random().toString(36).slice(2, 10),
          text: paragraphs[i], start: round1(cursor), duration: out.duration, url: out.url, blob: out.blob,
          words: out.words, character: tts.character, speed: tts.speed, provider: provider.id,
        });
        cursor += out.duration + GAP;
      }
      setClips(result);
      setCues([]);
      const end = result.at(-1).start + result.at(-1).duration;
      toast(`Voice-over berhasil dibuat (${result.length} klip, ${fmtTime(end)})`, "success");
      if (end > dur + 0.05) toast(`Durasi narasi (${end.toFixed(1)} dtk) melebihi video (${dur.toFixed(1)} dtk). Bagian akhir akan terpotong saat export — perpendek teks atau naikkan kecepatan.`, "warning");
    } catch (e) {
      if (e.name !== "AbortError") toast(e.message);
    } finally {
      setBusy(null);
      abortRef.current = null;
    }
  }

  async function regenerate(clip) {
    setBusy({ kind: "clip", id: clip.id });
    try {
      const out = await synthesize(req(clip.text));
      updateClip(clip.id, { url: out.url, blob: out.blob, words: out.words, duration: out.duration, character: tts.character, speed: tts.speed, provider: provider.id });
      toast("Klip suara diperbarui", "success");
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(null);
    }
  }

  const generating = busy?.kind === "generate";

  return (
    <>
      <Section title="1 · Teks promosi / narasi" right={<span className="text-xs tabular-nums text-neutral-400">{script.length} karakter</span>}>
        <textarea
          value={script}
          onChange={(e) => setScript(e.target.value)}
          rows={6}
          placeholder={"Contoh:\nKak, ini dia serum yang lagi viral di TikTok!\nCuma 7 hari, kulit langsung kelihatan lebih cerah.\nLagi diskon 50% — klik keranjang kuning sekarang!"}
          className="w-full resize-y rounded-lg border border-neutral-300 p-3 text-sm leading-relaxed focus:border-neutral-900 focus:outline-none"
        />
        <p className="text-xs text-neutral-500">
          {voiceMode === "record"
            ? "Satu baris = satu subtitle utuh. Tekan Enter di tempat kamu biasa jeda atau ambil napas, idealnya 3–7 kata per baris."
            : "Setiap baris menjadi satu klip suara, sehingga posisinya bisa diatur di timeline."}
        </p>
      </Section>

      <Section title="2 · Sumber suara">
        <Segmented
          value={voiceMode}
          onChange={setVoiceMode}
          options={[{ value: "ai", label: "🤖 Suara AI" }, { value: "record", label: "🎙 Rekam sendiri" }]}
        />
      </Section>

      {voiceMode === "ai" && !aiReady && (
        <Section title="Suara AI">
          {config?.error ? (
            <>
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{config.error}</p>
              <Button variant="secondary" size="sm" onClick={() => useProject.getState().loadTtsConfig()}>
                <Icon name="refresh" /> Coba lagi
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2 text-sm text-neutral-500"><Spinner /> Memuat konfigurasi suara AI…</div>
          )}
        </Section>
      )}
      {voiceMode === "ai" && aiReady && (
        <>
      <Section title="3 · Pilih suara AI">
        {config.providers.length > 1 && (
          <Select
            value={provider.id}
            onChange={(v) => setTts({ provider: v })}
            options={config.providers.map((p) => ({ value: p.id, label: p.label }))}
          />
        )}
        <div className="grid grid-cols-2 gap-2">
          {config.voices.map((v) => {
            const active = tts.character === v.id;
            const id = `sample-${v.id}`;
            return (
              <div
                key={v.id}
                role="button"
                tabIndex={0}
                onClick={() => setTts({ character: v.id })}
                onKeyDown={(e) => e.key === "Enter" && setTts({ character: v.id })}
                className={cx(
                  "relative cursor-pointer rounded-xl border p-3 text-left transition",
                  active ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white hover:border-neutral-400"
                )}
              >
                <p className="pr-8 text-sm font-semibold leading-tight">{v.label}</p>
                <p className={cx("mt-1 text-[11px] leading-snug", active ? "text-neutral-300" : "text-neutral-500")}>{v.description}</p>
                <button
                  type="button"
                  title="Preview suara"
                  onClick={(e) => { e.stopPropagation(); previewVoice(v.id); }}
                  className={cx(
                    "absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full",
                    active ? "bg-white text-neutral-900" : "bg-neutral-900 text-white"
                  )}
                >
                  {busy?.id === id ? <Spinner className="h-3.5 w-3.5" /> : <Icon name={playingId === id ? "pause" : "play"} fill className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
        <Slider
          label="Kecepatan bicara"
          value={tts.speed}
          min={provider.speedRange[0]}
          max={provider.speedRange[1]}
          step={0.05}
          onChange={(v) => setTts({ speed: v })}
          format={(v) => `${v.toFixed(2)}×`}
        />
      </Section>

      <Section title="4 · Generate voice-over">
        <div className="flex items-end gap-2">
          <label className="w-28 shrink-0">
            <span className="mb-1 block text-xs font-medium text-neutral-600">Mulai di (dtk)</span>
            <NumberInput value={offset} onChange={(v) => setOffset(Math.max(0, v))} min={0} />
          </label>
          {generating ? (
            <Button className="flex-1" variant="secondary" onClick={() => abortRef.current?.abort()}>
              <Spinner className="h-4 w-4" /> {busy.total ? `Memproses ${busy.progress + 1}/${busy.total}…` : "Memproses…"} Batal
            </Button>
          ) : (
            <Button className="flex-1" onClick={generate} disabled={!paragraphs.length || !!busy}>
              <Icon name="mic" /> {clips.length ? "Generate ulang" : "Generate Voice-over"}
            </Button>
          )}
        </div>
        {clips.length > 0 && <p className="text-xs text-neutral-500">Generate akan mengganti voice-over yang ada di bawah.</p>}

      </Section>
        </>
      )}

      {voiceMode === "record" && (
        <>
          <Section title="3 · Jalankan subtitle dari naskah">
            <p className="text-sm text-neutral-600">Subtitle dijadwalkan dulu di video. Saat merekam, kamu tinggal membaca subtitle yang lewat.</p>
            <Slider
              label="Kecepatan baca"
              value={readSpeed}
              min={1.5}
              max={4}
              step={0.1}
              onChange={setReadSpeed}
              format={(v) => (v < 2.2 ? "Santai" : v < 3 ? "Normal" : "Cepat") + ` · ${v.toFixed(1)} kata/dtk`}
            />
            <div className="flex items-end gap-2">
              <label className="w-28 shrink-0">
                <span className="mb-1 block text-xs font-medium text-neutral-600">Mulai di (dtk)</span>
                <NumberInput value={offset} onChange={(v) => setOffset(Math.max(0, v))} min={0} />
              </label>
              <Button className="flex-1" variant={cues.length ? "secondary" : "primary"} disabled={!paragraphs.length || recBusy} onClick={() => makeCues(false)}>
                <Icon name="sub" /> {cues.length ? "Buat ulang subtitle" : "Buat subtitle"}
              </Button>
            </div>
            <Button variant="secondary" size="sm" className="w-full" disabled={!paragraphs.length || recBusy} onClick={() => makeCues(true)}>
              Pas-kan dengan durasi video ({fmtTime(dur)})
            </Button>
            {!paragraphs.length && <p className="text-xs text-amber-700">Tulis naskah di kolom teks di atas dulu.</p>}
            {cues.length > 0 && (
              <>
                {cuesStale && <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-800">Naskah sudah diubah. Klik "Buat ulang subtitle" agar sesuai.</p>}
                <ul className="space-y-1.5">
                  {cues.map((c) => (
                    <li key={c.id} className="rounded-lg border border-neutral-200 p-2">
                      <button className="w-full text-left text-xs text-neutral-700" onClick={() => setTime(c.start)}>{c.text}</button>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-neutral-500">
                        <span className="w-16"><NumberInput className="h-7" value={c.start} min={0} onChange={(v) => updateCue(c.id, { start: Math.min(Math.max(0, v), c.end - 0.3) })} /></span>
                        <span>–</span>
                        <span className="w-16"><NumberInput className="h-7" value={c.end} min={0} onChange={(v) => updateCue(c.id, { end: Math.max(v, c.start + 0.3) })} /></span>
                        <span>dtk</span>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-neutral-500">
                  Selesai di {fmtTime(cues.at(-1).end, true)}{cues.at(-1).end > dur + 0.05 && <span className="font-semibold text-amber-700"> · melewati video, naikkan kecepatan baca</span>}.
                  Putar preview untuk latihan, dan geser blok biru di timeline untuk mengatur waktunya.
                </p>
              </>
            )}
          </Section>

          <Section title="4 · Rekam sambil lihat video">
            <Toggle label="Bisukan suara video saat merekam" checked={muteOnRecord} onChange={setMuteOnRecord} />
            {!muteOnRecord && <p className="text-xs text-amber-700">Pakai earphone agar suara video tidak ikut terekam.</p>}
            {recBusy ? (
              <Button className="w-full" size="lg" variant="secondary" onClick={recorder.cancel}>
                {recorder.phase === "processing" ? <><Spinner className="h-4 w-4" /> Menyimpan rekaman…</> : <><span className="h-3 w-3 rounded-sm bg-red-600" /> Stop rekam</>}
              </Button>
            ) : (
              <button
                disabled={!cues.length}
                onClick={() => { previewAudio.pause(); recorder.start({ startAt: 0, onDone: addDub }); }}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-red-600 font-bold text-white hover:bg-red-500 disabled:bg-neutral-300"
              >
                <span className="h-3 w-3 rounded-full bg-white" /> {clips.some((c) => c.source === "dub") ? "Rekam ulang" : "Mulai rekam"}
              </button>
            )}
            <p className="text-xs text-neutral-500">
              {cues.length
                ? "Setelah hitungan 3-2-1 video diputar dari awal. Baca subtitle yang muncul. Rekaman berhenti otomatis di akhir video, atau tekan Stop / Spasi."
                : "Buat subtitle dulu di langkah 3."}
            </p>
            <Button variant="ghost" size="sm" className="w-full" loading={busy?.kind === "upload"} onClick={() => uploadRef.current.click()} disabled={recBusy}>
              <Icon name="upload" /> Atau upload rekaman dari HP
            </Button>
            <input ref={uploadRef} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac" className="hidden" onChange={(e) => uploadRecording(e.target.files?.[0])} />
          </Section>
        </>
      )}

      {clips.length > 0 && (
      <Section title={`Voice-over (${clips.length} klip)`}>
        {(
          <ul className="space-y-2">
            {clips.map((c, i) => {
              const over = c.start + c.duration > dur + 0.05;
              return (
                <li key={c.id} className="rounded-lg border border-neutral-200 p-2.5" onClick={() => select({ type: "clip", id: c.id })}>
                  <div className="flex items-start gap-2">
                    <button
                      onClick={(e) => { e.stopPropagation(); playUrl(voiceSrc(c), c.id); }}
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-200 text-neutral-900 hover:bg-amber-300"
                      title="Dengarkan klip"
                    >
                      <Icon name={playingId === c.id ? "pause" : "play"} fill className="h-3.5 w-3.5" />
                    </button>
                    <p className="flex-1 text-xs leading-snug text-neutral-700">
                      <span className="font-bold text-neutral-400">{c.source === "dub" ? "🎙 Rekaman suaramu" : c.source === "recording" ? "🎙 Rekaman · " : `#${i + 1} `}</span>{c.source === "dub" ? " · sinkron dengan video" : c.text || "(tanpa naskah)"}
                    </p>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[11px] text-neutral-500">Mulai</span>
                    <span className="w-20 shrink-0"><NumberInput className="h-7" value={c.start} min={0} onChange={(v) => updateClip(c.id, { start: Math.max(0, v) })} /></span>
                    <span className={cx("text-[11px] tabular-nums", over ? "font-semibold text-amber-700" : "text-neutral-500")}>
                      {c.duration.toFixed(1)} dtk{over && " · melewati video"}
                    </span>
                    <div className="ml-auto flex">
                      {(!c.source || c.source === "tts") && (
                      <button title="Generate ulang dengan suara terpilih" onClick={(e) => { e.stopPropagation(); regenerate(c); }} className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100" disabled={!!busy}>
                        {busy?.id === c.id ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" />}
                      </button>
                      )}
                      <button title="Hapus klip" onClick={(e) => { e.stopPropagation(); removeClip(c.id); }} className="rounded p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600">
                        <Icon name="trash" />
                      </button>
                    </div>
                  </div>
                  {c.source === "recording" && (
                    <div className="mt-3 space-y-2 border-t border-neutral-100 pt-3" onClick={(e) => e.stopPropagation()}>
                      <Slider
                        label="Percepat suara"
                        value={c.speed}
                        min={0.8}
                        max={1.6}
                        step={0.05}
                        onChange={(v) => updateRecording(c.id, { speed: v })}
                        format={(v) => `${v.toFixed(2)}×`}
                      />
                      <div className="flex gap-1.5">
                        {[1, 1.1, 1.2, 1.3].map((v) => (
                          <button key={v} onClick={() => updateRecording(c.id, { speed: v })} className={cx("flex-1 rounded-md border py-1 text-xs font-semibold", Math.abs(c.speed - v) < 0.01 ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 hover:border-neutral-500")}>
                            {v}×
                          </button>
                        ))}
                      </div>
                      <Toggle label="Potong hening di awal & akhir" checked={c.trimSilence} onChange={(v) => updateRecording(c.id, { trimSilence: v })} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {(
          <Button variant="secondary" size="sm" className="w-full" onClick={() => setTab("subtitle")}>
            Lanjut atur subtitle →
          </Button>
        )}
      </Section>
      )}
      {clips.length > 0 && <VoiceFxSection onPlay={playUrl} playingId={playingId} />}
    </>
  );
}
