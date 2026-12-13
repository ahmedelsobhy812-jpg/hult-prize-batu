import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { fullName } from "@/lib/auth";
import { isOnline, loadTeam } from "@/lib/admin-data";
import { isSheetsConfigured } from "@/lib/sheets";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { FormSwitch, ApproveButton } from "./overview-client";
import { ElapsedText } from "./elapsed";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.overviewTitle };
}

type Ov = { users: number; pending_users: number; working: number; sessions: number; seconds: number; registrations: number; failed: number; today: number };

export default async function Overview() {
  const { t, locale } = await getDict();
  const sb = await supabaseServer();
  const [{ data: ov }, { data: settings }, team, { data: events }] = await Promise.all([
    sb.rpc("admin_overview"),
    sb.from("app_settings").select("*").single(),
    loadTeam(),
    sb.from("activity_events").select("id,user_id,type,created_at").order("created_at", { ascending: false }).limit(12),
  ]);
  const o = ov as Ov;
  const members = team.filter((x) => x.profile.role !== "admin");
  const online = members.filter((x) => x.profile.status === "active" && isOnline(x.profile.last_seen_at));
  const working = members.filter((x) => x.stat?.open_session_started);
  const pending = members.filter((x) => x.profile.status === "pending");
  const names = new Map(team.map((x) => [x.profile.id, fullName(x.profile)]));
  const configured = isSheetsConfigured();

  const stats: [string, string][] = [
    [t.admin.stats.teams, fmtNumber(o.registrations, locale)],
    [t.admin.stats.today, fmtNumber(o.today, locale)],
    [t.admin.stats.working, fmtNumber(o.working, locale)],
    [t.admin.stats.online, fmtNumber(online.length, locale)],
    [t.admin.stats.users, fmtNumber(o.users, locale)],
    [t.admin.stats.pending, fmtNumber(o.pending_users, locale)],
    [t.admin.stats.sessions, fmtNumber(o.sessions, locale)],
    [t.admin.stats.hours, fmtNumber(o.seconds / 3600, locale, 1)],
    [t.admin.stats.failed, fmtNumber(o.failed, locale)],
  ];

  return (
    <div className="max-w-6xl">
      <LiveRefresh tables={["activity_sessions", "activity_events", "registration_submissions", "app_settings"]} everyMs={30000} />
      <PageHeader title={t.admin.overviewTitle} />

      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[13px] text-ink-3">{t.admin.formSwitch}</p>
          <p className="mt-1 flex items-center gap-2 text-[20px] font-bold">
            <span className={`size-3 rounded-full ${settings.registration_open ? "bg-ok" : "bg-danger"}`} aria-hidden />
            {settings.registration_open ? t.admin.formIsOpen : t.admin.formIsClosed}
          </p>
          {!configured && <p className="mt-1 text-[13.5px] text-warn">{t.admin.sheetUnavailable}</p>}
        </div>
        <FormSwitch settings={{ open: settings.registration_open, min: settings.min_team_size, max: settings.max_team_size, approval: settings.require_account_approval, timeout: settings.session_timeout_seconds }} />
      </section>

      <dl className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border-y border-line">
        {stats.map(([k, v], i) => (
          <div key={k} className={`px-4 py-4 ${i > 0 ? "lg:border-s lg:border-line" : ""} border-b border-line lg:border-b-0`}>
            <dt className="text-[13px] text-ink-3">{k}</dt>
            <dd className="num mt-0.5 text-[26px] font-bold">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid lg:grid-cols-2 gap-8">
        <section>
          <h2 className="text-[17px] font-bold mb-3">{t.admin.workingNow}</h2>
          {working.length === 0 ? (
            <p className="text-ink-2 py-4">{t.admin.nobodyWorking}</p>
          ) : (
            <ul className="border-t border-line">
              {working.map(({ profile, stat }) => (
                <li key={profile.id} className="flex items-center justify-between gap-3 py-3 border-b border-line">
                  <span className="font-semibold">{fullName(profile)} <span className="text-ink-3 font-normal text-[13px]">{t.roles[profile.role]}</span></span>
                  <ElapsedText since={stat!.open_session_started!} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="text-[17px] font-bold mb-3">{t.admin.pendingApprovals}</h2>
          {pending.length === 0 ? (
            <p className="text-ink-2 py-4">{t.admin.noPending}</p>
          ) : (
            <ul className="border-t border-line">
              {pending.map(({ profile }) => (
                <li key={profile.id} className="flex items-center justify-between gap-3 py-3 border-b border-line">
                  <span className="min-w-0"><span className="font-semibold block truncate">{fullName(profile)}</span><span className="text-[13px] text-ink-3" dir="ltr">{profile.email}</span></span>
                  <ApproveButton profile={{ id: profile.id, first: profile.first_name, last: profile.last_name, role: profile.role as "admin" | "head" | "vice_head", canRegister: profile.can_register }} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-8">
        <h2 className="text-[17px] font-bold mb-3">{t.admin.recentActivity}</h2>
        {!events?.length ? (
          <p className="text-ink-2 py-4">{t.admin.noActivity}</p>
        ) : (
          <ul className="border-t border-line">
            {events.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 border-b border-line text-[14px]">
                <span><span className="font-semibold">{names.get(e.user_id) ?? "—"}</span> <span className="text-ink-2">{(t.admin.events as Record<string, string>)[e.type] ?? e.type}</span></span>
                <time className="num text-ink-3 shrink-0" dir="ltr">{fmtDateTime(e.created_at, locale)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
