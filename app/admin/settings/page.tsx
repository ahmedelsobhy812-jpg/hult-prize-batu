import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isSheetsConfigured } from "@/lib/sheets";
import { fullName } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { SettingsForm, SheetTest } from "./settings-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.settingsTitle };
}

export default async function SettingsPage() {
  const { t, locale } = await getDict();
  const sb = await supabaseServer();
  const [{ data: s }, { data: failures }, { data: audit }, { data: people }] = await Promise.all([
    sb.from("app_settings").select("*").single(),
    sb.from("registration_submissions").select("id,project_name,last_error,created_at,created_by_name").eq("status", "failed").order("created_at", { ascending: false }).limit(8),
    sb.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(25),
    sb.from("profiles").select("id,first_name,last_name,username").neq("role", "project"),
  ]);
  const names = new Map((people ?? []).map((p) => [p.id as string, fullName(p as { first_name: string; last_name: string; username: string })]));
  return (
    <div className="max-w-3xl">
      <PageHeader title={t.admin.settingsTitle} />
      <SettingsForm initial={{ open: s.registration_open, min: s.min_team_size, max: s.max_team_size, approval: s.require_account_approval, timeout: s.session_timeout_seconds }} />

      <section className="mt-10">
        <h2 className="text-[18px] font-bold">{t.admin.integration}</h2>
        <SheetTest configured={isSheetsConfigured()} />
        <h3 className="mt-6 font-semibold">{t.admin.lastFailures}</h3>
        {!failures?.length ? <p className="mt-2 text-ink-2">{t.admin.noFailures}</p> : (
          <ul className="mt-2 border-t border-line text-[14px]">
            {failures.map((f) => (
              <li key={f.id} className="py-2.5 border-b border-line flex justify-between gap-4">
                <span><span className="font-semibold">{f.project_name ?? "—"}</span> <span className="text-ink-3">{f.created_by_name} · {f.last_error}</span></span>
                <time className="num text-ink-3 shrink-0" dir="ltr">{fmtDateTime(f.created_at, locale)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-[18px] font-bold">{t.admin.audit}</h2>
        {!audit?.length ? <p className="mt-2 text-ink-2">{t.admin.noAudit}</p> : (
          <ul className="mt-3 border-t border-line text-[14px]">
            {audit.map((a) => (
              <li key={a.id} className="py-2.5 border-b border-line flex justify-between gap-4">
                <span><span className="font-semibold">{names.get(a.actor_id) ?? "—"}</span> <span className="text-ink-2" dir="ltr">{a.action}</span> <span className="text-ink-3" dir="ltr">{a.target_id}</span></span>
                <time className="num text-ink-3 shrink-0" dir="ltr">{fmtDateTime(a.created_at, locale)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
