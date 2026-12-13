"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Languages, Monitor, Moon, Sun } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { requestLocale } from "./lang-curtain";

const YEAR = 60 * 60 * 24 * 365;

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const next = locale === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (requestLocale(next)) return;
        document.cookie = `locale=${next}; path=/; max-age=${YEAR}; samesite=lax`;
        document.documentElement.lang = next;
        document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
        start(() => router.refresh());
      }}
      className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-line bg-surface text-[13.5px] font-semibold text-ink-2 hover:text-ink hover:bg-surface-2 active:scale-95 transition-[background-color,color,transform] shadow-[inset_0_1px_0_rgba(255,255,255,.35)]"
      aria-label={t.common.language}
    >
      <Languages className="size-4" />
      {compact ? (next === "en" ? "EN" : "ع") : next === "en" ? "English" : "العربية"}
    </button>
  );
}

type Theme = "light" | "dark" | "system";

function applyTheme(v: Theme) {
  const resolved = v === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : v;
  document.documentElement.dataset.theme = resolved;
}

export function ThemeSwitch() {
  const { t } = useI18n();
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    const m = document.cookie.match(/(?:^|; )theme=(light|dark|system)/);
    setTheme((m?.[1] as Theme) ?? "system");
  }, []);
  const opts: { v: Theme; icon: typeof Sun; label: string }[] = [
    { v: "light", icon: Sun, label: t.common.light },
    { v: "dark", icon: Moon, label: t.common.dark },
    { v: "system", icon: Monitor, label: t.common.system },
  ];
  return (
    <div role="radiogroup" aria-label={t.common.theme} className="inline-flex rounded-full border border-line bg-surface p-0.5 gap-0.5">
      {opts.map(({ v, icon: I, label }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={theme === v}
          title={label}
          aria-label={label}
          onClick={() => {
            setTheme(v);
            document.cookie = `theme=${v}; path=/; max-age=${YEAR}; samesite=lax`;
            applyTheme(v);
          }}
          className={`size-8 grid place-items-center rounded-full transition-all ${theme === v ? "bg-solid text-ink shadow-[0_2px_8px_rgba(0,0,0,.18)]" : "text-ink-3 hover:text-ink"}`}
        >
          <I className="size-4" />
        </button>
      ))}
    </div>
  );
}
