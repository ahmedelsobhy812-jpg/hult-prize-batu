import type { Locale } from "./i18n/dict";

const tz = "Africa/Cairo";
const tag = (l: Locale) => (l === "ar" ? "ar-EG-u-nu-latn" : "en-GB");

export function fmtDate(v: string | Date | null | undefined, l: Locale) {
  if (!v) return "—";
  return new Intl.DateTimeFormat(tag(l), { timeZone: tz, day: "numeric", month: "short", year: "numeric" }).format(new Date(v));
}

export function fmtTime(v: string | Date | null | undefined, l: Locale) {
  if (!v) return "—";
  return new Intl.DateTimeFormat(tag(l), { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(v));
}

export function fmtDateTime(v: string | Date | null | undefined, l: Locale) {
  if (!v) return "—";
  return new Intl.DateTimeFormat(tag(l), {
    timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(v));
}

export function fmtClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function fmtDuration(totalSeconds: number, l: Locale) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const H = l === "ar" ? "س" : "h";
  const M = l === "ar" ? "د" : "m";
  return h > 0 ? `${h}${H} ${m}${M}` : `${m}${M}`;
}

export function fmtNumber(n: number, l: Locale, digits = 0) {
  return new Intl.NumberFormat(tag(l), { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
}

export function dayKey(v: string | Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(v));
}
