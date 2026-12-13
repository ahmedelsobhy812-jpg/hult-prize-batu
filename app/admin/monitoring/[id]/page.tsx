import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDict } from "@/lib/i18n/server";
import { fullName, type Profile } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { isOnline, type EventRow, type Session, type UserStat } from "@/lib/admin-data";
import { fmtDate, fmtDateTime, fmtDuration, fmtNumber, fmtTime } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { Badge } from "@/components/ui";
import { ElapsedText } from "../../elapsed";
import { MonitorSession } from "./monitor-session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.monitoringTitle };
}

export default async function UserActivity({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t, locale } = await getDict();
  const sb = await supabaseServer();
  const { data: p } = await sb.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const profile = p as Profile;
  const [{ data: events }, { data: sessions }, { data: stats }] = await Promise.all([
    sb.from("activity_events").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(80),
    sb.from("activity_sessions").select("*").eq("user_id", id).order("started_at", { ascending: false }).limit(40),
    sb.rpc("admin_user_stats"),
  ]);
  const stat = ((stats as UserStat[] | null) ?? []).find((s) => s.user_id === id);
  const on = isOnline(profile.last_seen_at);
  const open = stat?.open_session_started;

  return (
    <div className="max-w-5xl">
      <LiveRefresh tables={["activity_sessions", "activity_events"]} everyMs={15000} />
      <PageHeader
        title={fullName(profile)}
        lead={`${t.roles[profile.role]} · @${profile.username}`}
        actions={<MonitorSession id={id} />}
      />
      <div className="flex flex-wrap gap-2 mb-6">
        <Badge tone={on ? "ok" : "neutral"} dot>{on ? t.admin.online : t.admin.offline}</Badge>
        <Badge tone={open ? "brand" : "neutral"}>{open ? t.admin.working : t.admin.notWorking}</Badge>
        {open && <ElapsedText since={open} />}
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 border-y border-line mb-8">
        {[
          [t.admin.registrations, fmtNumber(stat?.registrations ?? 0, locale)],
          [t.admin.stats.failed, fmtNumber(stat?.failed ?? 0, locale)],
          [t.admin.sessions, fmtNumber(stat?.sessions ?? 0, locale)],
          [t.admin.hours, fmtDuration(stat?.seconds ?? 0, locale)],
        ].map(([k, v]) => <div key={k} className="px-4 py-4"><dt className="text-[13px] text-ink-3">{k}</dt><dd className="num text-[24px] font-bold">{v}</dd></div>)}
      </dl>

      <div className="grid lg:grid-cols-2 gap-8">
        <section>
          <h2 className="text-[17px] font-bold mb-3">{t.admin.timeline}</h2>
          {!events?.length ? <p className="text-ink-2 py-4">{t.admin.noActivity}</p> : (
            <ol className="border-t border-line max-h-[560px] overflow-y-auto">
              {(events as EventRow[]).map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-2.5 border-b border-line text-[14px]">
                  <span>{(t.admin.events as Record<string, string>)[e.type] ?? e.type}</span>
                  <time className="num text-ink-3 shrink-0" dir="ltr">{fmtDateTime(e.created_at, locale)}</time>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section>
          <h2 className="text-[17px] font-bold mb-3">{t.admin.sessionHistory}</h2>
          {!sessions?.length ? <p className="text-ink-2 py-4">{t.admin.noActivity}</p> : (
            <table className="w-full text-[14px] border-t border-line">
              <thead><tr className="text-ink-3">{[t.admin.date, t.admin.startTime, t.admin.endTime, t.admin.duration].map((h) => <th key={h} className="text-start font-semibold py-2.5 pe-3">{h}</th>)}</tr></thead>
              <tbody>
                {(sessions as Session[]).map((s) => (
                  <tr key={s.id} className="border-t border-line">
                    <td className="py-2.5 pe-3 num">{fmtDate(s.started_at, locale)}</td>
                    <td className="pe-3 num">{fmtTime(s.started_at, locale)}</td>
                    <td className="pe-3 num">{s.ended_at ? fmtTime(s.ended_at, locale) : <span className="text-ok font-semibold">{t.admin.inProgress}</span>}</td>
                    <td className="num">{s.ended_at ? fmtDuration((new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 1000, locale) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
