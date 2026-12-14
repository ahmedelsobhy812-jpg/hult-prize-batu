"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { processTelegramQueue } from "@/lib/telegram";
import { supabaseServer } from "@/lib/supabase/server";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const ERR = ["forbidden_project", "invalid_audience", "invalid_range", "forbidden", "not_found", "invalid"];
const code = (m?: string) => ERR.find((c) => m?.includes(c)) ?? "generic";

async function internal() {
  const p = await requireUser();
  if (p.role === "project" || p.status !== "active") throw new Error("forbidden");
  return p;
}

/** Ownership and audience limits are enforced inside the RPCs (own projects only; "all" needs can_broadcast). */
export async function publishMineAction(v: { kind: string; title: string; body: string; audience: "mine" | "selected" | "single" | "all"; important: boolean; projects: string[] }): Promise<R<{ recipients: number }>> {
  await internal();
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("internal_publish", { p_kind: v.kind, p_title: v.title, p_body: v.body, p_audience: v.audience, p_projects: v.projects, p_important: v.important });
  if (error) return { ok: false, error: code(error.message) };
  await processTelegramQueue(sb).catch(() => 0);
  revalidatePath("/dashboard/publish");
  return { ok: true, recipients: (data as { recipients: number }).recipients };
}

export async function updateMineAction(v: { id: string; title: string; body: string; important: boolean }): Promise<R> {
  await internal();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("internal_update_announcement", { p_id: v.id, p_title: v.title, p_body: v.body, p_important: v.important });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/dashboard/publish");
  return { ok: true };
}

export async function deleteMineAction(id: string): Promise<R> {
  await internal();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("internal_delete_announcement", { p_id: id });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/dashboard/publish");
  return { ok: true };
}

export async function saveMyScheduleAction(v: { id?: string; title: string; details: string; starts: string; ends: string; location: string; projects?: string[] }): Promise<R> {
  await internal();
  const starts = new Date(v.starts);
  const ends = v.ends ? new Date(v.ends) : null;
  if (!v.title.trim() || Number.isNaN(starts.getTime()) || (ends && Number.isNaN(ends.getTime()))) return { ok: false, error: "invalid" };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("internal_save_schedule", {
    p_id: v.id ?? null, p_title: v.title, p_details: v.details, p_starts: starts.toISOString(), p_ends: ends ? ends.toISOString() : null,
    p_location: v.location, p_projects: v.projects?.length ? v.projects : null,
  });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/dashboard/schedule");
  return { ok: true };
}

export async function deleteMyScheduleAction(id: string): Promise<R> {
  await internal();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("internal_delete_schedule", { p_id: id });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/dashboard/schedule");
  return { ok: true };
}
