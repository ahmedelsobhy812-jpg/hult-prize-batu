"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Cctv } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "./toast";

type Session = { id: string; started_at: string } | null;
type Stats = { registrations: number; sessions: number; seconds: number; monitored: boolean };

type Ctx = {
  session: Session;
  stats: Stats;
  offset: number;
  setSession: (s: Session) => void;
  refresh: () => Promise<void>;
};

const LiveCtx = createContext<Ctx | null>(null);
export const useLive = () => useContext(LiveCtx)!;

const HEARTBEAT_MS = 30_000;

export function LiveUserProvider({
  userId, initialSession, initialStats, serverNow, children,
}: { userId: string; initialSession: Session; initialStats: Stats; serverNow: number; children: React.ReactNode }) {
  const [session, setSession] = useState<Session>(initialSession);
  const [stats, setStats] = useState<Stats>(initialStats);
  const [offset] = useState(() => serverNow - Date.now());
  const monitoredRef = useRef(initialStats.monitored);
  const { t } = useI18n();

  const refresh = useCallback(async () => {
    const sb = supabaseBrowser();
    const [{ data: s }, { data: open }] = await Promise.all([
      sb.rpc("my_stats"),
      sb.from("activity_sessions").select("id, started_at").eq("user_id", userId).is("ended_at", null).maybeSingle(),
    ]);
    if (s) setStats(s as Stats);
    setSession(open ?? null);
  }, [userId]);

  useEffect(() => {
    const sb = supabaseBrowser();
    let stopped = false;

    const beat = async () => {
      if (stopped || !navigator.onLine) return;
      const { data, error } = await sb.rpc("heartbeat");
      if (!error && data && !(data as { id: string | null }).id) {
        setSession((cur) => (cur ? null : cur));
      }
    };
    const id = setInterval(beat, HEARTBEAT_MS);
    const onVisible = () => document.visibilityState === "visible" && (beat(), refresh());
    const onOnline = () => (beat(), refresh());
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    const presence = sb.channel("presence:team", { config: { presence: { key: userId } } });
    presence.subscribe(async (status) => {
      if (status === "SUBSCRIBED") await presence.track({ user_id: userId, at: Date.now() });
    });

    const audio = typeof Audio !== "undefined" ? new Audio("/sounds/monitor-on.wav") : null;
    if (audio) audio.volume = 0.45;

    const checkMonitor = async () => {
      const { count } = await sb.from("monitoring_sessions").select("id", { count: "exact", head: true }).eq("target_user_id", userId).is("ended_at", null);
      const now = (count ?? 0) > 0;
      if (now && !monitoredRef.current) {
        audio?.play().catch(() => {});
        toast(t.monitor.toast, "info");
      }
      monitoredRef.current = now;
      setStats((s) => ({ ...s, monitored: now }));
    };

    const changes = sb
      .channel(`me:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "monitoring_sessions", filter: `target_user_id=eq.${userId}` }, checkMonitor)
      .on("postgres_changes", { event: "*", schema: "public", table: "activity_sessions", filter: `user_id=eq.${userId}` }, () => refresh())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "app_settings" }, () => window.dispatchEvent(new Event("hp:settings")))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${userId}` }, () => window.dispatchEvent(new Event("hp:settings")))
      .subscribe();

    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      sb.removeChannel(presence);
      sb.removeChannel(changes);
    };
  }, [userId, refresh, t.monitor.toast]);

  return <LiveCtx.Provider value={{ session, stats, offset, setSession, refresh }}>{children}</LiveCtx.Provider>;
}

export function MonitorIndicator() {
  const { t } = useI18n();
  const { stats } = useLive();
  const on = stats.monitored;
  return (
    <div
      role="status"
      title={on ? t.monitor.active : t.monitor.idle}
      className={`flex items-center gap-2 h-9 rounded-[10px] border transition-colors duration-200 ${on ? "border-[#12a06b] bg-[#12a06b] text-white px-3" : "border-line-strong bg-field text-ink w-9 justify-center"}`}
    >
      <Cctv className="size-[18px]" strokeWidth={1.9} aria-hidden />
      {on && <span className="text-[13px] font-semibold hidden sm:inline">{t.monitor.active}</span>}
      <span className="sr-only">{on ? t.monitor.active : t.monitor.idle}</span>
    </div>
  );
}

export function useTicker(startIso: string | null | undefined, offset: number) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (!startIso) return;
    setNow(Date.now() + offset);
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [startIso, offset]);
  return startIso ? Math.max(0, (now - new Date(startIso).getTime()) / 1000) : 0;
}
