"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Megaphone, Pencil, Send, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { Dialog } from "@/components/dialog";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { fmtDateTime } from "@/lib/format";

export type Item = {
  id: string; kind: string; title: string; body: string; audience: string; important: boolean; createdAt: string;
  recipients: number; read: number; wa: Record<string, number>; failedIds: string[]; by?: string;
};
type P = { id: string; name: string };
type Res = { ok: true; recipients?: number } | { ok: false; error: string };
type Aud = "all" | "mine" | "selected" | "single";
/** The same panel serves the admin (all projects) and internal users (their own projects). The server actions are passed in. */
export type PanelActions = {
  publish: (v: { kind: string; title: string; body: string; audience: Aud; important: boolean; projects: string[] }) => Promise<Res>;
  update: (v: { id: string; title: string; body: string; important: boolean }) => Promise<Res>;
  remove: (id: string) => Promise<Res>;
  retry?: (ids: string[]) => Promise<unknown>;
  processNow?: () => Promise<{ ok: boolean; processed?: number }>;
};
type Mode = { mode: "admin" | "internal"; canBroadcast: boolean };
const KINDS = ["announcement", "update", "message", "requirement"] as const;

export function MessagesPanel({ items, projects, actions, mode = "admin", canBroadcast = true }: { items: Item[]; projects: P[]; actions: PanelActions } & Partial<Mode>) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [edit, setEdit] = useState<Item | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="grid lg:grid-cols-[minmax(0,420px)_1fr] gap-8 mt-4">
      <Composer projects={projects} actions={actions} mode={mode} canBroadcast={canBroadcast} onDone={() => router.refresh()} />
      <section>
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-[18px] font-bold">{t.adm.messages.history}</h2>
          {actions.processNow && (
            <Button size="sm" variant="outline" loading={pending} onClick={() => start(async () => {
              const r = await actions.processNow!();
              if (r.ok) toast(fmt(t.adm.messages.sentNow, { n: String(r.processed ?? 0) }));
              router.refresh();
            })}><Send className="size-4" />{t.adm.messages.sendNow}</Button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="py-8 text-ink-2">{t.adm.messages.empty}</p>
        ) : (
          <ul className="border-y border-line divide-y divide-line">
            {items.map((a) => (
              <li key={a.id} className="py-4 px-1">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={a.important ? "warn" : "neutral"}>{t.proj.kind[a.kind as keyof typeof t.proj.kind] ?? a.kind}</Badge>
                      <span className="font-semibold">{a.title}</span>
                    </div>
                    <p className="text-[14px] text-ink-2 mt-1.5 whitespace-pre-line line-clamp-3">{a.body}</p>
                    <p className="text-[12.5px] text-ink-3 mt-2">
                      {a.by && `${fmt(t.adm.messages.by, { name: a.by })} · `}{fmtDateTime(a.createdAt, locale)} · {fmt(t.adm.messages.recipients, { n: String(a.recipients) })} · {fmt(t.adm.messages.read, { n: String(a.read) })}
                    </p>
                    {Object.keys(a.wa).length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span className="text-[12.5px] text-ink-3">{t.adm.messages.wa}:</span>
                        {Object.entries(a.wa).map(([k, n]) => (
                          <Badge key={k} tone={k === "failed" ? "danger" : k === "sent" ? "ok" : "neutral"}>
                            {t.adm.messages.waStates[k as keyof typeof t.adm.messages.waStates] ?? k} · {n}
                          </Badge>
                        ))}
                        {a.failedIds.length > 0 && actions.retry && (
                          <Button size="sm" variant="outline" onClick={() => start(async () => {
                            await actions.retry!(a.failedIds);
                            toast(t.adm.messages.retried);
                            router.refresh();
                          })}>{t.adm.messages.retryFailed}</Button>
                        )}
                      </div>
                    )}
                  </div>
                  <Button size="sm" variant="ghost" aria-label={t.common.edit} onClick={() => setEdit(a)}><Pencil className="size-4" /></Button>
                  <Button size="sm" variant="ghost" aria-label={t.common.delete} onClick={() => {
                    if (!confirm(t.adm.messages.deleteConfirm)) return;
                    start(async () => { await actions.remove(a.id); router.refresh(); });
                  }}><Trash2 className="size-4" /></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {edit && <EditDialog actions={actions} item={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); router.refresh(); }} />}
    </div>
  );
}

