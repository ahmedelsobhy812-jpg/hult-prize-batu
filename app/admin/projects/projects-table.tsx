"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { KeyRound, RotateCcw, Search, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Input, Notice, Select } from "@/components/ui";
import { Dialog } from "@/components/dialog";
import { SecretField } from "@/components/secret-field";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { fmtDateTime } from "@/lib/format";
import { assignContactAction, deleteProjectAction, recoverAccountsAction, resetProjectPasswordAction, revealCredentialsAction, setProjectStatusAction } from "../actions";

export type ProjectRow = {
  id: string; registrationId: string; project: string; leader: string; phone: string | null; username: string;
  status: "pending" | "active" | "disabled"; createdAt: string; telegram: boolean; by: string; contact: string;
};
type Contact = { id: string; name: string; active: boolean };

export function ProjectsTable({ rows, contacts, missing }: { rows: ProjectRow[]; contacts: Contact[]; missing: number }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [dialog, setDialog] = useState<{ type: "view" | "reset" | "delete"; row: ProjectRow } | null>(null);
  const [, start] = useTransition();
  const [recovering, setRecovering] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => !s || `${r.project} ${r.username} ${r.registrationId} ${r.leader} ${r.by}`.toLowerCase().includes(s));
  }, [rows, q]);

  const err = (c: string) => (c === "vault_not_configured" ? t.adm.projects.vaultMissing : t.auth.errors.generic);

  return (
    <>
      {missing > 0 && (
        <Notice
          tone="warn"
          title={fmt(t.adm.projects.missingTitle, { n: String(missing) })}
          action={
            <Button size="sm" loading={recovering} onClick={async () => {
              setRecovering(true);
              const r = await recoverAccountsAction();
              setRecovering(false);
              if (r.ok) toast(fmt(t.adm.projects.recovered, { n: String(r.done) }), r.failed ? "danger" : undefined);
              router.refresh();
            }}><RotateCcw className="size-4" />{t.adm.projects.recover}</Button>
          }
        >
          {t.adm.projects.missingBody}
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3 my-4">
        <div className="relative flex-1 min-w-52 max-w-sm">
          <Search className="absolute top-1/2 -translate-y-1/2 start-3 size-4 text-ink-3" />
          <Input className="ps-9" placeholder={t.common.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.common.search} />
        </div>
      </div>

      {list.length === 0 ? (
        <p className="py-10 text-ink-2">{t.adm.projects.empty}</p>
      ) : (
        <div className="overflow-x-auto border-y border-line">
          <table className="w-full text-[14px] min-w-[1000px]">
            <thead>
              <tr className="text-ink-3">
                {[t.adm.projects.project, t.auth.username, t.admin.status, t.adm.projects.submittedBy, t.adm.projects.contact, ""].map((h, i) => (
                  <th key={i} className="text-start font-semibold py-3 px-3 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-t border-line hover:bg-surface/60">
                  <td className="py-3 px-3">
                    <div className="font-semibold">{r.project}</div>
                    <div className="text-[12.5px] text-ink-3"><span dir="ltr">{r.registrationId}</span> · {r.leader} · {fmtDateTime(r.createdAt, locale)}</div>
                  </td>
                  <td className="px-3 num" dir="ltr">{r.username}</td>
                  <td className="px-3"><Badge tone={r.status === "active" ? "ok" : "danger"}>{t.status[r.status]}</Badge></td>
                  <td className="px-3 text-ink-2">{r.by}</td>
                  <td className="px-3">
                    <Select
                      className="w-auto min-w-44 h-9"
                      value={r.contact}
                      aria-label={t.adm.projects.contact}
                      onChange={(e) => start(async () => {
                        const res = await assignContactAction(r.id, e.target.value || null);
                        if (!res.ok) return toast(t.auth.errors.generic, "danger");
                        toast(t.adm.projects.assigned);
                        router.refresh();
                      })}
                    >
                      <option value="">{t.adm.projects.unassigned}</option>
                      {contacts.filter((c) => c.active || c.id === r.contact).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  </td>
                  <td className="px-3">
                    <div className="flex items-center gap-1 justify-end">
                      <Button size="sm" variant="outline" onClick={() => setDialog({ type: "view", row: r })}><KeyRound className="size-4" />{t.adm.projects.viewCreds}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDialog({ type: "reset", row: r })}>{t.adm.projects.reset}</Button>
                      <Button size="sm" variant="ghost" onClick={() => start(async () => {
                        const res = await setProjectStatusAction(r.id, r.status === "active" ? "disabled" : "active");
                        if (!res.ok) return toast(t.auth.errors.generic, "danger");
                        router.refresh();
                      })}>{r.status === "active" ? t.adm.projects.deactivate : t.adm.projects.activate}</Button>
                      <button onClick={() => setDialog({ type: "delete", row: r })} aria-label={t.adm.projects.delete} className="size-8 grid place-items-center rounded-lg text-ink-3 hover:text-danger hover:bg-surface-2"><Trash2 className="size-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && (
        <Dialog onClose={() => setDialog(null)}>
          {dialog.type === "view" ? <Reveal row={dialog.row} err={err} /> : dialog.type === "delete" ? <Remove row={dialog.row} onDone={() => { setDialog(null); router.refresh(); }} /> : <Reset row={dialog.row} err={err} onDone={() => router.refresh()} />}
        </Dialog>
      )}
    </>
  );
}

function Reveal({ row, err }: { row: ProjectRow; err: (c: string) => string }) {
  const { t } = useI18n();
  const [c, setC] = useState<{ username: string; password: string }>();
  const [e, setE] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-[20px] font-bold pe-8">{t.adm.projects.credsTitle}</h2>
      <p className="text-[14px] text-ink-2">{row.project}</p>
      {e && <Notice tone="danger">{e}</Notice>}
      {c ? (
        <>
          <SecretField label={t.creds.username} value={c.username} />
          <SecretField label={t.creds.password} value={c.password} secret />
          <p className="text-[13px] text-ink-3">{t.creds.note}</p>
        </>
      ) : (
        <>
          <Notice tone="warn">{t.adm.projects.credsWarn}</Notice>
          <Button loading={pending} onClick={() => start(async () => {
            const r = await revealCredentialsAction(row.id);
            if (!r.ok) return setE(err(r.error));
            setC({ username: r.username, password: r.password });
          })}>{t.adm.projects.confirmView}</Button>
        </>
      )}
    </div>
  );
}

function Reset({ row, err, onDone }: { row: ProjectRow; err: (c: string) => string; onDone: () => void }) {
  const { t } = useI18n();
  const [c, setC] = useState<{ username: string; password: string }>();
  const [e, setE] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-[20px] font-bold pe-8">{t.adm.projects.resetTitle}</h2>
      <p className="text-[14px] text-ink-2">{row.project}</p>
      {e && <Notice tone="danger">{e}</Notice>}
      {c ? (
        <>
          <Notice tone="ok">{t.adm.projects.resetDone}</Notice>
          <SecretField label={t.creds.username} value={c.username} />
          <SecretField label={t.creds.password} value={c.password} secret />
        </>
      ) : (
        <>
          <p className="text-[14px] text-ink-2 leading-6">{t.adm.projects.resetBody}</p>
          <Button loading={pending} onClick={() => start(async () => {
            const r = await resetProjectPasswordAction(row.id);
            if (!r.ok) return setE(err(r.error));
            setC({ username: r.username, password: r.password });
            onDone();
          })}>{t.adm.projects.reset}</Button>
        </>
      )}
    </div>
  );
}

function Remove({ row, onDone }: { row: ProjectRow; onDone: () => void }) {
  const { t } = useI18n();
  const [sheet, setSheet] = useState(false);
  const [e, setE] = useState<string>();
  const [pending, start] = useTransition();
  const p = t.adm.projects;
  return (
    <form className="flex flex-col gap-4" onSubmit={(ev) => { ev.preventDefault(); setE(undefined); start(async () => {
      const r = await deleteProjectAction(row.id, sheet);
      if (!r.ok) return setE(r.error === "sheet_failed" ? p.sheetFailed : t.auth.errors.generic);
      toast(p.deleted); onDone();
    }); }}>
      <h2 className="text-[20px] font-bold pe-8">{p.deleteTitle}</h2>
      <p className="text-[14px] text-ink-2 leading-6">{row.project} — {p.deleteBody}</p>
      {e && <Notice tone="danger">{e}</Notice>}
      <Checkbox checked={sheet} onChange={setSheet} label={p.deleteSheet} />
      <Button type="submit" variant="danger" loading={pending}>{p.deleteBtn}</Button>
    </form>
  );
}
