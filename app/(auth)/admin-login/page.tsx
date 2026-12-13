import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { LoginForm } from "../login/login-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.auth.adminTitle };
}

export default async function AdminLoginPage() {
  const p = await getProfile();
  if (p?.role === "admin") redirect("/admin");
  return <LoginForm variant="admin" />;
}