function Composer({ projects, actions, mode, canBroadcast, onDone }: { projects: P[]; actions: PanelActions; onDone: () => void } & Mode) {
  const { t } = useI18n();
  const [v, setV] = useState({ kind: "announcement", title: "", body: "", audience: (mode === "admin" ? "all" : "mine") as Aud, important: false });
  const [sel, setSel] = useState<string[]>([]);
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const noTarget = (v.audience === "selected" || v.audience === "single") && sel.length === 0;
  return (
    <form
      className="rounded-2xl border border-line bg-surface p-5 flex flex-col gap-4 self-start"
      onSubmit={(e) => {
        e.preventDefault();
        setErr(undefined);
        start(async () => {
          const r = await actions.publish({ ...v, projects: sel });
          if (!r.ok) return setErr(t.auth.errors.generic);
          toast(fmt(t.adm.messages.published, { n: String(r.recipients ?? 0) }));
          setV({ ...v, title: "", body: "", important: false });
          setSel([]);
          onDone();
        });
      }}
    >
      <h2 className="text-[18px] font-bold flex items-center gap-2"><Megaphone className="size-5 text-brand" />{t.adm.messages.compose}</h2>
      {err && <Notice tone="danger">{err}</Notice>}
      <Field label={t.adm.messages.kind}>
        <Select value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>
          {KINDS.map((k) => <option key={k} value={k}>{t.proj.kind[k]}</option>)}
        </Select>
      </Field>
      <Field label={t.adm.messages.titleField} required><Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required maxLength={200} /></Field>
      <Field label={t.adm.messages.body} required><Textarea rows={5} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} required maxLength={5000} /></Field>
      <Field label={t.adm.messages.audience}>
        <Select value={v.audience} onChange={(e) => { setV({ ...v, audience: e.target.value as Aud }); setSel([]); }}>
          {mode === "admin" ? (
            <>
              <option value="all">{t.adm.messages.all}</option>
              <option value="selected">{t.adm.messages.selected}</option>
              <option value="single">{t.adm.messages.single}</option>
            </>
          ) : (
            <>
              <option value="mine">{t.pub.mine}</option>
              <option value="selected">{t.pub.selected}</option>
              <option value="single">{t.pub.single}</option>
              {canBroadcast && <option value="all">{t.pub.all}</option>}
            </>
          )}
        </Select>
      </Field>
      {v.audience === "single" && (
        <Select value={sel[0] ?? ""} onChange={(e) => setSel(e.target.value ? [e.target.value] : [])} aria-label={t.adm.messages.pick}>
          <option value="">{t.adm.messages.pick}</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      )}
      {v.audience === "selected" && (
        <div className="max-h-48 overflow-y-auto rounded-xl border border-line p-3 flex flex-col gap-2">
          {projects.map((p) => (
            <Checkbox key={p.id} checked={sel.includes(p.id)} onChange={(c) => setSel(c ? [...sel, p.id] : sel.filter((x) => x !== p.id))} label={p.name} />
          ))}
        </div>
      )}
      <Checkbox checked={v.important} onChange={(c) => setV({ ...v, important: c })} label={t.adm.messages.important} />
      <Button type="submit" loading={pending} disabled={noTarget}>{t.adm.messages.publish}</Button>
    </form>
  );
}

function EditDialog({ item, actions, onClose, onSaved }: { item: Item; actions: PanelActions; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState({ title: item.title, body: item.body, important: item.important });
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <Dialog onClose={onClose} wide>
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await actions.update({ id: item.id, ...v });
          if (!r.ok) return setErr(t.auth.errors.generic);
          toast(t.adm.projects.saved);
          onSaved();
        });
      }}>
        <h2 className="text-[20px] font-bold pe-8">{t.adm.messages.editTitle}</h2>
        {err && <Notice tone="danger">{err}</Notice>}
        <Field label={t.adm.messages.titleField} required><Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required maxLength={200} /></Field>
        <Field label={t.adm.messages.body} required><Textarea rows={6} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} required maxLength={5000} /></Field>
        <Checkbox checked={v.important} onChange={(c) => setV({ ...v, important: c })} label={t.adm.messages.important} />
        <Button type="submit" loading={pending}>{t.common.save}</Button>
      </form>
    </Dialog>
  );
}
