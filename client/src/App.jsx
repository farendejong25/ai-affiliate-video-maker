import React, { useEffect } from "react";
import { useProject } from "./store/useProject.js";
import Header from "./components/Header.jsx";
import UploadScreen from "./components/UploadScreen.jsx";
import PreviewPlayer from "./components/PreviewPlayer.jsx";
import Timeline from "./components/Timeline.jsx";
import ExportModal from "./components/ExportModal.jsx";
import Toasts from "./components/Toasts.jsx";
import VideoPanel from "./components/panels/VideoPanel.jsx";
import NarrationPanel from "./components/panels/NarrationPanel.jsx";
import TextPanel from "./components/panels/TextPanel.jsx";
import SubtitlePanel from "./components/panels/SubtitlePanel.jsx";
import AudioPanel from "./components/panels/AudioPanel.jsx";
import { Icon, cx } from "./components/ui.jsx";

const TABS = [
  { id: "video", label: "Video", icon: "film", Panel: VideoPanel },
  { id: "narasi", label: "Suara", icon: "mic", Panel: NarrationPanel },
  { id: "teks", label: "Teks", icon: "type", Panel: TextPanel },
  { id: "subtitle", label: "Subtitle", icon: "sub", Panel: SubtitlePanel },
  { id: "audio", label: "Audio", icon: "volume", Panel: AudioPanel },
];

function useKeyboard() {
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag) || e.target.isContentEditable) return;
      const s = useProject.getState();
      if (!s.video || s.exportOpen || s.countdown > 0) return;
      if (e.code === "Space") { e.preventDefault(); s.setPlaying(!s.playing); }
      if (e.code === "ArrowLeft") s.setTime(s.currentTime - (e.shiftKey ? 1 : 0.1));
      if (e.code === "ArrowRight") s.setTime(s.currentTime + (e.shiftKey ? 1 : 0.1));
      if ((e.code === "Delete" || e.code === "Backspace") && s.selection?.type === "text") s.removeText(s.selection.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export default function App() {
  const video = useProject((s) => s.video);
  const tab = useProject((s) => s.tab);
  const setTab = useProject((s) => s.setTab);
  const recordingLive = useProject((s) => s.recordingLive);
  useKeyboard();
  useEffect(() => { useProject.getState().loadTtsConfig(); }, []);

  const Active = (TABS.find((t) => t.id === tab) || TABS[0]).Panel;

  return (
    <div className="flex min-h-full flex-col lg:h-screen lg:overflow-hidden">
      <Header />
      {!video ? (
        <UploadScreen />
      ) : (
        <main className="grid flex-1 gap-4 p-3 sm:p-4 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[minmax(0,1fr)_auto]">
          <div className="h-[62vh] min-h-[380px] min-w-0 lg:col-start-1 lg:row-start-1 lg:h-auto lg:min-h-0">
            <PreviewPlayer />
          </div>
          <aside className="flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:min-h-0">
            <nav className="flex border-b border-neutral-200">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  disabled={recordingLive}
                  className={cx(
                    "flex flex-1 flex-col items-center gap-1 border-b-2 px-1 py-2.5 text-[11px] font-semibold transition",
                    tab === t.id ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-800 disabled:opacity-40"
                  )}
                >
                  <Icon name={t.icon} className="h-4 w-4" />
                  {t.label}
                </button>
              ))}
            </nav>
            <div className="flex-1 overflow-y-auto scrollbar-thin">
              <Active />
            </div>
          </aside>
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <Timeline />
          </div>
        </main>
      )}
      <ExportModal />
      <Toasts />
    </div>
  );
}
