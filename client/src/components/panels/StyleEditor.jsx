import React from "react";
import { FONTS } from "../../lib/fonts.js";
import { Field, Select, Slider, Segmented, Toggle, ColorInput } from "../ui.jsx";

const pct = (v) => `${Math.round(v * 100)}%`;

/** Editor gaya teks (dipakai untuk teks overlay & subtitle). */
export default function StyleEditor({ value, onChange }) {
  const set = (k) => (v) => onChange({ [k]: v });
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Font">
          <Select
            value={value.fontFamily}
            onChange={set("fontFamily")}
            options={FONTS.map((f) => ({ value: f.family, label: f.family, style: { fontFamily: f.family } }))}
          />
        </Field>
        <Field label="Gaya">
          <Segmented
            value={value.mode}
            onChange={set("mode")}
            options={[{ value: "outline", label: "Outline" }, { value: "box", label: "Kotak" }, { value: "plain", label: "Polos" }]}
          />
        </Field>
      </div>
      <Slider label="Ukuran" value={value.fontSize} min={24} max={200} step={1} onChange={set("fontSize")} format={(v) => `${v}px`} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ColorInput label="Teks" value={value.color} onChange={set("color")} />
        {value.mode === "outline" && <ColorInput label="Outline" value={value.strokeColor} onChange={set("strokeColor")} />}
        {value.mode === "box" && <ColorInput label="Kotak" value={value.boxColor} onChange={set("boxColor")} />}
      </div>
      {value.mode === "box" && (
        <Slider label="Transparansi kotak" value={value.boxOpacity} min={0.1} max={1} step={0.05} onChange={set("boxOpacity")} format={pct} />
      )}
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Toggle compact label="Tebal" checked={value.bold} onChange={set("bold")} />
        <Toggle compact label="Kapital" checked={value.uppercase} onChange={set("uppercase")} />
        <Toggle compact label="Bayangan" checked={value.shadow} onChange={set("shadow")} />
      </div>
      <Field label="Posisi cepat">
        <Segmented
          value={value.y < 0.33 ? "top" : value.y > 0.66 ? "bottom" : "mid"}
          onChange={(v) => onChange({ x: 0.5, y: v === "top" ? 0.15 : v === "mid" ? 0.5 : 0.8 })}
          options={[{ value: "top", label: "Atas" }, { value: "mid", label: "Tengah" }, { value: "bottom", label: "Bawah" }]}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Slider label="Posisi X" value={value.x} min={0.05} max={0.95} onChange={set("x")} format={pct} />
        <Slider label="Posisi Y" value={value.y} min={0.03} max={0.97} onChange={set("y")} format={pct} />
      </div>
      <Slider label="Lebar maksimum" value={value.maxWidth} min={0.3} max={0.96} onChange={set("maxWidth")} format={pct} />
    </div>
  );
}
