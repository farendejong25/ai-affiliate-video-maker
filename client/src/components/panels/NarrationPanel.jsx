import React, { useEffect, useRef, useState } from "react";
import { useProject } from "../../store/useProject.js";
import { synthesize } from "../../lib/api.js";
import { Section, Slider, Button, Icon, Select, NumberInput, Spinner, cx } from "../ui.jsx";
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
  const { setTts, setScript, setClips, updateClip, removeClip, toast, select, setTab } = useProject.getState();

  const [busy, setBusy] = useState(null); // {kind:'generate'|'preview'|'clip', id, progress}
  const [playingId, setPlayingId] = useState(null);
  const [offset, setOffset] = useState(0.3);
  const abortRef = useRef(null);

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

  if (config?.error) {
    return (
      <Section title="Suara AI">
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{config.error}</p>
        <Button variant="secondary" size="sm" onClick={() => useProject.getState().loadTtsConfig()}>
          <Icon name="refresh" /> Coba lagi
        </Button>
      </Section>
    );
  }
  if (!config) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-neutral-500">
        <Spinner /> Memuat konfigurasi suara AI…
      </div>
    );
  }

  const provider = config.providers.find((p) => p.id === tts.provider) || config.providers[0];
  const paragraphs = splitParagraphs(script);
  const req = (text, character = tts.character) => ({ text, character, speed: tts.speed, provider: provider.id });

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
        <p className="text-xs text-neutral-500">Setiap baris menjadi satu klip suara, sehingga posisinya bisa diatur di timeline.</p>
      </Section>

      <Section title="2 · Pilih suara AI">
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

      <Section title="3 · Generate voice-over">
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
        {clips.length > 0 && <p className="text-xs text-neutral-500">Generate ulang akan mengganti semua klip suara di bawah.</p>}

        {clips.length > 0 && (
          <ul className="space-y-2">
            {clips.map((c, i) => {
              const over = c.start + c.duration > dur + 0.05;
              return (
                <li key={c.id} className="rounded-lg border border-neutral-200 p-2.5" onClick={() => select({ type: "clip", id: c.id })}>
                  <div className="flex items-start gap-2">
                    <button
                      onClick={(e) => { e.stopPropagation(); playUrl(c.url, c.id); }}
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-200 text-neutral-900 hover:bg-amber-300"
                      title="Dengarkan klip"
                    >
                      <Icon name={playingId === c.id ? "pause" : "play"} fill className="h-3.5 w-3.5" />
                    </button>
                    <p className="flex-1 text-xs leading-snug text-neutral-700">
                      <span className="font-bold text-neutral-400">#{i + 1} </span>{c.text}
                    </p>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[11px] text-neutral-500">Mulai</span>
                    <NumberInput className="h-7 w-20" value={c.start} min={0} onChange={(v) => updateClip(c.id, { start: Math.max(0, v) })} />
                    <span className={cx("text-[11px] tabular-nums", over ? "font-semibold text-amber-700" : "text-neutral-500")}>
                      {c.duration.toFixed(1)} dtk{over && " · melewati video"}
                    </span>
                    <div className="ml-auto flex">
                      <button title="Generate ulang dengan suara terpilih" onClick={(e) => { e.stopPropagation(); regenerate(c); }} className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100" disabled={!!busy}>
                        {busy?.id === c.id ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" />}
                      </button>
                      <button title="Hapus klip" onClick={(e) => { e.stopPropagation(); removeClip(c.id); }} className="rounded p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600">
                        <Icon name="trash" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {clips.length > 0 && (
          <Button variant="secondary" size="sm" className="w-full" onClick={() => setTab("subtitle")}>
            Lanjut atur subtitle →
          </Button>
        )}
      </Section>
    </>
  );
}
