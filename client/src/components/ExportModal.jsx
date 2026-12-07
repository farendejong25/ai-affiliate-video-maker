import React, { useEffect, useRef, useState } from "react";
import { useProject } from "../store/useProject.js";
import { buildExportForm } from "../lib/exportProject.js";
import { startExport, getExportStatus, cancelExport, downloadUrl } from "../lib/api.js";
import { Button, Icon, Spinner, Segmented, cx } from "./ui.jsx";
import { fmtTime } from "../lib/format.js";

const STAGES = [
  { key: "prepare", label: "Menyiapkan teks & subtitle" },
  { key: "upload", label: "Mengunggah ke server" },
  { key: "render", label: "Merender video" },
];

export default function ExportModal() {
  const open = useProject((s) => s.exportOpen);
  const setOpen = useProject((s) => s.setExportOpen);
  const dur = useProject((s) => s.trim.end - s.trim.start);
  const clips = useProject((s) => s.clips.length);
  const texts = useProject((s) => s.texts.length);
  const resolution = useProject((s) => s.exportResolution);
  const setResolution = useProject((s) => s.setExportResolution);
  const resLabel = resolution === 1080 ? "1080×1920" : "720×1280";
  const [stage, setStage] = useState(null); // prepare|upload|render|done|error
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [jobId, setJobId] = useState(null);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!open) { setStage(null); setError(null); setProgress(0); setJobId(null); }
  }, [open]);

  if (!open) return null;
  const busy = ["prepare", "upload", "render"].includes(stage);

  async function run() {
    cancelled.current = false;
    setError(null);
    setProgress(0);
    let id = null;
    try {
      setStage("prepare");
      const fd = await buildExportForm(useProject.getState());
      if (cancelled.current) return;
      setStage("upload");
      id = await startExport(fd, (p) => setProgress(p));
      setJobId(id);
      setStage("render");
      setProgress(0);
      while (!cancelled.current) {
        await new Promise((r) => setTimeout(r, 800));
        const st = await getExportStatus(id);
        setProgress(st.progress || 0);
        if (st.status === "done") {
          setStage("done");
          useProject.setState({ hasExported: true });
          return;
        }
        if (st.status === "error") throw new Error(st.error || "Render gagal.");
        if (st.status === "cancelled") return;
      }
    } catch (e) {
      if (cancelled.current) return;
      setError(e.message);
      setStage("error");
    }
  }

  function cancel() {
    cancelled.current = true;
    if (jobId) cancelExport(jobId);
    setStage(null);
    setJobId(null);
  }

  const stageIdx = STAGES.findIndex((s) => s.key === stage);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => !busy && setOpen(false)}>
      <div className="max-h-[92vh] w-full max-w-md overflow-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Export video</h2>
          {!busy && (
            <button onClick={() => setOpen(false)} className="rounded p-1 text-neutral-500 hover:bg-neutral-100"><Icon name="x" className="h-5 w-5" /></button>
          )}
        </div>

        <div className="mb-3">
          <p className="mb-1.5 text-sm font-medium text-neutral-700">Kualitas</p>
          <Segmented
            value={String(resolution)}
            onChange={(v) => !busy && setResolution(Number(v))}
            options={[{ value: "720", label: "HD 720p (disarankan)" }, { value: "1080", label: "Full HD 1080p" }]}
          />
          <p className="mt-1.5 text-xs text-neutral-500">
            {resolution === 720
              ? "Ukuran file lebih kecil dan tidak pecah saat dikompres ulang oleh aplikasi affiliate."
              : "Lebih tajam, tapi file lebih besar. Beberapa aplikasi mengompres ulang video Full HD."}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[["Format", "MP4 · H.264"], ["Resolusi", resLabel], ["Rasio · FPS", "9:16 · 30"], ["Durasi", fmtTime(dur, true)], ["Voice-over", `${clips} klip`], ["Teks", `${texts} item`]].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-neutral-50 px-2 py-2">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">{k}</dt>
              <dd className="text-sm font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-center text-xs text-neutral-500">Siap untuk TikTok, Shopee Video, dan Instagram Reels.</p>

        {(busy || stage === "done") && (
          <ol className="mt-5 space-y-2">
            {STAGES.map((s, i) => {
              const done = stage === "done" || i < stageIdx;
              const active = i === stageIdx;
              return (
                <li key={s.key} className="flex items-center gap-3 text-sm">
                  <span className={cx("flex h-6 w-6 items-center justify-center rounded-full", done ? "bg-neutral-900 text-white" : active ? "bg-neutral-200" : "bg-neutral-100 text-neutral-400")}>
                    {done ? <Icon name="check" className="h-3.5 w-3.5" /> : active ? <Spinner className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className={cx("flex-1", !done && !active && "text-neutral-400")}>{s.label}</span>
                  {active && s.key !== "prepare" && <span className="text-xs tabular-nums text-neutral-500">{Math.round(progress * 100)}%</span>}
                </li>
              );
            })}
          </ol>
        )}
        {busy && stage !== "prepare" && (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-100">
            <div className="h-full rounded-full bg-neutral-900 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}

        {stage === "error" && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {stage === "done" && (
          <div className="mt-4">
            <video src={downloadUrl(jobId)} controls playsInline className="mx-auto aspect-[9/16] max-h-[40vh] rounded-lg bg-black" />
          </div>
        )}

        <div className="mt-5 flex gap-2">
          {stage === "done" ? (
            <>
              <a href={downloadUrl(jobId)} download className="flex-1">
                <Button className="w-full" size="lg"><Icon name="download" /> Download MP4</Button>
              </a>
              <Button variant="secondary" size="lg" onClick={run}>Ulangi</Button>
            </>
          ) : busy ? (
            <Button variant="secondary" className="w-full" onClick={cancel}>Batalkan</Button>
          ) : (
            <Button className="w-full" size="lg" onClick={run}>
              <Icon name="film" /> {stage === "error" ? "Coba lagi" : "Mulai export"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
