"use client";

import { forwardRef, useId, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";

const variants: Record<Variant, string> = {
  primary: "bg-action text-white hover:brightness-110 active:brightness-95 shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_10px_24px_-10px_rgba(126,40,139,.75)] active:scale-[.985] shine",
  secondary: "bg-brand-soft text-brand hover:bg-surface-2",
  outline: "border border-line-strong text-ink hover:bg-surface",
  ghost: "text-ink-2 hover:bg-surface hover:text-ink",
  danger: "bg-danger text-white hover:brightness-110",
};

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: "sm" | "md" | "lg" }
>(function Button({ variant = "primary", loading, size = "md", className = "", children, disabled, ...rest }, ref) {
  const sizes = { sm: "h-8 px-3 text-[13px] rounded-lg", md: "h-10 px-4 text-sm rounded-[10px]", lg: "h-12 px-6 text-[15px] rounded-xl" };
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-[filter,background-color,color] duration-150 disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

export function Field({
  label, error, hint, required, children, htmlFor, className = "",
}: { label: string; error?: string; hint?: string; required?: boolean; children: React.ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-[14px] font-semibold text-ink">
        {label}
        {required && <span className="text-danger ms-1" aria-hidden>*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[13px] text-danger" role="alert">{error}</p>
      ) : hint ? (
        <p className="text-[13px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

const inputBase =
  "w-full h-11 rounded-[12px] border bg-field px-3.5 text-[15px] text-ink placeholder:text-ink-3 transition-[border-color,box-shadow,background-color] duration-200 focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/20 focus:bg-field disabled:opacity-60";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ invalid, className = "", ...rest }, ref) {
    return <input ref={ref} aria-invalid={invalid || undefined} className={`${inputBase} ${invalid ? "border-danger" : "border-line-strong"} ${className}`} {...rest} />;
  },
);

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; showLabel: string; hideLabel: string }) {
  const { showLabel, hideLabel, ...rest } = props;
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...rest} type={show ? "text" : "password"} className="pe-11" dir="ltr" />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? hideLabel : showLabel}
        className="absolute inset-y-0 end-0 w-11 grid place-items-center text-ink-3 hover:text-ink"
      >
        {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </button>
    </div>
  );
}

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  function Select({ invalid, className = "", children, ...rest }, ref) {
    return (
      <select ref={ref} aria-invalid={invalid || undefined} className={`${inputBase} appearance-none bg-[length:16px] bg-no-repeat ps-3.5 pe-10 ${invalid ? "border-danger" : "border-line-strong"} select-chevron ${className}`} {...rest}>
        {children}
      </select>
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function Textarea({ invalid, className = "", ...rest }, ref) {
    return <textarea ref={ref} aria-invalid={invalid || undefined} className={`${inputBase} h-auto min-h-36 py-3 leading-7 resize-y ${invalid ? "border-danger" : "border-line-strong"} ${className}`} {...rest} />;
  },
);

export function Checkbox({ checked, onChange, label, invalid, id }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; invalid?: boolean; id?: string }) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <label htmlFor={cid} className="flex items-start gap-3 cursor-pointer">
      <input
        id={cid}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className={`mt-1 size-5 shrink-0 rounded-[5px] accent-[var(--accent)] ${invalid ? "outline outline-2 outline-danger" : ""}`}
      />
      <span className="text-[15px] leading-7">{label}</span>
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 disabled:opacity-50 ${checked ? "bg-accent" : "bg-line-strong"}`}
    >
      <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform duration-150 ${checked ? "translate-x-[22px] rtl:-translate-x-[22px]" : "translate-x-0.5 rtl:-translate-x-0.5"}`} />
    </button>
  );
}

const tones = {
  neutral: "bg-surface-2 text-ink-2",
  brand: "bg-brand-soft text-brand",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", children, dot }: { tone?: keyof typeof tones; children: React.ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[12.5px] font-semibold whitespace-nowrap ${tones[tone]}`}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export function Notice({ tone = "brand", children, title, action }: { tone?: "brand" | "warn" | "danger" | "ok"; title?: string; children?: React.ReactNode; action?: React.ReactNode }) {
  const map = {
    brand: "border-accent/30 bg-brand-soft",
    warn: "border-warn/30 bg-warn-soft",
    danger: "border-danger/30 bg-danger-soft",
    ok: "border-ok/30 bg-ok-soft",
  };
  return (
    <div className={`rounded-xl border px-4 py-3 flex items-start gap-3 ${map[tone]}`} role={tone === "danger" ? "alert" : "status"}>
      <div className="flex-1 text-[14px] leading-6">
        {title && <p className="font-semibold text-ink">{title}</p>}
        {children && <div className="text-ink-2">{children}</div>}
      </div>
      {action}
    </div>
  );
}
