import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.auth.loginTitle };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; as?: string }> }) {
  const sp = await searchParams;
  return <LoginForm variant={sp.as === "team" ? "internal" : "project"} next={sp.next} initialError={sp.error === "google" ? "google" : undefined} />;
}
