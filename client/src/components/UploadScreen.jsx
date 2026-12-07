import React, { useRef, useState } from "react";
import { useProject } from "../store/useProject.js";
import { Button, Icon, Spinner, cx } from "./ui.jsx";
import { fmtBytes } from "../lib/format.js";

const ACCEPT = ".mp4,.mov,.webm,.m4v,video/mp4,video/quicktime,video/webm";
const EXT_OK = /\.(mp4|mov|webm|m4v)$/i;
const MAX_MB = 500;

export function loadVideoMeta(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const timer = setTimeout(() => fail("Waktu habis saat membaca video."), 15000);
    function fail(msg) {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      reject(new Error(msg));
    }
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      if (!v.videoWidth || !Number.isFinite(v.duration)) return fail("Video tidak memiliki track gambar yang valid.");
      resolve({ file, url, name: file.name, size: file.size, duration: v.duration, width: v.videoWidth, height: v.videoHeight });
    };
    v.onerror = () =>
      fail("Browser tidak dapat memutar video ini (kemungkinan codec HEVC/H.265). Coba gunakan MP4 H.264 atau WebM.");
    v.src = url;
  });
}

export default function UploadScreen() {
  const setVideo = useProject((s) => s.setVideo);
  const toast = useProject((s) => s.toast);
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handle(file) {
    if (!file) return;
    if (!EXT_OK.test(file.name) && !/^video\/(mp4|quicktime|webm)$/.test(file.type)) {
      toast("Format tidak didukung. Gunakan MP4, MOV, atau WebM.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      toast(`Ukuran video ${fmtBytes(file.size)} melebihi batas ${MAX_MB} MB.`);
      return;
    }
    setLoading(true);
    try {
      const meta = await loadVideoMeta(file);
      if (meta.duration > 600) {
        URL.revokeObjectURL(meta.url);
        throw new Error("Durasi video maksimal 10 menit.");
      }
      setVideo(meta);
      toast("Video berhasil diunggah", "success");
    } catch (e) {
      toast(e.message);
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-64px)] max-w-3xl flex-col items-center justify-center px-4 py-10">
      <div className="mb-8 text-center">
        <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3 py-1 text-xs font-semibold text-neutral-600">
          <Icon name="sparkle" className="h-3.5 w-3.5" /> TikTok · Shopee Video · Instagram Reels
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Buat video affiliate dalam hitungan menit</h1>
        <p className="mt-3 text-neutral-600">Upload video mentah, tulis teks promosi, isi suaranya dengan AI atau rekam suaramu sendiri. Export HD 9:16 siap posting.</p>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files?.[0]); }}
        onClick={() => !loading && inputRef.current?.click()}
        className={cx(
          "flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-white px-6 py-16 text-center transition",
          drag ? "border-neutral-900 bg-neutral-50" : "border-neutral-300 hover:border-neutral-500"
        )}
      >
        {loading ? (
          <>
            <Spinner className="h-10 w-10 text-neutral-900" />
            <p className="mt-4 font-semibold">Membaca video…</p>
          </>
        ) : (
          <>
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-neutral-900 text-white">
              <Icon name="upload" className="h-6 w-6" />
            </div>
            <p className="mt-4 text-lg font-semibold">Tarik & lepas video di sini</p>
            <p className="mt-1 text-sm text-neutral-500">MP4, MOV, atau WebM · portrait atau landscape · maks {MAX_MB} MB</p>
            <Button className="mt-6" onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}>
              Pilih Video
            </Button>
          </>
        )}
        <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => handle(e.target.files?.[0])} />
      </div>

      <ol className="mt-10 grid w-full grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {["Upload video", "Tulis teks & pilih suara AI", "Atur subtitle & teks", "Export MP4 9:16"].map((s, i) => (
          <li key={s} className="rounded-xl border border-neutral-200 bg-white p-3">
            <span className="text-xs font-bold text-neutral-400">0{i + 1}</span>
            <p className="font-medium text-neutral-800">{s}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
