"use client";

import React from "react";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "main" | "plain" | "quiet" | "danger"; on?: boolean };
const TONES = {
  main: "bg-[#FFCA58] text-[#15172B] hover:bg-[#ffd985]",
  plain: "bg-[#2A2F57] text-[#FFF1D6] hover:bg-[#363c6e]",
  quiet: "text-[#FFF1D6]/80 hover:bg-[#FFF1D6]/10 hover:text-[#FFF1D6]",
  danger: "bg-[#E4414C]/15 text-[#FF8B92] hover:bg-[#E4414C]/30",
};

export function Button({ tone = "plain", on, className = "", ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] disabled:cursor-not-allowed disabled:opacity-40 ${on ? "bg-[#54D6A5] text-[#15172B]" : TONES[tone]} ${className}`}
      {...rest}
    />
  );
}

export function Slider({ label, value, min, max, step, show, onChange, disabled }: {
  label: string; value: number; min: number; max: number; step: number; show?: (v: number) => string; onChange: (v: number) => void; disabled?: boolean;
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 flex justify-between text-[#FFF1D6]/75">
        <span>{label}</span>
        <span className="tabular-nums text-[#FFF1D6]">{show ? show(value) : value}</span>
      </span>
      <input type="range" className="w-full accent-[#FFCA58]" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export const inputClass =
  "w-full rounded-md border border-[#FFF1D6]/20 bg-[#0E1020] px-2.5 py-1.5 text-sm text-[#FFF1D6] placeholder:text-[#FFF1D6]/60 focus:border-[#FFCA58] focus:outline-none";

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-[#FFF1D6]/75">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

export function Select<T extends string>({ value, options, onChange, ...rest }: {
  value: T; options: readonly (T | { value: T; label: string })[]; onChange: (v: T) => void;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "value">) {
  return (
    <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value as T)} {...rest}>
      {options.map((o) => {
        const { value: v, label } = typeof o === "string" ? { value: o, label: o } : o;
        // Plain words start with a capital. Model names and the like are left as they are.
        return <option key={v} value={v}>{/^[a-z][a-z ,-]*$/.test(label) ? label[0].toUpperCase() + label.slice(1) : label}</option>;
      })}
    </select>
  );
}

/** Native dialog: focus trapping, Escape and the backdrop come from the browser. */
export function Modal({ title, open, onClose, children, wide }: { title: string; open: boolean; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`pointer-events-auto m-auto max-h-[88dvh] ${wide ? "w-[min(60rem,calc(100vw-1.5rem))]" : "w-[min(36rem,calc(100vw-1.5rem))]"} overflow-auto rounded-xl border border-[#FFCA58]/40 bg-[#1C2040] p-0 text-[#FFF1D6] backdrop:bg-[#090A12]/75`}
    >
      {open && (
        <div className="p-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold">{title}</h2>
            <Button tone="quiet" onClick={onClose}>Close</Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export const LANGUAGE_NAMES: Record<string, string> = {
  "hi-IN": "Hindi", "en-IN": "English", "bn-IN": "Bengali", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam", "mr-IN": "Marathi",
  "od-IN": "Odia", "pa-IN": "Punjabi", "ta-IN": "Tamil", "te-IN": "Telugu",
};
export const LANGUAGE_OPTIONS = Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ value, label }));

export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
