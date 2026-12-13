"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Field, Input, Notice, Switch } from "@/components/ui";
import { Dialog } from "@/components/dialog";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { deleteContactAction, saveContactAction } from "../actions";

type Row = { id: string; name: string; whatsapp: string; title: string; active: boolean; projects: number };

export function ContactsTable({ rows }: { rows: Row[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [edit, setEdit] = useState<Partial<Row> | null>(null);
  const [, start] = useTransition();
  return (
    <>
      <div className="my-4"><Button onClick={() => setEdit({ active: true })}><Plus className="size-4" />{t.adm.startups.add}</Button></div>
      {rows.length === 0 ? (
        <p className="py-10 text-ink-2">{t.adm.startups.empty}</p>
      ) : (
        <div className="overflow-x-auto border-y border-line">
          <table className="w-full text-[14px] min-w-[640px]">
            <thead>
              <tr className="text-ink-3">
                {[t.adm.startups.name, t.adm.startups.whatsapp, t.adm.startups.projects, t.admin.status, ""].map((h, i) => <th key={i} className="text-start font-semibold py-3 px-3">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line hover:bg-surface/60">
                  <td className="py-3 px-3"><div className="font-semibold">{r.name}</div>{r.title && <div className="text-[12.5px] text-ink-3">{r.title}</div>}</td>
                  <td className="px-3 num" dir="ltr">{r.whatsapp}</td>
                  <td className="px-3 num">{r.projects}</td>
                  <td className="px-3"><Badge tone={r.active ? "ok" : "neutral"}>{r.active ? t.adm.startups.active : t.adm.startups.inactive}</Badge></td>
                  <td className="px-3">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" aria-label={t.common.edit} onClick={() => setEdit(r)}><Pencil className="size-4" /></Button>
                      <Button size="sm" variant="ghost" aria-label={t.common.delete} onClick={() => {
                        if (!confirm(t.adm.startups.deleteConfirm)) return;
                        start(async () => {
                          const res = await deleteContactAction(r.id);
                          if (!res.ok) return toast(res.error === "in_use" ? t.adm.startups.inUse : t.auth.errors.generic, "danger");
                          router.refresh();
                        });
                      }}><Trash2 className="size-4" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <ContactDialog init={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); router.refresh(); }} />}
    </>
  );
}

function ContactDialog({ init, onClose, onSaved }: { init: Partial<Row>; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState({ name: init.name ?? "", whatsapp: init.whatsapp ?? "", title: init.title ?? "", active: init.active ?? true });
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <Dialog onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault();
        setErr(undefined);
        start(async () => {
          const r = await saveContactAction({ id: init.id, ...v });
          if (!r.ok) return setErr(r.error === "invalid_phone" ? t.profile.invalidPhone : t.auth.errors.generic);
          toast(t.adm.projects.saved);
          onSaved();
        });
      }}>
        <h2 className="text-[20px] font-bold pe-8">{init.id ? t.adm.startups.edit : t.adm.startups.add}</h2>
        {err && <Notice tone="danger">{err}</Notice>}
        <Field label={t.adm.startups.name} required><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required minLength={2} maxLength={120} /></Field>
        <Field label={t.adm.startups.whatsapp} hint={t.adm.startups.whatsappHint} required><Input dir="ltr" inputMode="tel" value={v.whatsapp} onChange={(e) => setV({ ...v, whatsapp: e.target.value })} required /></Field>
        <Field label={t.adm.startups.titleField}><Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={120} /></Field>
        <Switch checked={v.active} onChange={(a) => setV({ ...v, active: a })} label={t.adm.startups.active} />
        <Button type="submit" loading={pending}>{t.common.save}</Button>
      </form>
    </Dialog>
  );
}
