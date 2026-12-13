"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, Notice, Textarea } from "@/components/ui";
import { Dialog } from "@/components/dialog";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { fmtDateTime } from "@/lib/format";
import { deleteScheduleAction, saveScheduleAction } from "../actions";

type Row = { id: string; title: string; details: string; starts: string; ends: string; location: string };

// datetime-local wants local wall-clock "YYYY-MM-DDTHH:mm".
function toLocalInput(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function ScheduleTable({ rows }: { rows: Row[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [edit, setEdit] = useState<Partial<Row> | null>(null);
  const [, start] = useTransition();
  return (
    <>
      <div className="my-4"><Button onClick={() => setEdit({})}><Plus className="size-4" />{t.adm.schedule.add}</Button></div>
      {rows.length === 0 ? (
        <p className="py-10 text-ink-2">{t.adm.schedule.empty}</p>
      ) : (
        <ul className="border-y border-line divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className="py-4 px-1 flex items-start gap-4">
              <div className="flex-1 min-w-0">
                <p className="font-semibold">{r.title}</p>
                <p className="text-[13px] text-ink-3 mt-0.5">{fmtDateTime(r.starts, locale)}{r.ends && ` → ${fmtDateTime(r.ends, locale)}`}{r.location && ` · ${r.location}`}</p>
                {r.details && <p className="text-[14px] text-ink-2 mt-1.5 whitespace-pre-line">{r.details}</p>}
              </div>
              <Button size="sm" variant="ghost" aria-label={t.common.edit} onClick={() => setEdit(r)}><Pencil className="size-4" /></Button>
              <Button size="sm" variant="ghost" aria-label={t.common.delete} onClick={() => {
                if (!confirm(t.adm.schedule.deleteConfirm)) return;
                start(async () => { await deleteScheduleAction(r.id); router.refresh(); });
              }}><Trash2 className="size-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      {edit && <ItemDialog init={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); router.refresh(); }} />}
    </>
  );
}

function ItemDialog({ init, onClose, onSaved }: { init: Partial<Row>; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState({ title: init.title ?? "", details: init.details ?? "", starts: toLocalInput(init.starts ?? ""), ends: toLocalInput(init.ends ?? ""), location: init.location ?? "" });
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <Dialog onClose={onClose} wide>
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault();
        setErr(undefined);
        start(async () => {
          const r = await saveScheduleAction({ id: init.id, ...v });
          if (!r.ok) return setErr(t.auth.errors.generic);
          toast(t.adm.projects.saved);
          onSaved();
        });
      }}>
        <h2 className="text-[20px] font-bold pe-8">{init.id ? t.adm.schedule.edit : t.adm.schedule.add}</h2>
        {err && <Notice tone="danger">{err}</Notice>}
        <Field label={t.adm.schedule.titleField} required><Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required maxLength={200} /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t.adm.schedule.starts} required><Input type="datetime-local" value={v.starts} onChange={(e) => setV({ ...v, starts: e.target.value })} required /></Field>
          <Field label={t.adm.schedule.ends}><Input type="datetime-local" value={v.ends} onChange={(e) => setV({ ...v, ends: e.target.value })} /></Field>
        </div>
        <Field label={t.adm.schedule.location}><Input value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} maxLength={200} /></Field>
        <Field label={t.adm.schedule.details}><Textarea rows={4} value={v.details} onChange={(e) => setV({ ...v, details: e.target.value })} maxLength={2000} /></Field>
        <Button type="submit" loading={pending}>{t.common.save}</Button>
      </form>
    </Dialog>
  );
}
