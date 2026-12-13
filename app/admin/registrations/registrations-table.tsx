"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Search, Trash2, X } from "lucide-react";
import { Badge, Button, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { MAX_MEMBERS, MEMBER_FIELDS } from "@/lib/sheets-shared";
import { deleteRegistrationAction, updateRegistrationAction } from "../actions";

type Rec = Record<string, string>;
const STATUSES = ["Submitted", "Accepted", "Rejected"] as const;

export function RegistrationsTable({ records }: { records: Rec[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [creator, setCreator] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<Rec | null>(null);

  const creators = useMemo(() => [...new Set(records.map((r) => r["Created By Name"]).filter(Boolean))], [records]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return records
      .filter((r) => {
        const day = (r["Submitted At"] ?? "").slice(0, 10);
        return (!status || r["Registration Status"] === status) && (!creator || r["Created By Name"] === creator) && (!from || day >= from) && (!to || day <= to) &&
          (!s || Object.values(r).join(" ").toLowerCase().includes(s));
      })
      .reverse();
  }, [records, q, status, creator, from, to]);

  const tone = { Submitted: "warn", Accepted: "ok", Rejected: "danger" } as const;

  return (
    <>
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div className="relative flex-1 min-w-52 max-w-sm">
          <Search className="absolute top-1/2 -translate-y-1/2 start-3 size-4 text-ink-3" />
          <Input className="ps-9" placeholder={t.common.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.common.search} />
        </div>
        <Select className="w-auto min-w-36" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t.admin.regStatus}>
          <option value="">{t.admin.regStatus}: {t.common.all}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t.admin.regStatuses[s]}</option>)}
        </Select>
        <Select className="w-auto min-w-40" value={creator} onChange={(e) => setCreator(e.target.value)} aria-label={t.admin.createdBy}>
          <option value="">{t.admin.createdBy}: {t.common.all}</option>
          {creators.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-[13px] text-ink-3">{t.common.from}<Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-[13px] text-ink-3">{t.common.to}<Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>

      {list.length === 0 ? (
        <p className="py-10 text-ink-2">{records.length ? t.admin.noRegs : t.admin.noRegsYet}</p>
      ) : (
        <div className="overflow-x-auto border-y border-line">
          <table className="w-full text-[14px] min-w-[960px]">
            <thead><tr className="text-ink-3">{[t.admin.regId, t.admin.project, t.admin.leader, t.admin.team, t.admin.sdg, t.admin.createdBy, t.admin.submitted, t.admin.regStatus].map((h) => <th key={h} className="text-start font-semibold py-3 px-3 whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r["Registration ID"]} onClick={() => setOpen(r)} className="border-t border-line hover:bg-surface/60 cursor-pointer">
                  <td className="py-3 px-3 num font-semibold" dir="ltr">{r["Registration ID"]}</td>
                  <td className="px-3 font-semibold max-w-52 truncate">{r["Project Name"]}</td>
                  <td className="px-3">{r["Leader First Name"]} {r["Leader Last Name"]}</td>
                  <td className="px-3 num">{r["Team Size"]}</td>
                  <td className="px-3 max-w-44 truncate text-ink-2">{r["Selected SDG"]}</td>
                  <td className="px-3 whitespace-nowrap">{r["Created By Name"]} <span className="text-ink-3 text-[12.5px]">{r["Created By Role"]}</span></td>
                  <td className="px-3 num whitespace-nowrap text-ink-2" dir="ltr">{r["Submitted At"]}</td>
                  <td className="px-3"><Badge tone={tone[(r["Registration Status"] as keyof typeof tone)] ?? "neutral"}>{t.admin.regStatuses[r["Registration Status"] as keyof typeof t.admin.regStatuses] ?? r["Registration Status"]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <Detail rec={open} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); router.refresh(); }} />}
    </>
  );
}

