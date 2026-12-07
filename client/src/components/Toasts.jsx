import React from "react";
import { useProject } from "../store/useProject.js";
import { Icon, cx } from "./ui.jsx";

export default function Toasts() {
  const toasts = useProject((s) => s.toasts);
  const dismiss = useProject((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            "pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-lg",
            t.type === "error" ? "bg-red-600 text-white" : t.type === "warning" ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300" : "bg-neutral-900 text-white"
          )}
        >
          <span className="flex-1">{t.message}</span>
          <button onClick={() => dismiss(t.id)} className="opacity-70 hover:opacity-100"><Icon name="x" /></button>
        </div>
      ))}
    </div>
  );
}
