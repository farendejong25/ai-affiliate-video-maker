import React, { useMemo } from "react";
import { useProject } from "../../store/useProject.js";
import { Section, Toggle, Slider, Button } from "../ui.jsx";
import StyleEditor from "./StyleEditor.jsx";
import { getSubtitleChunks } from "../../lib/derived.js";
import { fmtTime } from "../../lib/format.js";
import { usesCues } from "../../lib/cues.js";

export default function SubtitlePanel() {
  const subtitle = useProject((s) => s.subtitle);
  const clips = useProject((s) => s.clips);
  const { setSubtitle, setTab, setTime, select } = useProject.getState();
  const cues = useProject((s) => s.cues);
  const chunks = useMemo(() => getSubtitleChunks(clips, subtitle.maxWords, cues), [clips, subtitle.maxWords, cues]);
  const fromScript = usesCues(clips, cues);
  const exact = clips.length > 0 && clips.every((c) => c.words?.length);

  return (
    <>
      <Section title="Subtitle otomatis">
        <Toggle label="Tampilkan subtitle dari narasi" checked={subtitle.enabled} onChange={(v) => setSubtitle({ enabled: v })} />
        {fromScript ? (
          <p className="text-xs text-neutral-500">{chunks.length} baris subtitle · dari jadwal naskah (atur di tab Suara atau geser di timeline)</p>
        ) : clips.length === 0 ? (
          <div className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-600">
            Subtitle dibuat otomatis dari voice-over.{" "}
            <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={() => setTab("narasi")}>Buat voice-over dulu</Button>
          </div>
        ) : (
          <p className="text-xs text-neutral-500">
            {chunks.length} baris subtitle · {exact ? "timing per kata dari AI (presisi)" : "timing diestimasi dari durasi suara"}
          </p>
        )}
        <Slider label="Kata per baris" value={subtitle.maxWords} min={1} max={8} step={1} onChange={(v) => setSubtitle({ maxWords: v })} format={(v) => `${v} kata`} />
      </Section>
      <Section title="Gaya subtitle">
        <div onFocus={() => select({ type: "subtitle", id: "subtitle" })}>
          <StyleEditor value={subtitle} onChange={setSubtitle} />
        </div>
      </Section>
      {subtitle.enabled && chunks.length > 0 && (
        <Section title="Baris subtitle">
          <ul className="max-h-56 space-y-1 overflow-auto scrollbar-thin">
            {chunks.map((c) => (
              <li key={c.id}>
                <button onClick={() => setTime(c.start + 0.01)} className="flex w-full gap-2 rounded px-2 py-1 text-left text-xs hover:bg-neutral-100">
                  <span className="tabular-nums text-neutral-400">{fmtTime(c.start, true)}</span>
                  <span className="text-neutral-700">{c.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
