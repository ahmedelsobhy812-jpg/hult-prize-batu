"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Field, Input, Notice, Switch } from "@/components/ui";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { testSheetAction, updateSettingsAction } from "../actions";

type S = { open: boolean; min: number; max: number; approval: boolean; timeout: number };

export function SettingsForm({ initial }: { initial: S }) {
  const { t } = useI18n();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const bad = v.min < 1 || v.max > 10 || v.min > v.max || v.timeout < 60 || v.timeout > 3600;
  return (
    <form className="border-t border-line" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await updateSettingsAction(v); if (!r.ok) return toast(t.auth.errors.generic, "danger"); toast(t.common.saved); router.refresh(); }); }}>
      <div className="py-5 border-b border-line">
        <h2 className="font-bold text-[17px]">{t.admin.teamSize}</h2>
        <p className="mt-1 text-[14px] text-ink-2 leading-6 max-w-[62ch]">{t.admin.teamSizeLead}</p>
        <div className="mt-4 grid grid-cols-2 gap-4 max-w-sm">
          <Field label={t.admin.minSize} htmlFor="min"><Input id="min" type="number" min={1} max={10} value={v.min} onChange={(e) => setV({ ...v, min: Number(e.target.value) })} /></Field>
          <Field label={t.admin.maxSize} htmlFor="max"><Input id="max" type="number" min={1} max={10} value={v.max} onChange={(e) => setV({ ...v, max: Number(e.target.value) })} /></Field>
        </div>
        <p className="mt-3 text-[13px] text-ink-3">{fmt(t.form.eligibility, { min: v.min, max: v.max })}</p>
      </div>
      <div className="py-5 border-b border-line flex items-start justify-between gap-6">
        <div><h2 className="font-bold text-[17px]">{t.admin.approval}</h2><p className="mt-1 text-[14px] text-ink-2 max-w-[60ch]">{t.admin.approvalLead}</p></div>
        <Switch checked={v.approval} onChange={(c) => setV({ ...v, approval: c })} label={t.admin.approval} />
      </div>
      <div className="py-5 border-b border-line">
        <h2 className="font-bold text-[17px]">{t.admin.timeout}</h2>
        <p className="mt-1 text-[14px] text-ink-2 max-w-[60ch]">{t.admin.timeoutLead}</p>
        <div className="mt-3 flex items-center gap-3 max-w-xs">
          <Input type="number" min={60} max={3600} step={30} value={v.timeout} onChange={(e) => setV({ ...v, timeout: Number(e.target.value) })} aria-label={t.admin.timeout} />
          <span className="text-ink-2 shrink-0">{t.admin.seconds}</span>
        </div>
      </div>
      <div className="py-5"><Button type="submit" loading={pending} disabled={bad}>{t.common.save}</Button></div>
    </form>
  );
}

export function SheetTest({ configured }: { configured: boolean }) {
  const { t } = useI18n();
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 flex flex-col gap-3 items-start">
      {!configured && <Notice tone="warn">{t.admin.integrationMissing}</Notice>}
      {res && <Notice tone={res.ok ? "ok" : "danger"}>{res.text}</Notice>}
      <Button variant="outline" disabled={!configured} loading={pending} onClick={() => start(async () => {
        const r = await testSheetAction();
        setRes(r.ok ? { ok: true, text: fmt(t.admin.integrationOk, { ms: r.ms }) } : { ok: false, text: fmt(t.admin.integrationFail, { error: r.error }) });
      })}>{t.admin.testConnection}</Button>
    </div>
  );
}
