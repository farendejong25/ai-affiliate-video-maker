import React, { useEffect, useState } from "react";
import { useProject } from "../../store/useProject.js";
import { FX_PRESETS, ensureVoiceFx, isFxActive, voiceSrc } from "../../lib/voiceFx.js";
import { Section, Slider, Toggle, Spinner, Icon, cx } from "../ui.jsx";

/** Pengaturan efek suara untuk semua voice-over (rekaman maupun AI). */
export default function VoiceFxSection({ onPlay, playingId }) {
  const fx = useProject((s) => s.voiceFx);
  const clips = useProject((s) => s.clips);
  const processing = useProject((s) => s.fxProcessing);
  const setVoiceFx = useProject((s) => s.setVoiceFx);
  const toast = useProject((s) => s.toast);
  const [error, setError] = useState(null);
  const clipKey = clips.map((c) => c.id + c.url).join("|");

  // Terapkan otomatis (debounce) saat pengaturan atau klip berubah
  useEffect(() => {
    if (!clips.length) return;
    const t = setTimeout(() => {
      setError(null);
      ensureVoiceFx().catch((e) => {
        if (e.name === "AbortError") return;
        setError(e.message);
        toast(e.message);
      });
    }, 450);
    return () => clearTimeout(t);
  }, [fx.preset, fx.strength, fx.studio, clipKey]);

  const first = clips[0];
  const active = isFxActive(fx);
  const ready = first && (!active || first.fxUrl);

  return (
    <Section title="Efek suara" right={processing && <span className="flex items-center gap-1 text-xs text-neutral-500"><Spinner className="h-3.5 w-3.5" /> Memproses…</span>}>
      <div className="grid grid-cols-3 gap-2">
        {FX_PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => setVoiceFx({ preset: p.id })}
            className={cx(
              "rounded-xl border p-2.5 text-left transition",
              fx.preset === p.id ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 hover:border-neutral-400"
            )}
          >
            <p className="text-xs font-semibold leading-tight">{p.label}</p>
            <p className={cx("mt-1 text-[10px] leading-snug", fx.preset === p.id ? "text-neutral-300" : "text-neutral-500")}>{p.desc}</p>
          </button>
        ))}
      </div>
      {fx.preset !== "none" && (
        <Slider
          label="Kekuatan efek"
          value={fx.strength}
          min={0.2}
          max={1}
          step={0.05}
          onChange={(v) => setVoiceFx({ strength: v })}
          format={(v) => `${Math.round(v * 100)}%`}
        />
      )}
      <Toggle label="🎙 Studio jernih (kurangi noise & ratakan volume)" checked={fx.studio} onChange={(v) => setVoiceFx({ studio: v })} />

      {first && (
        <div className="flex gap-2">
          <button
            onClick={() => onPlay(first.url, "fx-raw")}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 py-2 text-xs font-semibold hover:bg-neutral-50"
          >
            <Icon name={playingId === "fx-raw" ? "pause" : "play"} fill className="h-3.5 w-3.5" /> Suara asli
          </button>
          <button
            disabled={!ready || processing}
            onClick={() => onPlay(voiceSrc(first), "fx-on")}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-neutral-900 py-2 text-xs font-semibold text-white disabled:bg-neutral-300"
          >
            {processing ? <Spinner className="h-3.5 w-3.5" /> : <Icon name={playingId === "fx-on" ? "pause" : "play"} fill className="h-3.5 w-3.5" />} Dengar hasil efek
          </button>
        </div>
      )}
      {error && <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p>}
      <p className="text-xs text-neutral-500">
        Tempo bacamu tidak berubah, jadi subtitle tetap sinkron. Efek dipakai di preview dan hasil export.
        {fx.preset === "female" && " Kalau suaramu berat, naikkan kekuatan efek. Kalau terdengar cempreng, turunkan."}
      </p>
    </Section>
  );
}
