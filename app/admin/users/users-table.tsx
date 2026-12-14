"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { KeyRound, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, Notice, PasswordInput, Select } from "@/components/ui";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { fmtDateTime, fmtDuration, fmtNumber } from "@/lib/format";
import { createUserAction, deleteUserAction, setBroadcastAction, setPasswordAction, updateUserAction } from "../actions";

type Role = "admin" | "head" | "vice_head";
type Status = "pending" | "active" | "disabled";
type Row = {
  id: string; name: string; first: string; last: string; username: string; email: string; role: Role; status: Status;
  whatsapp: string | null; canRegister: boolean; broadcast: boolean; created: string; lastLogin: string | null; registrations: number; seconds: number; sessions: number;
};

export function UsersTable({ rows }: { rows: Row[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState<{ type: "new" } | { type: "edit"; row: Row } | { type: "password"; row: Row } | { type: "delete"; row: Row } | null>(null);
  const [, start] = useTransition();

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (!status || r.status === status) && (!s || `${r.name} ${r.username} ${r.email}`.toLowerCase().includes(s)));
  }, [rows, q, status]);

  const quick = (r: Row, patch: Partial<{ status: Status; canRegister: boolean }>) =>
    start(async () => {
      const res = await updateUserAction({ id: r.id, first: r.first, last: r.last, role: r.role, status: patch.status ?? r.status, canRegister: patch.canRegister ?? r.canRegister });
      if (!res.ok) return toast((t.auth.errors as Record<string, string>)[res.error] ?? t.auth.errors.generic, "danger");
      router.refresh();
    });

  const tone = { active: "ok", pending: "warn", disabled: "danger" } as const;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-52 max-w-sm">
          <Search className="absolute top-1/2 -translate-y-1/2 start-3 size-4 text-ink-3" />
          <Input className="ps-9" placeholder={t.common.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.common.search} />
        </div>
        <Select className="w-auto min-w-40" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t.admin.status}>
          <option value="">{t.common.all}</option>
          {(["active", "pending", "disabled"] as const).map((s) => <option key={s} value={s}>{t.status[s]}</option>)}
        </Select>
        <Button className="ms-auto" onClick={() => setDialog({ type: "new" })}><Plus className="size-4" />{t.admin.newUser}</Button>
      </div>

      {list.length === 0 ? (
        <p className="py-10 text-ink-2">{rows.length <= 1 ? t.admin.noUsers : t.admin.noRegs}</p>
      ) : (
        <div className="overflow-x-auto border-y border-line">
          <table className="w-full text-[14px] min-w-[980px]">
            <thead>
              <tr className="text-ink-3 text-start">
                {[t.admin.name, t.admin.role, t.admin.status, t.admin.access, t.admin.registrations, t.admin.hours, t.admin.sessions, t.admin.lastLogin, ""].map((h, i) => (
                  <th key={i} className="text-start font-semibold py-3 px-3 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-t border-line hover:bg-surface/60">
                  <td className="py-3 px-3">
                    <Link href={`/admin/monitoring/${r.id}`} className="font-semibold hover:text-brand">{r.name}</Link>
                    <div className="text-[12.5px] text-ink-3" dir="ltr">@{r.username} · {r.email}</div>
                    {r.whatsapp && <div className="text-[12.5px] text-ink-3" dir="ltr">WhatsApp {r.whatsapp}</div>}
                  </td>
                  <td className="px-3">{t.roles[r.role]}</td>
                  <td className="px-3"><Badge tone={tone[r.status]}>{t.status[r.status]}</Badge></td>
                  <td className="px-3">
                    <button onClick={() => quick(r, { canRegister: !r.canRegister })} className={`h-7 px-2.5 rounded-full text-[12.5px] font-semibold border transition-colors ${r.canRegister ? "border-ok/40 bg-ok-soft text-ok" : "border-line text-ink-3 hover:text-ink"}`} title={r.canRegister ? t.admin.revoke : t.admin.grant}>
                      {r.canRegister ? t.profile.granted : t.profile.notGranted}
                    </button>
                  </td>
                  <td className="px-3 num">{fmtNumber(r.registrations, locale)}</td>
                  <td className="px-3 num whitespace-nowrap">{fmtDuration(r.seconds, locale)}</td>
                  <td className="px-3 num">{fmtNumber(r.sessions, locale)}</td>
                  <td className="px-3 num whitespace-nowrap text-ink-2">{r.lastLogin ? fmtDateTime(r.lastLogin, locale) : t.common.never}</td>
                  <td className="px-3">
                    <div className="flex items-center gap-1 justify-end">
                      {r.status === "pending" && <Button size="sm" onClick={() => quick(r, { status: "active" })}>{t.admin.approve}</Button>}
                      {r.status === "active" && r.role !== "admin" && <Button size="sm" variant="ghost" onClick={() => quick(r, { status: "disabled" })}>{t.admin.deactivate}</Button>}
                      {r.status === "disabled" && <Button size="sm" variant="ghost" onClick={() => quick(r, { status: "active" })}>{t.admin.activate}</Button>}
                      <button onClick={() => setDialog({ type: "edit", row: r })} aria-label={t.common.edit} className="size-8 grid place-items-center rounded-lg text-ink-3 hover:text-ink hover:bg-surface-2"><Pencil className="size-4" /></button>
                      {r.role !== "admin" && <button onClick={() => setDialog({ type: "delete", row: r })} aria-label={t.adm.users.delete} className="size-8 grid place-items-center rounded-lg text-ink-3 hover:text-danger hover:bg-surface-2"><Trash2 className="size-4" /></button>}
                      <button onClick={() => setDialog({ type: "password", row: r })} aria-label={t.admin.setPassword} className="size-8 grid place-items-center rounded-lg text-ink-3 hover:text-ink hover:bg-surface-2"><KeyRound className="size-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && <Dialog onClose={() => setDialog(null)}>
        {dialog.type === "new" && <NewUser onDone={() => { setDialog(null); router.refresh(); }} />}
        {dialog.type === "edit" && <EditUser row={dialog.row} onDone={() => { setDialog(null); router.refresh(); }} />}
        {dialog.type === "delete" && <DeleteUser row={dialog.row} onDone={() => { setDialog(null); router.refresh(); }} />}
        {dialog.type === "password" && <SetPassword row={dialog.row} onDone={() => setDialog(null)} />}
      </Dialog>}
    </>
  );
}

function Dialog({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-solid border border-line p-6 shadow-xl">
        <button onClick={onClose} aria-label={t.common.close} className="absolute top-3 end-3 size-8 grid place-items-center rounded-lg hover:bg-surface"><X className="size-4" /></button>
        {children}
      </div>
    </div>
  );
}

const E = (t: ReturnType<typeof useI18n>["t"], c: string) => (t.auth.errors as Record<string, string>)[c] ?? (c === "cannot_demote_self" ? t.auth.errors.generic : t.auth.errors.generic);

function NewUser({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState({ first: "", last: "", email: "", username: "", password: "", role: "head" as "head" | "vice_head", canRegister: true });
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); setErr(undefined); start(async () => { const r = await createUserAction(v); if (!r.ok) return setErr(E(t, r.error)); toast(t.admin.userCreated); onDone(); }); }}>
      <h2 className="text-[20px] font-bold pe-8">{t.admin.newUser}</h2>
      {err && <Notice tone="danger">{err}</Notice>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t.auth.firstName} htmlFor="n1" required><Input id="n1" value={v.first} onChange={set("first")} required /></Field>
        <Field label={t.auth.lastName} htmlFor="n2" required><Input id="n2" value={v.last} onChange={set("last")} required /></Field>
      </div>
      <Field label={t.auth.email} htmlFor="n3" required><Input id="n3" type="email" dir="ltr" value={v.email} onChange={set("email")} required /></Field>
      <Field label={t.auth.username} htmlFor="n4" hint={t.auth.usernameHint} required><Input id="n4" dir="ltr" value={v.username} onChange={set("username")} required /></Field>
      <Field label={t.auth.password} htmlFor="n5" hint={t.auth.passwordHint} required><PasswordInput id="n5" autoComplete="new-password" value={v.password} onChange={set("password")} required showLabel={t.auth.show} hideLabel={t.auth.hide} /></Field>
      <Field label={t.admin.role} htmlFor="n6">
        <Select id="n6" value={v.role} onChange={set("role")}><option value="head">{t.roles.head}</option><option value="vice_head">{t.roles.vice_head}</option></Select>
      </Field>
      <Checkbox checked={v.canRegister} onChange={(c) => setV({ ...v, canRegister: c })} label={t.admin.grant} />
      <Button type="submit" loading={pending}>{t.admin.createUser}</Button>
    </form>
  );
}

