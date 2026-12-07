import React, { useRef, useState } from "react";
import { useProject } from "../../store/useProject.js";
import { Section, Slider, Segmented, Button, Icon, NumberInput, Field } from "../ui.jsx";
import { fmtTime, fmtBytes } from "../../lib/format.js";
import { loadVideoMeta } from "../UploadScreen.jsx";

export default function VideoPanel() {
  const video = useProject((s) => s.video);
  const trim = useProject((s) => s.trim);
  const fit = useProject((s) => s.fit);
  const { setTrim, setFit, setTime, toast } = useProject.getState();
  const inputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const portrait = video.height >= video.width;

  const absNow = () => trim.start + useProject.getState().currentTime;

  async function replace(file) {
    if (!file) return;
    setLoading(true);
    try {
      const meta = await loadVideoMeta(file);
      const s = useProject.getState();
      const keep = { texts: s.texts, clips: s.clips };
      s.setVideo(meta);
      useProject.setState({ ...keep, tab: "video" });
      toast("Video diganti", "success");
    } catch (e) {
      toast(e.message);
    } finally {
      setLoading(false);
      inputRef.current.value = "";
    }
  }

  return (
    <>
      <Section title="Video sumber">
        <div className="rounded-lg bg-neutral-50 p-3 text-sm">
          <p className="truncate font-semibold" title={video.name}>{video.name}</p>
          <p className="mt-1 text-xs text-neutral-500">
            {video.width}×{video.height} · {portrait ? "Portrait" : "Landscape"} · {fmtTime(video.duration)} · {fmtBytes(video.size)}
          </p>
        </div>
        <Button variant="secondary" size="sm" loading={loading} onClick={() => inputRef.current.click()}>
          <Icon name="upload" /> Ganti video
        </Button>
        <input ref={inputRef} type="file" accept=".mp4,.mov,.webm,.m4v,video/*" className="hidden" onChange={(e) => replace(e.target.files?.[0])} />
      </Section>

      <Section title="Potong durasi (trim)" right={<span className="text-xs font-semibold tabular-nums">{fmtTime(trim.end - trim.start, true)}</span>}>
        <Slider
          label="Mulai"
          value={trim.start}
          min={0}
          max={video.duration}
          step={0.05}
          onChange={(v) => { setTrim({ start: v }); setTime(0); }}
          format={(v) => fmtTime(v, true)}
        />
        <Slider
          label="Selesai"
          value={trim.end}
          min={0}
          max={video.duration}
          step={0.05}
          onChange={(v) => { setTrim({ end: v }); setTime(v - useProject.getState().trim.start); }}
          format={(v) => fmtTime(v, true)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Mulai (detik)">
            <NumberInput value={trim.start} onChange={(v) => setTrim({ start: v })} min={0} />
          </Field>
          <Field label="Selesai (detik)">
            <NumberInput value={trim.end} onChange={(v) => setTrim({ end: v })} min={0} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={() => { setTrim({ start: absNow() }); setTime(0); }}>
            <Icon name="scissors" /> Mulai di playhead
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setTrim({ end: absNow() })}>
            <Icon name="scissors" /> Akhiri di playhead
          </Button>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setTrim({ start: 0, end: video.duration })}>Reset trim</Button>
      </Section>

      <Section title="Tampilan di frame 9:16">
        <Segmented
          value={fit}
          onChange={setFit}
          options={[
            { value: "fill", label: "Penuh (crop)" },
            { value: "blur", label: "Latar blur" },
            { value: "fit", label: "Utuh (hitam)" },
          ]}
        />
        <p className="text-xs text-neutral-500">
          {portrait ? "Video portrait paling cocok dengan mode Penuh." : "Untuk video landscape, Latar blur menjaga seluruh gambar tetap terlihat."}
        </p>
      </Section>
    </>
  );
}
