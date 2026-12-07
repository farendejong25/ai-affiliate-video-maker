import React from "react";

export function cx(...c) {
  return c.filter(Boolean).join(" ");
}

export function Button({ variant = "primary", size = "md", className, loading, children, disabled, ...props }) {
  const v = {
    primary: "bg-neutral-900 text-white hover:bg-neutral-800 disabled:bg-neutral-300",
    secondary: "bg-white text-neutral-900 border border-neutral-300 hover:bg-neutral-50 disabled:text-neutral-400",
    ghost: "text-neutral-700 hover:bg-neutral-200/60 disabled:text-neutral-300",
    danger: "text-red-600 hover:bg-red-50 disabled:text-neutral-300",
  }[variant];
  const s = { sm: "h-8 px-3 text-xs", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-base" }[size];
  return (
    <button
      className={cx("inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed", v, s, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function Spinner({ className = "h-5 w-5" }) {
  return (
    <svg className={cx("animate-spin", className)} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Section({ title, children, right, className }) {
  return (
    <section className={cx("border-b border-neutral-200 px-4 py-4 last:border-0", className)}>
      {title && (
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">{title}</h3>
          {right}
        </div>
      )}
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-sm font-medium text-neutral-700">{label}</span>
        {hint && <span className="text-xs tabular-nums text-neutral-500">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

export function Slider({ label, value, min, max, step = 0.01, onChange, format = (v) => v }) {
  return (
    <Field label={label} hint={format(value)}>
      <input type="range" className="w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </Field>
  );
}

export function Select({ value, onChange, options, className }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cx("h-9 w-full rounded-lg border border-neutral-300 bg-white px-2 text-sm focus:border-neutral-900 focus:outline-none", className)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} style={o.style}>{o.label}</option>
      ))}
    </select>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="flex rounded-lg bg-neutral-100 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            "flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition",
            value === o.value ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500 hover:text-neutral-800"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, compact }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className={cx("flex items-center py-0.5", compact ? "gap-2" : "w-full justify-between")}>
      <span className="text-sm font-medium text-neutral-700">{label}</span>
      <span className={cx("relative h-5 w-9 rounded-full transition", checked ? "bg-neutral-900" : "bg-neutral-300")}>
        <span className={cx("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
      </span>
    </button>
  );
}

export function ColorInput({ label, value, onChange }) {
  return (
    <label className="flex items-center gap-2">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-8 cursor-pointer" />
      <span className="text-xs text-neutral-600">{label}</span>
    </label>
  );
}

export function NumberInput({ value, onChange, step = 0.1, min, max, className }) {
  return (
    <input
      type="number"
      value={Number(value.toFixed(2))}
      step={step}
      min={min}
      max={max}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (Number.isFinite(n)) onChange(n);
      }}
      className={cx("h-8 w-full rounded-md border border-neutral-300 bg-white px-2 text-sm tabular-nums focus:border-neutral-900 focus:outline-none", className)}
    />
  );
}

const paths = {
  play: "M8 5v14l11-7z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  upload: "M12 16V4m0 0l-4 4m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2",
  plus: "M12 5v14M5 12h14",
  trash: "M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4h6v3",
  copy: "M8 8h11v11H8zM5 16V5h11",
  volume: "M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13",
  mic: "M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3",
  type: "M4 7V5h16v2M9 19h6M12 5v14",
  film: "M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4",
  sub: "M3 5h18v14H3zM7 13h4M13 13h4M7 16h10",
  music: "M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM21 16a3 3 0 11-6 0 3 3 0 016 0z",
  download: "M12 4v12m0 0l-4-4m4 4l4-4M4 20h16",
  x: "M6 6l12 12M18 6L6 18",
  check: "M5 12l5 5L20 7",
  refresh: "M4 4v6h6M20 20v-6h-6M5 15a7 7 0 0012 3M19 9A7 7 0 007 6",
  scissors: "M6 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM8.1 8.1L20 20M8.1 15.9L20 4",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  rewind: "M11 19l-7-7 7-7v14zM20 19l-7-7 7-7v14z",
};

export function Icon({ name, className = "h-4 w-4", fill = false }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={fill ? "currentColor" : "none"} stroke={fill ? "none" : "currentColor"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