function EditUser({ row, onDone }: { row: Row; onDone: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState({ first: row.first, last: row.last, role: row.role, status: row.status, canRegister: row.canRegister });
  const [bc, setBc] = useState(row.broadcast);
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); setErr(undefined); start(async () => { const r = await updateUserAction({ id: row.id, ...v }); if (!r.ok) return setErr(E(t, r.error)); if (v.role !== "admin" && bc !== row.broadcast) { const b = await setBroadcastAction(row.id, bc); if (!b.ok) return setErr(E(t, b.error)); } toast(t.common.saved); onDone(); }); }}>
      <h2 className="text-[20px] font-bold pe-8">{t.admin.editUser}</h2>
      {err && <Notice tone="danger">{err}</Notice>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t.auth.firstName} htmlFor="e1"><Input id="e1" value={v.first} onChange={(e) => setV({ ...v, first: e.target.value })} /></Field>
        <Field label={t.auth.lastName} htmlFor="e2"><Input id="e2" value={v.last} onChange={(e) => setV({ ...v, last: e.target.value })} /></Field>
      </div>
      <Field label={t.admin.role} htmlFor="e3">
        <Select id="e3" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as Role })}>
          {(["head", "vice_head", "admin"] as const).map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}
        </Select>
      </Field>
      <Field label={t.admin.status} htmlFor="e4">
        <Select id="e4" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as Status })}>
          {(["active", "pending", "disabled"] as const).map((s) => <option key={s} value={s}>{t.status[s]}</option>)}
        </Select>
      </Field>
      <Checkbox checked={v.canRegister} onChange={(c) => setV({ ...v, canRegister: c })} label={t.admin.access} />
      {v.role !== "admin" && <div><Checkbox checked={bc} onChange={setBc} label={t.adm.users.broadcast} /><p className="text-[12.5px] text-ink-3 mt-1 ms-7">{t.adm.users.broadcastHint}</p></div>}
      <Button type="submit" loading={pending}>{t.common.save}</Button>
    </form>
  );
}

