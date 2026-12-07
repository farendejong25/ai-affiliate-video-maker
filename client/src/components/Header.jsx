import React from "react";
import { useProject } from "../store/useProject.js";
import { Button, Icon, cx } from "./ui.jsx";

export function useSteps() {
  const s = useProject();
  return [
    { label: "Upload", done: !!s.video, tab: "video" },
    { label: "Teks", done: !!s.script.trim() || s.texts.length > 0, tab: "narasi" },
    { label: "Suara", done: s.clips.length > 0 || !!s.tts.character, tab: "narasi" },
    { label: "Voice-over", done: s.clips.length > 0, tab: "narasi" },
    { label: "Subtitle", done: s.clips.length > 0 && s.subtitle.enabled, tab: "subtitle" },
    { label: "Preview", done: s.hasPreviewed, tab: null },
    { label: "Export", done: s.hasExported, tab: "export" },
  ];
}

export default function Header() {
  const video = useProject((s) => s.video);
  const recordingLive = useProject((s) => s.recordingLive);
  const steps = useSteps();
  const { setTab, setExportOpen, resetProject, setPlaying } = useProject.getState();

  return (
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/90 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white"><Icon name="play" fill className="h-4 w-4" /></div>
          <div className="leading-tight">
            <p className="whitespace-nowrap text-sm font-extrabold tracking-tight"><span className="hidden sm:inline">AI Affiliate </span>Video Maker</p>
            <p className="hidden text-[11px] text-neutral-500 sm:block">Video promosi 9:16 dengan suara AI</p>
          </div>
        </div>

        {video && (
          <ol className="mx-auto hidden items-center gap-1 xl:flex">
            {steps.map((st, i) => (
              <li key={st.label} className="flex items-center">
                <button
                  onClick={() => (st.tab === "export" ? setExportOpen(true) : st.tab ? setTab(st.tab) : setPlaying(true))}
                  className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium hover:bg-neutral-100"
                >
                  <span className={cx("flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold", st.done ? "bg-neutral-900 text-white" : "bg-neutral-200 text-neutral-500")}>
                    {st.done ? <Icon name="check" className="h-3 w-3" /> : i + 1}
                  </span>
                  <span className={st.done ? "text-neutral-900" : "text-neutral-500"}>{st.label}</span>
                </button>
                {i < steps.length - 1 && <span className="h-px w-3 bg-neutral-300" />}
              </li>
            ))}
          </ol>
        )}

        {video && !recordingLive && (
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="whitespace-nowrap"
              onClick={() => window.confirm("Mulai proyek baru? Semua perubahan akan hilang.") && resetProject()}
            >
              Proyek baru
            </Button>
            <Button size="sm" onClick={() => setExportOpen(true)}>
              <Icon name="download" /> Export
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
