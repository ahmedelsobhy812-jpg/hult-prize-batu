"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { callSheets, HEADERS } from "@/lib/sheets";
import { generatePassword, recoverMissingAccounts } from "@/lib/projects";
import { decryptCredentials, encryptCredentials, vaultConfigured } from "@/lib/vault";
import { processTelegramQueue } from "@/lib/telegram";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const ERR = ["has_registrations", "forbidden_role", "forbidden_project", "invalid_phone", "in_use", "invalid_audience", "invalid_range", "forbidden", "username_taken", "email_taken", "invalid_email", "invalid_username", "weak_password", "cannot_demote_self", "not_found"];
const code = (m?: string) => ERR.find((c) => m?.includes(c)) ?? "generic";

export async function createUserAction(v: { first: string; last: string; email: string; username: string; password: string; role: "head" | "vice_head"; canRegister: boolean }): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_create_user", {
    p_first: v.first, p_last: v.last, p_email: v.email.trim(), p_username: v.username.trim(), p_password: v.password, p_role: v.role, p_can_register: v.canRegister,
  });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function updateUserAction(v: { id: string; first: string; last: string; role: "admin" | "head" | "vice_head"; status: "pending" | "active" | "disabled"; canRegister: boolean }): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_update_user", { p_id: v.id, p_first: v.first, p_last: v.last, p_role: v.role, p_status: v.status, p_can_register: v.canRegister });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function setPasswordAction(id: string, password: string): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_password", { p_id: id, p_password: password });
  if (error) return { ok: false, error: error.message.includes("weak_password") ? "weak_password" : "generic" };
  return { ok: true };
}

export async function updateSettingsAction(v: { open: boolean; min: number; max: number; approval: boolean; timeout: number }): Promise<R> {
  await requireAdmin();
  if (v.min < 1 || v.max > 10 || v.min > v.max || v.timeout < 60 || v.timeout > 3600) return { ok: false, error: "invalid" };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_update_settings", { p_open: v.open, p_min: v.min, p_max: v.max, p_approval: v.approval, p_timeout: v.timeout });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function startMonitoringAction(id: string): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("start_monitoring", { p_target: id });
  return error ? { ok: false, error: "generic" } : { ok: true };
}

export async function stopMonitoringAction(id: string): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("stop_monitoring", { p_target: id });
  return error ? { ok: false, error: "generic" } : { ok: true };
}

export async function testSheetAction(): Promise<R<{ ms: number }>> {
  await requireAdmin();
  const t0 = Date.now();
  const r = await callSheets({ action: "ping" }, 20000);
  return r.ok ? { ok: true, ms: Date.now() - t0 } : { ok: false, error: r.error };
}

export async function updateRegistrationAction(id: string, fields: Record<string, string>): Promise<R> {
  const admin = await requireAdmin();
  const allowed = new Set(HEADERS);
  const clean = Object.fromEntries(Object.entries(fields).filter(([k]) => allowed.has(k)).map(([k, v]) => [k, String(v).slice(0, 1600)]));
  if (clean["Registration Status"] && !["Submitted", "Accepted", "Rejected"].includes(clean["Registration Status"])) return { ok: false, error: "invalid" };
  const r = await callSheets<{ changed: Record<string, string> }>({ action: "update", id, fields: clean, editedBy: `${admin.first_name} ${admin.last_name}`.trim() });
  if (!r.ok) return { ok: false, error: r.error };
  const sb = await supabaseServer();
  await sb.rpc("admin_audit", { p_action: "registration.update", p_target_type: "registration", p_target_id: id, p_changes: { fields: Object.keys(r.changed ?? {}) } });
  revalidatePath("/admin/registrations");
  return { ok: true };
}

export async function deleteRegistrationAction(id: string): Promise<R> {
  await requireAdmin();
  const r = await callSheets<{ deleted: Record<string, string> }>({ action: "delete", id });
  if (!r.ok) return { ok: false, error: r.error };
  const sb = await supabaseServer();
  await sb.rpc("admin_audit", {
    p_action: "registration.delete", p_target_type: "registration", p_target_id: id,
    p_changes: { project: r.deleted?.["Project Name"], created_by: r.deleted?.["Created By Name"] },
  });
  await sb.rpc("admin_project_registration_deleted", { p_registration_id: id });
  revalidatePath("/admin/registrations");
  return { ok: true };
}

// ───────── internal users: delete ─────────
export async function deleteUserAction(id: string, withProjects = false): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  if (withProjects) {
    // Remove the Sheet rows first: if the Sheet is unreachable nothing is deleted anywhere.
    const { data, error } = await sb.rpc("admin_user_projects", { p_id: id });
    if (error) return { ok: false, error: code(error.message) };
    for (const r of (data as { registration_id: string }[] | null) ?? []) {
      const d = await callSheets({ action: "delete", id: r.registration_id });
      if (!d.ok && d.error !== "not_found") return { ok: false, error: "sheet_failed" };
    }
  }
  const { error } = await sb.rpc("admin_delete_user", { p_id: id, p_with_projects: withProjects });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function setBroadcastAction(id: string, value: boolean): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_broadcast", { p_id: id, p_value: value });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function deleteProjectAction(projectId: string, alsoSheet: boolean): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  if (alsoSheet) {
    const { data } = await sb.from("project_accounts").select("registration_id").eq("id", projectId).single();
    if (data?.registration_id) {
      const d = await callSheets({ action: "delete", id: data.registration_id });
      if (!d.ok && d.error !== "not_found") return { ok: false, error: "sheet_failed" };
    }
  }
  const { error } = await sb.rpc("admin_delete_project", { p_project: projectId });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

