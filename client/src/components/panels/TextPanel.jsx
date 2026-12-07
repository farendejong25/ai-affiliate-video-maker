import React from "react";
import { useProject } from "../../store/useProject.js";
import { Section, Button, Icon, NumberInput, Field, cx } from "../ui.jsx";
import StyleEditor from "./StyleEditor.jsx";
import { fmtTime, clamp } from "../../lib/format.js";

const PRESETS = [
  { key: "title", label: "Judul" },
  { key: "price", label: "Harga / Diskon" },
  { key: "cta", label: "Call to action" },
  { key: "plain", label: "Teks bebas" },
];

export default function TextPanel() {
  const texts = useProject((s) => s.texts);
  const selection = useProject((s) => s.selection);
  const dur = useProject((s) => s.trim.end - s.trim.start);
  const { addText, updateText, removeText, duplicateText, select, setTime } = useProject.getState();
  const sel = texts.find((t) => selection?.type === "text" && t.id === selection.id);
  const now = () => useProject.getState().currentTime;

  return (
    <>
      <Section title="Tambah teks promosi">
        <div className="grid grid-cols-2 gap-2">
          {PRESETS.map((p) => (
            <Button key={p.key} variant="secondary" size="sm" onClick={() => addText(p.key)}>
              <Icon name="plus" /> {p.label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-neutral-500">Teks muncul di posisi playhead. Seret teks langsung di preview untuk memindahkan.</p>
      </Section>

      {texts.length > 0 && (
        <Section title={`Daftar teks (${texts.length})`}>
          <ul className="space-y-1.5">
            {texts.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => { select({ type: "text", id: t.id }); setTime(t.start); }}
                  className={cx(
                    "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm",
                    sel?.id === t.id ? "border-neutral-900 bg-neutral-50" : "border-neutral-200 hover:border-neutral-400"
                  )}
                >
                  <Icon name="type" className="h-4 w-4 shrink-0 text-neutral-400" />
                  <span className="flex-1 truncate font-medium">{t.text || "(kosong)"}</span>
                  <span className="text-[11px] tabular-nums text-neutral-500">{fmtTime(t.start, true)}–{fmtTime(t.end, true)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {sel ? (
        <Section
          title="Edit teks"
          right={
            <div className="flex">
              <button title="Duplikat" onClick={() => duplicateText(sel.id)} className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100"><Icon name="copy" /></button>
              <button title="Hapus" onClick={() => removeText(sel.id)} className="rounded p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600"><Icon name="trash" /></button>
            </div>
          }
        >
          <textarea
            value={sel.text}
            onChange={(e) => updateText(sel.id, { text: e.target.value })}
            rows={2}
            className="w-full resize-y rounded-lg border border-neutral-300 p-2.5 text-sm focus:border-neutral-900 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Muncul (dtk)">
              <NumberInput value={sel.start} min={0} onChange={(v) => updateText(sel.id, { start: clamp(v, 0, sel.end - 0.1) })} />
            </Field>
            <Field label="Hilang (dtk)">
              <NumberInput value={sel.end} min={0} onChange={(v) => updateText(sel.id, { end: clamp(v, sel.start + 0.1, dur) })} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" size="sm" onClick={() => updateText(sel.id, { start: clamp(now(), 0, sel.end - 0.1) })}>Muncul di sini</Button>
            <Button variant="secondary" size="sm" onClick={() => updateText(sel.id, { end: clamp(now(), sel.start + 0.1, dur) })}>Hilang di sini</Button>
            <Button variant="secondary" size="sm" onClick={() => updateText(sel.id, { start: 0, end: dur })}>Sepanjang video</Button>
          </div>
          <StyleEditor value={sel} onChange={(patch) => updateText(sel.id, patch)} />
        </Section>
      ) : (
        texts.length > 0 && <p className="px-4 py-6 text-center text-sm text-neutral-500">Pilih teks di daftar, timeline, atau preview untuk mengedit.</p>
      )}
    </>
  );
}
