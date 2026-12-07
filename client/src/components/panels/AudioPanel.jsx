import React, { useRef, useState } from "react";
import { useProject } from "../../store/useProject.js";
import { Section, Slider, Button, Icon } from "../ui.jsx";
import { audioDuration } from "../../lib/api.js";
import { fmtTime } from "../../lib/format.js";

const pct = (v) => `${Math.round(v * 100)}%`;

export default function AudioPanel() {
  const audio = useProject((s) => s.audio);
  const hasClips = useProject((s) => s.clips.length > 0);
  const { setAudio, toast } = useProject.getState();
  const inputRef = useRef(null);
  const [loading, setLoading] = useState(false);

  async function addMusic(file) {
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name)) {
      toast("File musik harus berupa audio (MP3, WAV, M4A, OGG).");
      return;
    }
    if (file.size > 50 * 1024 * 1024) { toast("Ukuran musik maksimal 50 MB."); return; }
    setLoading(true);
    try {
      const duration = await audioDuration(file);
      if (audio.music?.url) URL.revokeObjectURL(audio.music.url);
      setAudio({ music: { file, name: file.name, url: URL.createObjectURL(file), duration } });
      toast("Musik latar ditambahkan", "success");
    } catch {
      toast("Musik tidak dapat dibaca. Coba format MP3.");
    } finally {
      setLoading(false);
      inputRef.current.value = "";
    }
  }

  return (
    <>
      <Section title="Volume">
        <Slider label="Audio asli video" value={audio.originalVolume} min={0} max={2} step={0.05} onChange={(v) => setAudio({ originalVolume: v })} format={pct} />
        <Slider label="Voice-over AI" value={audio.voiceVolume} min={0} max={2} step={0.05} onChange={(v) => setAudio({ voiceVolume: v })} format={pct} />
        {!hasClips && <p className="text-xs text-neutral-500">Belum ada voice-over.</p>}
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setAudio({ originalVolume: 0 })}>Bisukan audio asli</Button>
          <Button variant="secondary" size="sm" onClick={() => setAudio({ originalVolume: 0.25, voiceVolume: 1.2 })}>Fokus ke narasi</Button>
        </div>
      </Section>
      <Section title="Musik latar (opsional)">
        {audio.music ? (
          <>
            <div className="flex items-center gap-2 rounded-lg bg-neutral-50 p-3">
              <Icon name="music" className="h-4 w-4 text-neutral-500" />
              <span className="flex-1 truncate text-sm font-medium" title={audio.music.name}>{audio.music.name}</span>
              <span className="text-xs text-neutral-500">{fmtTime(audio.music.duration)}</span>
              <button
                title="Hapus musik"
                onClick={() => { URL.revokeObjectURL(audio.music.url); setAudio({ music: null }); }}
                className="rounded p-1 text-neutral-500 hover:bg-red-50 hover:text-red-600"
              >
                <Icon name="trash" />
              </button>
            </div>
            <Slider label="Volume musik" value={audio.musicVolume} min={0} max={1.5} step={0.05} onChange={(v) => setAudio({ musicVolume: v })} format={pct} />
            <p className="text-xs text-neutral-500">Musik diulang otomatis dan memudar di 1,5 detik terakhir saat export.</p>
          </>
        ) : (
          <Button variant="secondary" className="w-full" loading={loading} onClick={() => inputRef.current.click()}>
            <Icon name="music" /> Tambah musik latar
          </Button>
        )}
        <input ref={inputRef} type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg" className="hidden" onChange={(e) => addMusic(e.target.files?.[0])} />
        <p className="text-xs text-neutral-500">Gunakan musik bebas royalti agar aman diunggah ke TikTok/Shopee/Reels.</p>
      </Section>
    </>
  );
}