// ───────── project accounts & credential vault ─────────
export async function revealCredentialsAction(projectId: string): Promise<R<{ username: string; password: string; project: string }>> {
  await requireAdmin();
  if (!vaultConfigured()) return { ok: false, error: "vault_not_configured" };
  const sb = await supabaseServer();
  // the audit row is written inside this RPC, in the same call that releases the ciphertext
  const { data, error } = await sb.rpc("admin_get_credentials", { p_project: projectId });
  if (error) return { ok: false, error: code(error.message) };
  try {
    const c = decryptCredentials((data as { ciphertext: string }).ciphertext);
    return { ok: true, username: c.username, password: c.password, project: (data as { project_name: string }).project_name };
  } catch {
    return { ok: false, error: "vault_decrypt" };
  }
}

export async function resetProjectPasswordAction(projectId: string): Promise<R<{ username: string; password: string }>> {
  await requireAdmin();
  if (!vaultConfigured()) return { ok: false, error: "vault_not_configured" };
  const sb = await supabaseServer();
  const { data: pr } = await sb.from("profiles").select("username").eq("id", projectId).eq("role", "project").maybeSingle();
  if (!pr) return { ok: false, error: "not_found" };
  const password = generatePassword();
  const { error } = await sb.rpc("admin_reset_project_password", { p_project: projectId, p_password: password, p_ciphertext: encryptCredentials({ username: pr.username, password }) });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/projects");
  return { ok: true, username: pr.username, password };
}

export async function setProjectStatusAction(id: string, status: "active" | "disabled"): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_project_status", { p_project: id, p_status: status });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/projects");
  return { ok: true };
}

export async function recoverAccountsAction(): Promise<R<{ done: number; failed: number }>> {
  await requireAdmin();
  const sb = await supabaseServer();
  const res = await recoverMissingAccounts(sb);
  revalidatePath("/admin", "layout");
  return { ok: true, done: res.filter((r) => r.ok).length, failed: res.filter((r) => !r.ok).length };
}

// ───────── Startups contacts ─────────
export async function saveContactAction(v: { id?: string; name: string; whatsapp: string; title: string; active: boolean }): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_save_contact", { p_id: v.id ?? null, p_name: v.name, p_whatsapp: v.whatsapp, p_title: v.title, p_active: v.active });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function deleteContactAction(id: string): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_delete_contact", { p_id: id });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/startups");
  return { ok: true };
}

export async function assignContactAction(project: string, contact: string | null): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_assign_contact", { p_project: project, p_contact: contact });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/projects");
  return { ok: true };
}

// ───────── announcements / messages ─────────
export async function publishAction(v: { kind: string; title: string; body: string; audience: "all" | "selected" | "single"; projects: string[]; important: boolean }): Promise<R<{ recipients: number }>> {
  await requireAdmin();
  if (!["announcement", "update", "message", "requirement"].includes(v.kind) || !v.title.trim() || !v.body.trim() || v.title.length > 200 || v.body.length > 5000) return { ok: false, error: "invalid" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_publish", {
    p_kind: v.kind, p_title: v.title, p_body: v.body, p_audience: v.audience, p_projects: v.audience === "all" ? null : v.projects, p_important: v.important,
  });
  if (error) return { ok: false, error: code(error.message) };
  // The message is already saved and visible in each dashboard. Alerts are best-effort and retried by the queue.
  await processTelegramQueue(sb).catch(() => {});
  revalidatePath("/admin/messages");
  return { ok: true, recipients: (data as { recipients: number }).recipients };
}

export async function updateAnnouncementAction(v: { id: string; title: string; body: string; important: boolean }): Promise<R> {
  await requireAdmin();
  if (!v.title.trim() || !v.body.trim() || v.title.length > 200 || v.body.length > 5000) return { ok: false, error: "invalid" };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_update_announcement", { p_id: v.id, p_title: v.title, p_body: v.body, p_important: v.important });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/messages");
  return { ok: true };
}

export async function deleteAnnouncementAction(id: string): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_delete_announcement", { p_id: id });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/messages");
  return { ok: true };
}

export async function retryTelegramAction(deliveryIds: string[]): Promise<R<{ processed: number }>> {
  await requireAdmin();
  const sb = await supabaseServer();
  for (const id of deliveryIds.slice(0, 200)) await sb.rpc("admin_retry_telegram", { p_delivery: id });
  const processed = await processTelegramQueue(sb).catch(() => 0);
  revalidatePath("/admin/messages");
  return { ok: true, processed };
}

export async function processTelegramAction(): Promise<R<{ processed: number }>> {
  await requireAdmin();
  const sb = await supabaseServer();
  const processed = await processTelegramQueue(sb).catch(() => 0);
  revalidatePath("/admin/messages");
  return { ok: true, processed };
}

// ───────── schedule ─────────
export async function saveScheduleAction(v: { id?: string; title: string; details: string; starts: string; ends: string; location: string; projects?: string[] }): Promise<R> {
  await requireAdmin();
  const starts = new Date(v.starts);
  const ends = v.ends ? new Date(v.ends) : null;
  if (!v.title.trim() || Number.isNaN(starts.getTime()) || (ends && Number.isNaN(ends.getTime()))) return { ok: false, error: "invalid" };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_save_schedule", {
    p_id: v.id ?? null, p_title: v.title, p_details: v.details, p_starts: starts.toISOString(), p_ends: ends ? ends.toISOString() : null, p_location: v.location, p_projects: v.projects?.length ? v.projects : null,
  });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/schedule");
  return { ok: true };
}

export async function deleteScheduleAction(id: string): Promise<R> {
  await requireAdmin();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_delete_schedule", { p_id: id });
  if (error) return { ok: false, error: code(error.message) };
  revalidatePath("/admin/schedule");
  return { ok: true };
}