function SetPassword({ row, onDone }: { row: Row; onDone: () => void }) {
  const { t } = useI18n();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); setErr(undefined); start(async () => { const r = await setPasswordAction(row.id, pw); if (!r.ok) return setErr(E(t, r.error)); toast(t.admin.passwordSet); onDone(); }); }}>
      <h2 className="text-[20px] font-bold pe-8">{t.admin.setPassword}</h2>
      <p className="text-[14px] text-ink-2 leading-6">{row.name} — {t.admin.setPasswordLead}</p>
      {err && <Notice tone="danger">{err}</Notice>}
      <Field label={t.auth.newPassword} htmlFor="p1" hint={t.auth.passwordHint} required><PasswordInput id="p1" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required showLabel={t.auth.show} hideLabel={t.auth.hide} /></Field>
      <Button type="submit" loading={pending}>{t.common.save}</Button>
    </form>
  );
}

function DeleteUser({ row, onDone }: { row: Row; onDone: () => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"keep" | "all">("keep");
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const u = t.adm.users;
  const opt = (m: "keep" | "all", label: string, hint?: string) => (
    <label className={`flex gap-3 rounded-xl border p-3 cursor-pointer ${mode === m ? "border-brand bg-surface" : "border-line"}`}>
      <input type="radio" name="dm" checked={mode === m} onChange={() => setMode(m)} className="mt-1" />
      <span><span className="font-semibold block">{label}</span>{hint && <span className="text-[13px] text-ink-3">{hint}</span>}</span>
    </label>
  );
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); setErr(undefined); start(async () => {
      const r = await deleteUserAction(row.id, mode === "all");
      if (!r.ok) return setErr(r.error === "sheet_failed" ? u.sheetFailed : t.auth.errors.generic);
      toast(u.deleted); onDone();
    }); }}>
      <h2 className="text-[20px] font-bold pe-8">{u.deleteTitle}</h2>
      <p className="text-[14px] text-ink-2 leading-6">{row.name} — {u.deleteBody}</p>
      {err && <Notice tone="danger">{err}</Notice>}
      {opt("keep", u.deleteKeep, u.deleteKeepHint)}
      {opt("all", u.deleteAll, fmt(u.deleteAllHint, { n: String(row.registrations) }))}
      <Button type="submit" variant="danger" loading={pending}>{u.deleteBtn}</Button>
    </form>
  );
}
