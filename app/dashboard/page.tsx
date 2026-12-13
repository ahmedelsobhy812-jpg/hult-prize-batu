import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { UserDashboard } from "./user-dashboard";
import { CredentialsCard } from "./credentials-card";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.nav.dashboard };
}

export default async function DashboardPage() {
  const p = await requireUser();
  const sb = await supabaseServer();
  const { data: s } = await sb.from("app_settings").select("registration_open").single();
  return (
    <div className="max-w-5xl">
      <UserDashboard firstName={p.first_name || p.username} formOpen={!!s?.registration_open} canRegister={p.can_register} />
      <CredentialsCard />
    </div>
  );
}
