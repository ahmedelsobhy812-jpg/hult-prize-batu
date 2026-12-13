import type { Metadata } from "next";
import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { fullName } from "@/lib/auth";
import { isOnline, loadTeam } from "@/lib/admin-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { Badge } from "@/components/ui";
import { ElapsedText } from "../elapsed";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.monitoringTitle };
}

export default async function MonitoringPage() {
  const { t, locale } = await getDict();
  const team = (await loadTeam()).filter((x) => x.profile.role !== "admin" && x.profile.status === "active");
  const rank = (x: (typeof team)[number]) => (x.stat?.open_session_started ? 0 : isOnline(x.profile.last_seen_at) ? 1 : 2);
  team.sort((a, b) => rank(a) - rank(b) || (b.profile.last_seen_at ?? "").localeCompare(a.profile.last_seen_at ?? ""));

  return (
    <div className="max-w-6xl">
      <LiveRefresh tables={["activity_sessions", "activity_events", "profiles"]} everyMs={20000} />
      <PageHeader title={t.admin.monitoringTitle} lead={t.admin.monitoringLead} />
      {team.length === 0 ? (
        <p className="py-10 text-ink-2">{t.admin.noUsers}</p>
      ) : (
        <div className="overflow-x-auto border-y border-line">
          <table className="w-full text-[14px] min-w-[860px]">
            <thead>
              <tr className="text-ink-3">
                {[t.admin.name, t.admin.role, t.admin.online, t.admin.working, t.admin.currentSession, t.admin.sessions, t.admin.registrations, t.admin.lastActivity, ""].map((h, i) => <th key={i} className="text-start font-semibold py-3 px-3 whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {team.map(({ profile: p, stat }) => {
                const on = isOnline(p.last_seen_at);
                const w = !!stat?.open_session_started;
                return (
                  <tr key={p.id} className="border-t border-line hover:bg-surface/60">
                    <td className="py-3 px-3 font-semibold">{fullName(p)}</td>
                    <td className="px-3">{t.roles[p.role]}</td>
                    <td className="px-3"><Badge tone={on ? "ok" : "neutral"} dot>{on ? t.admin.online : t.admin.offline}</Badge></td>
                    <td className="px-3"><Badge tone={w ? "brand" : "neutral"}>{w ? t.admin.working : t.admin.notWorking}</Badge></td>
                    <td className="px-3">{w ? <ElapsedText since={stat!.open_session_started!} /> : <span className="text-ink-3">—</span>}</td>
                    <td className="px-3 num">{fmtNumber(stat?.sessions ?? 0, locale)}</td>
                    <td className="px-3 num">{fmtNumber(stat?.registrations ?? 0, locale)}</td>
                    <td className="px-3 num text-ink-2 whitespace-nowrap">{stat?.last_event ? fmtDateTime(stat.last_event, locale) : "—"}</td>
                    <td className="px-3 text-end"><Link href={`/admin/monitoring/${p.id}`} className="font-semibold text-brand hover:underline underline-offset-4">{t.admin.open}</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
