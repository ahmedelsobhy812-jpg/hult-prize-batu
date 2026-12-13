import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getDict } from "@/lib/i18n/server";
import { fullName, type Profile } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { computeMetrics, loadEvents, loadPeriod, parsePeriod } from "@/lib/metrics";
import { fmtDate, fmtDateTime, fmtDuration, fmtNumber, fmtTime } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { PeriodPicker } from "@/components/period-picker";
import { ReportActions } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.reportTitle };
}

export default async function Report({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { id } = await params;
  const { t, locale } = await getDict();
  const period = parsePeriod(await searchParams);
  const sb = await supabaseServer();
  const { data: p } = await sb.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const profile = p as Profile;
  const [{ sessions, subs }, events] = await Promise.all([loadPeriod(period, id), loadEvents(period, id)]);
  const m = computeMetrics(sessions, subs);
  const important = events.filter((e) => ["registration_succeeded", "registration_failed", "activity_started", "activity_stopped", "activity_timed_out", "permission_changed"].includes(e.type)).slice(0, 25);

  const summary: [string, string][] = [
    [t.admin.stats.hours, fmtNumber(m.seconds / 3600, locale, 2)],
    [t.admin.stats.sessions, fmtNumber(m.sessions, locale)],
    [t.admin.successful, fmtNumber(m.registrations, locale)],
    [t.admin.failedAttempts, fmtNumber(m.failed, locale)],
    [t.admin.avgSession, fmtDuration(m.avgSession, locale)],
    [t.admin.perHour, fmtNumber(m.perHour, locale, 2)],
    [t.admin.activeDays, fmtNumber(m.activeDays, locale)],
    [t.admin.firstActivity, m.firstActivity ? fmtDateTime(m.firstActivity, locale) : "—"],
    [t.admin.lastActivityShort, m.lastActivity ? fmtDateTime(m.lastActivity, locale) : "—"],
  ];

  return (
    <div className="max-w-[820px]">
      <div className="no-print">
        <PageHeader title={t.admin.reportTitle} actions={<ReportActions />} />
        <div className="mb-6"><PeriodPicker from={period.from} to={period.to} /></div>
      </div>

      <article className="bg-white text-[#16132a] rounded-xl border border-line p-8 sm:p-10 print:border-0 print:p-0 print:rounded-none" style={{ colorScheme: "light" }}>
        <header className="flex items-start justify-between gap-6 pb-6 border-b-[3px] border-[#292563]">
          <div>
            <p className="text-[13px] font-semibold text-[#514c68]">{t.brand.full}</p>
            <h1 className="mt-1 text-[26px] font-bold text-[#292563]">{t.admin.reportTitle}</h1>
            <p className="mt-1 text-[13px] text-[#514c68]">{t.admin.generatedOn}: <span className="num">{fmtDate(new Date(), locale)}</span></p>
          </div>
          <Image src="/brand/logo-light.png" alt="EF Hult Prize" width={140} height={96} className="w-[120px] h-auto shrink-0" />
        </header>

        <section className="mt-6 grid grid-cols-2 gap-x-8 gap-y-2 text-[14px]">
          {([[t.admin.name, fullName(profile)], [t.admin.username, `@${profile.username}`], [t.admin.role, t.roles[profile.role]], [t.admin.reportPeriod, `${fmtDate(period.from, locale)} – ${fmtDate(period.to, locale)}`]] as const).map(([k, v]) => (
            <div key={k} className="flex gap-2"><span className="text-[#807a96] shrink-0">{k}:</span><span className="font-semibold">{v}</span></div>
          ))}
        </section>

        <section className="mt-7">
          <h2 className="text-[16px] font-bold text-[#292563] mb-2">{t.admin.summary}</h2>
          <dl className="grid grid-cols-3 border border-[#e2dfeb] rounded-lg overflow-hidden">
            {summary.map(([k, v], i) => (
              <div key={k} className={`px-3 py-3 ${i % 3 ? "border-s border-[#e2dfeb]" : ""} ${i > 2 ? "border-t border-[#e2dfeb]" : ""}`}>
                <dt className="text-[12px] text-[#807a96]">{k}</dt><dd className="num text-[16px] font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-7">
          <h2 className="text-[16px] font-bold text-[#292563] mb-2">{t.admin.sessionHistory}</h2>
          {sessions.length === 0 ? <p className="text-[14px] text-[#514c68]">{t.admin.noActivity}</p> : (
            <table className="w-full text-[13px]">
              <thead><tr className="bg-[#f6f5f9] text-[#514c68]">{[t.admin.date, t.admin.startTime, t.admin.endTime, t.admin.duration].map((h) => <th key={h} className="text-start font-semibold py-2 px-3">{h}</th>)}</tr></thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} className="border-b border-[#eeecf4] break-inside-avoid">
                    <td className="py-1.5 px-3 num">{fmtDate(s.started_at, locale)}</td>
                    <td className="px-3 num">{fmtTime(s.started_at, locale)}</td>
                    <td className="px-3 num">{s.ended_at ? fmtTime(s.ended_at, locale) : t.admin.inProgress}</td>
                    <td className="px-3 num">{s.ended_at ? fmtDuration((new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 1000, locale) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="mt-7 break-inside-avoid">
          <h2 className="text-[16px] font-bold text-[#292563] mb-2">{t.admin.importantEvents}</h2>
          {important.length === 0 ? <p className="text-[14px] text-[#514c68]">{t.admin.noActivity}</p> : (
            <ul className="text-[13px]">
              {important.map((e) => (
                <li key={e.id} className="flex justify-between gap-4 py-1.5 border-b border-[#eeecf4]">
                  <span>{(t.admin.events as Record<string, string>)[e.type] ?? e.type}</span>
                  <time className="num text-[#807a96]" dir="ltr">{fmtDateTime(e.created_at, locale)}</time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-7 break-inside-avoid">
          <h2 className="text-[16px] font-bold text-[#292563] mb-2">{t.admin.notes}</h2>
          <textarea
            id="report-notes"
            placeholder={t.admin.notesPh}
            className="w-full min-h-24 rounded-lg border border-[#e2dfeb] p-3 text-[14px] leading-7 bg-white placeholder:text-[#a9a4bb] print:border-0 print:p-0 print:resize-none"
          />
        </section>

        <p className="mt-8 pt-3 border-t border-[#e2dfeb] text-[12px] text-[#807a96]">{t.admin.analyticsLead}</p>
      </article>
    </div>
  );
}