function Detail({ rec, onClose, onChanged }: { rec: Rec; onClose: () => void; onChanged: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState<Rec>({ ...rec });
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const size = Number(rec["Team Size"]) || 0;
  const id = rec["Registration ID"];

  const save = () => {
    const changed = Object.fromEntries(Object.entries(v).filter(([k, val]) => k !== "_row" && val !== rec[k]));
    if (!Object.keys(changed).length) return onClose();
    setErr(undefined);
    start(async () => {
      const r = await updateRegistrationAction(id, changed);
      if (!r.ok) return setErr(t.admin.integrationFail.replace("{error}", r.error));
      toast(t.admin.regSaved);
      onChanged();
    });
  };
  const del = () => {
    if (!confirm(fmt(t.admin.confirmDelete, { id }))) return;
    start(async () => {
      const r = await deleteRegistrationAction(id);
      if (!r.ok) return setErr(t.admin.integrationFail.replace("{error}", r.error));
      toast(t.admin.regDeleted);
      onChanged();
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onClick={onClose}>
      <aside role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-xl h-full overflow-y-auto bg-solid border-s border-line p-6">
        <div className="flex items-start justify-between gap-3">
          <div><p className="num text-[13px] text-ink-3" dir="ltr">{id}</p><h2 className="text-[22px] font-bold">{rec["Project Name"]}</h2></div>
          <button onClick={onClose} aria-label={t.common.close} className="size-8 grid place-items-center rounded-lg hover:bg-surface"><X className="size-4" /></button>
        </div>
        <p className="mt-2 text-[13.5px] text-ink-2">{t.admin.createdBy}: {rec["Created By Name"]} ({rec["Created By Role"]}) · <span className="num" dir="ltr">{rec["Submitted At"]}</span></p>
        {rec["Last Edited At"] && <p className="text-[13px] text-ink-3">{rec["Last Edited By"]} · <span className="num" dir="ltr">{rec["Last Edited At"]}</span></p>}
        {err && <div className="mt-4"><Notice tone="danger">{err}</Notice></div>}

        <div className="mt-6 flex flex-col gap-4">
          <Field label={t.admin.regStatus} htmlFor="st">
            <Select id="st" value={v["Registration Status"]} onChange={set("Registration Status")}>{STATUSES.map((s) => <option key={s} value={s}>{t.admin.regStatuses[s]}</option>)}</Select>
          </Field>
          <Field label={t.form.projectName} htmlFor="pn"><Input id="pn" value={v["Project Name"]} onChange={set("Project Name")} /></Field>
          <Field label={t.form.description} htmlFor="pd"><Textarea id="pd" value={v["Project Description"]} onChange={set("Project Description")} maxLength={1500} /></Field>
          <Field label={t.form.s5} htmlFor="sd"><Input id="sd" value={v["Selected SDG"]} onChange={set("Selected SDG")} /></Field>
          <Field label={t.form.s3} htmlFor="ex"><Input id="ex" value={v["Previous Experience"]} onChange={set("Previous Experience")} /></Field>

          {Array.from({ length: Math.min(size, MAX_MEMBERS) }, (_, i) => {
            const p = i === 0 ? "Leader" : `Member ${i + 1}`;
            return (
              <fieldset key={p} className="rounded-xl border border-line p-4">
                <legend className="px-2 font-semibold text-[14px]">{i === 0 ? t.admin.leader : fmt(t.form.member, { n: i + 1 })}</legend>
                <div className="grid sm:grid-cols-2 gap-3">
                  {MEMBER_FIELDS.map((f) => {
                    const k = `${p} ${f}`;
                    if (!v[k] && f !== "First Name" && f !== "Last Name" && f !== "Email" && f !== "Phone") return null;
                    return (
                      <Field key={k} label={f} htmlFor={k}><Input id={k} dir={f === "Email" || f === "Phone" || f === "Academic ID" ? "ltr" : undefined} value={v[k] ?? ""} onChange={set(k)} /></Field>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>

        <div className="sticky bottom-0 -mx-6 mt-6 px-6 py-4 bg-solid border-t border-line flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={del} loading={pending} className="text-danger hover:bg-danger-soft"><Trash2 className="size-4" />{t.common.delete}</Button>
          <Button onClick={save} loading={pending}>{t.common.save}</Button>
        </div>
      </aside>
    </div>
  );
}
