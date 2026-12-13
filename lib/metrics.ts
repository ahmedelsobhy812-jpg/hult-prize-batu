import "server-only";
import { supabaseServer } from "./supabase/server";
import { dayKey } from "./format";
import type { EventRow, Session } from "./admin-data";

export type Period = { from: string; to: string };

export function parsePeriod(sp: { from?: string; to?: string }): Period {
  const ok = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const today = dayKey(new Date());
  const d = new Date();
  d.setDate(d.getDate() - 29);
  return { from: ok(sp.from) ?? dayKey(d), to: ok(sp.to) ?? today };
}

const bounds = (p: Period) => ({
  start: new Date(`${p.from}T00:00:00+02:00`).toISOString(),
  end: new Date(new Date(`${p.to}T00:00:00+02:00`).getTime() + 86400000).toISOString(),
});

export type Submission = { id: string; created_by: string; status: "pending" | "succeeded" | "failed"; created_at: string; confirmed_at: string | null; registration_id: string | null };

export type Metrics = {
  seconds: number; sessions: number; registrations: number; failed: number; avgSession: number; perHour: number;
  firstActivity: string | null; lastActivity: string | null; activeDays: number;
};

export function computeMetrics(sessions: Session[], subs: Submission[], now = Date.now()): Metrics {
  const secs = sessions.map((s) => ((s.ended_at ? new Date(s.ended_at).getTime() : now) - new Date(s.started_at).getTime()) / 1000);
  const seconds = secs.reduce((a, b) => a + b, 0);
  const ok = subs.filter((s) => s.status === "succeeded").length;
  const days = new Set([...sessions.map((s) => dayKey(s.started_at)), ...subs.map((s) => dayKey(s.created_at))]);
  const stamps = [...sessions.map((s) => s.started_at), ...subs.map((s) => s.created_at)].sort();
  return {
    seconds, sessions: sessions.length, registrations: ok, failed: subs.filter((s) => s.status === "failed").length,
    avgSession: sessions.length ? seconds / sessions.length : 0,
    perHour: seconds >= 60 ? ok / (seconds / 3600) : 0,
    firstActivity: stamps[0] ?? null, lastActivity: stamps.at(-1) ?? null, activeDays: days.size,
  };
}

export async function loadPeriod(period: Period, userId?: string) {
  const sb = await supabaseServer();
  const { start, end } = bounds(period);
  let sq = sb.from("activity_sessions").select("*").gte("started_at", start).lt("started_at", end).order("started_at", { ascending: false }).limit(2000);
  let rq = sb.from("registration_submissions").select("id,created_by,status,created_at,confirmed_at,registration_id").gte("created_at", start).lt("created_at", end).limit(5000);
  if (userId) { sq = sq.eq("user_id", userId); rq = rq.eq("created_by", userId); }
  const [{ data: sessions }, { data: subs }] = await Promise.all([sq, rq]);
  return { sessions: (sessions as Session[] | null) ?? [], subs: (subs as Submission[] | null) ?? [] };
}

export async function loadEvents(period: Period, userId: string) {
  const sb = await supabaseServer();
  const { start, end } = bounds(period);
  const { data } = await sb.from("activity_events").select("*").eq("user_id", userId).gte("created_at", start).lt("created_at", end).order("created_at", { ascending: false }).limit(60);
  return (data as EventRow[] | null) ?? [];
}
