import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";

export type Role = "admin" | "head" | "vice_head" | "project";
export type Profile = {
  id: string;
  first_name: string;
  last_name: string;
  username: string;
  email: string;
  role: Role;
  status: "pending" | "active" | "disabled";
  can_register: boolean;
  can_broadcast: boolean;
  onboarded: boolean;
  locale: "ar" | "en";
  last_login_at: string | null;
  last_seen_at: string | null;
  whatsapp_phone: string | null;
  created_at: string;
};

export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", auth.user.id).single();
  return (data as Profile) ?? null;
});

export async function requireUser() {
  const p = await getProfile();
  if (!p) redirect("/login?as=team");
  if (!p.onboarded) redirect("/onboarding");
  return p;
}

/** Project accounts only. Anyone else is sent to their own area. */
export async function requireProject() {
  const p = await getProfile();
  if (!p) redirect("/login");
  if (p.role === "admin") redirect("/admin");
  if (p.role !== "project") redirect("/dashboard");
  return p;
}

export async function requireAdmin() {
  const p = await requireUser();
  if (p.role === "project") redirect("/project");
  if (p.role !== "admin" || p.status !== "active") redirect("/dashboard");
  return p;
}

export function fullName(p: Pick<Profile, "first_name" | "last_name" | "username">) {
  const n = `${p.first_name} ${p.last_name}`.trim();
  return n || p.username;
}
