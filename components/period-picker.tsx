"use client";

import { useRouter, usePathname } from "next/navigation";
import { useState } from "react";
import { Button, Input } from "./ui";
import { useI18n } from "@/lib/i18n/client";

export function PeriodPicker({ from, to, extra }: { from: string; to: string; extra?: Record<string, string> }) {
  const { t } = useI18n();
  const router = useRouter();
  const path = usePathname();
  const [f, setF] = useState(from);
  const [e, setE] = useState(to);
  return (
    <form
      className="flex flex-wrap items-end gap-3 no-print"
      onSubmit={(ev) => {
        ev.preventDefault();
        const q = new URLSearchParams({ ...extra, from: f, to: e });
        router.push(`${path}?${q}`);
      }}
    >
      <label className="flex flex-col gap-1 text-[13px] text-ink-3">{t.common.from}<Input type="date" value={f} max={e} onChange={(x) => setF(x.target.value)} className="w-44" required /></label>
      <label className="flex flex-col gap-1 text-[13px] text-ink-3">{t.common.to}<Input type="date" value={e} min={f} onChange={(x) => setE(x.target.value)} className="w-44" required /></label>
      <Button type="submit" variant="outline">{t.common.apply}</Button>
    </form>
  );
}
