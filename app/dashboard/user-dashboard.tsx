"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui";
import { useLive, useTicker } from "@/components/live-user";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { fmtClock, fmtDuration, fmtNumber } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";

export function UserDashboard({ firstName, formOpen, canRegister }: { firstName: string; formOpen: boolean; canRegister: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { session, stats, offset, setSession, refresh } = useLive();
  const elapsed = useTicker(session?.started_at, offset);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const r = () => router.refresh();
    window.addEventListener("hp:settings", r);
    return () => window.removeEventListener("hp:settings", r);
  }, [router]);

  const toggle = async () => {
    setBusy(true);
    const sb = supabaseBrowser();
    const { data, error } = await sb.rpc(session ? "stop_session" : "start_session");
    setBusy(false);
    if (error) return toast(t.auth.errors.generic, "danger");
    const s = data as { id: string | null; started_at: string; ended_at: string | null };
    setSession(s?.id && !s.ended_at ? { id: s.id, started_at: s.started_at } : null);
    refresh();
  };

  const total = stats.seconds;
  const ready = formOpen && canRegister;

  return (
    <div className="max-w-5xl">
      <h1 className="text-[26px] sm:text-[30px] font-bold">{fmt(t.dash.hello, { name: firstName })}</h1>

      <section className="mt-6 rounded-2xl border border-line bg-surface overflow-hidden">
        <div className="grid md:grid-cols-[minmax(0,1fr)_auto] items-center gap-6 p-6 sm:p-8">
          <div>
            <p className="flex items-center gap-2 text-[14px] font-semibold">
              <span className={`size-2.5 rounded-full ${session ? "bg-ok" : "bg-ink-3"}`} aria-hidden />
              <span className={session ? "text-ok" : "text-ink-2"}>{session ? t.dash.working : t.dash.paused}</span>
            </p>
            <p className="mt-1 text-[13px] text-ink-3">{t.dash.currentSession}</p>
            <p className="num mt-1 text-[48px] sm:text-[60px] font-bold leading-none tracking-tight text-ink" dir="ltr" aria-live="off">
              {fmtClock(elapsed)}
            </p>
            <p className="mt-4 text-[13px] text-ink-3 max-w-[55ch]">{t.dash.timeoutNote}</p>
          </div>
          <Button
            size="lg"
            variant={session ? "outline" : "primary"}
            onClick={toggle}
            loading={busy}
            className="w-full md:w-auto min-w-44"
          >
            {!busy && (session ? <Pause className="size-[18px]" /> : <Play className="size-[18px] flip-rtl" />)}
            {session ? t.dash.stopWork : t.dash.startWork}
          </Button>
        </div>
        <dl className="grid grid-cols-3 border-t border-line divide-x divide-line rtl:divide-x-reverse">
          {[
            [t.dash.registrations, fmtNumber(stats.registrations, locale)],
            [t.dash.totalTime, fmtDuration(total, locale)],
            [t.dash.sessions, fmtNumber(stats.sessions, locale)],
          ].map(([k, v]) => (
            <div key={k} className="px-4 sm:px-8 py-5">
              <dt className="text-[12.5px] sm:text-[13px] text-ink-3 leading-5">{k}</dt>
              <dd className="num mt-1 text-[22px] sm:text-[26px] font-bold">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line px-6 py-5">
        <div>
          <p className="flex items-center gap-2 font-semibold">
            <span className={`size-2.5 rounded-full ${formOpen ? "bg-ok" : "bg-danger"}`} aria-hidden />
            {formOpen ? t.dash.formOpen : t.dash.formClosed}
          </p>
          {!canRegister && <p className="mt-1 text-[14px] text-ink-2">{t.dash.noPermission}</p>}
        </div>
        {ready && (
          <Link href="/dashboard/register" className="inline-flex h-10 items-center px-5 rounded-[10px] bg-action text-white text-[14px] font-semibold hover:brightness-110">
            {t.dash.goRegister}
          </Link>
        )}
      </section>
    </div>
  );
}
