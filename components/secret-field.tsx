"use client";

import { Check, Copy, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "./toast";

/** A read-only value with copy (and optional show/hide). Used for project credentials. */
export function SecretField({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(!secret);
  const [done, setDone] = useState(false);
  return (
    <div>
      <p className="text-[13px] text-ink-3">{label}</p>
      <div className="mt-1 flex items-center gap-2 rounded-[12px] border border-line-strong bg-field px-3.5 h-11">
        <span className="num flex-1 truncate font-semibold tracking-wide" dir="ltr">{shown ? value : "•".repeat(Math.min(value.length, 19))}</span>
        {secret && (
          <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? t.creds.hide : t.creds.show} className="size-8 grid place-items-center rounded-lg text-ink-3 hover:text-ink hover:bg-surface-2">
            {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setDone(true);
              toast(t.creds.copied);
              setTimeout(() => setDone(false), 1500);
            } catch {}
          }}
          aria-label={t.creds.copy}
          className="size-8 grid place-items-center rounded-lg text-ink-3 hover:text-ink hover:bg-surface-2"
        >
          {done ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
        </button>
      </div>
    </div>
  );
}
