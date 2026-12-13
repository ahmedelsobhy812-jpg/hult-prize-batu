import type { Metadata } from "next";
import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { fullName } from "@/lib/auth";
import { loadTeam } from "@/lib/admin-data";
import { computeMetrics, loadPeriod, parsePeriod } from "@/lib/metrics";
import { dayKey, fmtDateTime, fmtDuration, fmtNumber } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { PeriodPicker } from "@/components/period-picker";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.analyticsTitle };
}

export default async function Analytics({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { t, locale } = await getDict();
  const period = parsePeriod(await searchParams);
  const [team, { sessions, subs }] = await Promise.all([loadTeam(), loadPeriod(period)]);
  const members = team.filter((x) => x.profile.role !== "admin");
  const total = computeMetrics(sessions, subs);

  const perDay = new Map<string, number>();
  for (const s of subs) if (s.status === "succeeded") { const k = dayKey(s.confirmed_at ?? s.created_at); perDay.set(k, (perDay.get(k) ?? 0) + 1); }
  const days: string[] = [];
  for (let d = new Date(`${period.from}T12:00:00+02:00`); dayKey(d) <= period.to && days.length < 92; d = new Date(d.getTime() + 86400000)) days.push(dayKey(d));
  const max = Math.max(1, ...days.map((d) => perDay.get(d) ?? 0));

  const rows = members.map(({ profile: p }) => ({
    p, m: computeMetrics(sessions.filter((s) => s.user_id === p.id), subs.filter((s) => s.created_by === p.id)),
  })).sort((a, b) => b.m.registrations - a.m.registrations || b.m.seconds - a.m.seconds);

  const kpis: [string, string][] = [
    [t.admin.stats.teams, fmtNumber(total.registrations, locale)],
    [t.admin.stats.hours, fmtNumber(total.seconds / 3600, locale, 1)],
    [t.admin.stats.sessions, fmtNumber(total.sessions, locale)],
    [t.admin.avgSession, fmtDuration(total.avgSession, locale)],
    [t.admin.perHour, fmtNumber(total.perHour, locale, 2)],
    [t.admin.stats.failed, fmtNumber(total.failed, locale)],
  ];

  return (
    <div className="max-w-6xl">
      <PageHeader title={t.admin.analyticsTitle} lead={t.admin.analyticsLead} actions={<PeriodPicker from={period.from} to={period.to} />} />
      <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-y border-line">
        {kpis.map(([k, v]) => <div key={k} className="px-4 py-4"><dt className="text-[13px] text-ink-3">{k}</dt><dd className="num mt-0.5 text-[24px] font-bold">{v}</dd></div>)}
      </dl>

      <section className="mt-8">
        <h2 className="text-[17px] font-bold mb-4">{t.admin.perDay}</h2>
        {total.registrations === 0 ? <p className="text-ink-2">{t.admin.noRegsYet}</p> : (
          <div className="flex items-end gap-[3px] h-36 border-b border-line" dir="ltr" role="img" aria-label={t.admin.perDay}>
            {days.map((d) => {
              const n = perDay.get(d) ?? 0;
              return <div key={d} title={`${d}: ${n}`} className="flex-1 min-w-[3px] rounded-t-[3px] bg-brand-gradient" style={{ height: `${Math.max((n / max) * 100, n ? 4 : 1)}%`, opacity: n ? 1 : 0.18 }} />;
            })}
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="overflow-x-auto border-y border-line">
          <table className="w-full text-[14px] min-w-[860px]">
            <thead><tr className="text-ink-3">{[t.admin.name, t.admin.hours, t.admin.sessions, t.admin.avgSession, t.admin.registrations, t.admin.perHour, t.admin.activeDays, t.admin.lastActivityShort, ""].map((h, i) => <th key={i} className="text-start font-semibold py-3 px-3 whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9} className="py-6 px-3 text-ink-2">{t.admin.noUsers}</td></tr>}
              {rows.map(({ p, m }) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="py-3 px-3 font-semibold">{fullName(p)}</td>
                  <td className="px-3 num">{fmtDuration(m.seconds, locale)}</td>
                  <td className="px-3 num">{fmtNumber(m.sessions, locale)}</td>
                  <td className="px-3 num">{fmtDuration(m.avgSession, locale)}</td>
                  <td className="px-3 num">{fmtNumber(m.registrations, locale)}</td>
                  <td className="px-3 num">{fmtNumber(m.perHour, locale, 2)}</td>
                  <td className="px-3 num">{fmtNumber(m.activeDays, locale)}</td>
                  <td className="px-3 num text-ink-2 whitespace-nowrap">{m.lastActivity ? fmtDateTime(m.lastActivity, locale) : "—"}</td>
                  <td className="px-3"><Link className="font-semibold text-brand hover:underline underline-offset-4" href={`/admin/reports/${p.id}?from=${period.from}&to=${period.to}`}>{t.admin.report}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
