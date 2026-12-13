import "server-only";
import { supabaseServer } from "./supabase/server";
import type { Profile } from "./auth";

export type UserStat = {
  user_id: string; registrations: number; failed: number; sessions: number; seconds: number;
  open_session_started: string | null; last_event: string | null;
};
export type Session = { id: string; user_id: string; started_at: string; ended_at: string | null; last_heartbeat_at: string; end_reason: string | null };
export type EventRow = { id: number; user_id: string; type: string; metadata: Record<string, unknown>; created_at: string };

export async function loadTeam() {
  const sb = await supabaseServer();
  const [{ data: profiles }, { data: stats }] = await Promise.all([
    sb.from("profiles").select("*").neq("role", "project").order("created_at", { ascending: false }),
    sb.rpc("admin_user_stats"),
  ]);
  const byId = new Map<string, UserStat>((stats as UserStat[] | null ?? []).map((s) => [s.user_id, s]));
  return ((profiles as Profile[] | null) ?? []).map((p) => ({ profile: p, stat: byId.get(p.id) ?? null }));
}

export const ONLINE_WINDOW_MS = 100_000;
export const isOnline = (lastSeen: string | null) => !!lastSeen && Date.now() - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS;
