"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Switch } from "@/components/ui";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { setOptInAction } from "./actions";

export function OptIn({ initial, phone }: { initial: boolean; phone: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[14px] text-ink-2 leading-6">{t.proj.optInBody.replace("{phone}", phone || "—")}</p>
      <Switch
        checked={on}
        label={on ? t.proj.optInOn : t.proj.optInOff}
        disabled={!phone}
        onChange={(v) => {
          setOn(v);
          start(async () => {
            const r = await setOptInAction(v);
            if (!r.ok) { setOn(!v); toast(t.auth.errors.generic, "danger"); return; }
            router.refresh();
          });
        }}
      />
    </div>
  );
}
