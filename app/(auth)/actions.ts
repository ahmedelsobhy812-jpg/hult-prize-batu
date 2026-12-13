"use server";

import { cookies, headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { REMEMBER_COOKIE } from "@/lib/supabase/env";

type Result = { ok: true; redirect?: string; status?: string; name?: string } | { ok: false; error: string };

const CODES = [
  "too_many_attempts", "username_taken", "email_taken", "invalid_email", "invalid_username",
  "weak_password", "name_required", "rate_limited",
];

function code(message: string | undefined) {
  return CODES.find((c) => message?.includes(c)) ?? "generic";
}

async function origin() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "https";
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return process.env.NEXT_PUBLIC_SITE_URL || `${proto}://${host}`;
}

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;
}

async function doLogin(identifier: string, password: string, remember: boolean, next: string | undefined, portal: "internal" | "admin" | "project"): Promise<Result> {
  if (!identifier.trim() || !password) return { ok: false, error: "invalid" };
  const store = await cookies();
  store.set(REMEMBER_COOKIE, remember ? "1" : "0", { path: "/", sameSite: "lax", httpOnly: false, secure: process.env.NODE_ENV === "production", ...(remember ? { maxAge: 60 * 60 * 24 * 400 } : {}) });

  const supabase = await supabaseServer(remember);
  const { data: email, error } = await supabase.rpc("resolve_login", { p_identifier: identifier, p_password: password });
  if (error) return { ok: false, error: code(error.message) };
  if (!email) return { ok: false, error: "invalid" };

  const signIn = await supabase.auth.signInWithPassword({ email, password });
  if (signIn.error || !signIn.data.user) return { ok: false, error: "invalid" };

  const { data: p } = await supabase.from("profiles").select("role, first_name, username").eq("id", signIn.data.user.id).single();
  const allowed = portal === "admin" ? ["admin"] : portal === "project" ? ["project"] : ["head", "vice_head"];
  if (!p || !allowed.includes(p.role)) {
    await supabase.auth.signOut();
    return { ok: false, error: portal === "admin" ? "not_admin" : "wrong_portal" };
  }
  await supabase.rpc("touch_login");
  if (p.role === "admin") await supabase.rpc("admin_audit", { p_action: "admin.login", p_target_type: "admin", p_target_id: signIn.data.user.id, p_changes: {} });
  const home = p.role === "admin" ? "/admin" : p.role === "project" ? "/project" : "/dashboard";
  const target = safeNext(next);
  const okTarget = target && ((p.role === "admin" && target.startsWith("/admin")) || (p.role === "project" && target.startsWith("/project")) || (!["admin", "project"].includes(p.role) && target.startsWith("/dashboard")));
  return { ok: true, name: p.first_name || p.username || "", redirect: okTarget ? target : home };
}

export async function loginAction(identifier: string, password: string, remember: boolean, next?: string): Promise<Result> {
  return doLogin(identifier, password, remember, next, "internal");
}

export async function adminLoginAction(identifier: string, password: string, remember: boolean): Promise<Result> {
  return doLogin(identifier, password, remember, "/admin", "admin");
}

export async function projectLoginAction(identifier: string, password: string, remember: boolean): Promise<Result> {
  return doLogin(identifier, password, remember, "/project", "project");
}

export async function signupAction(input: { first: string; last: string; email: string; username: string; password: string }): Promise<Result> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("register_account", {
    p_first: input.first, p_last: input.last, p_email: input.email.trim(), p_username: input.username.trim(), p_password: input.password,
  });
  if (error) return { ok: false, error: code(error.message) };
  if (data === "active") {
    const res = await loginAction(input.username, input.password, true);
    if (res.ok) return { ok: true, status: "active", redirect: res.redirect };
  }
  return { ok: true, status: String(data) };
}

export async function forgotAction(email: string): Promise<Result> {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return { ok: false, error: "invalid_email" };
  const supabase = await supabaseServer();
  await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${await origin()}/auth/callback?next=/reset-password` });
  return { ok: true };
}

export async function resetAction(password: string): Promise<Result> {
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return { ok: false, error: "weak_password" };
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: "expired" };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, error: error.message.includes("different") ? "same_password" : "generic" };
  return { ok: true };
}

export async function onboardingAction(username: string, first: string, last: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("complete_onboarding", { p_username: username.trim(), p_first: first, p_last: last });
  if (error) return { ok: false, error: code(error.message) };
  return { ok: true, redirect: "/dashboard" };
}

export async function logoutAction() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (auth.user) {
    const { data: me } = await supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
    if (me?.role === "admin") await supabase.rpc("admin_audit", { p_action: "admin.logout", p_target_type: "admin", p_target_id: auth.user.id, p_changes: {} });
  }
  await supabase.rpc("log_event", { p_type: "logout", p_meta: {} });
  await supabase.auth.signOut();
  return { ok: true as const };
}
