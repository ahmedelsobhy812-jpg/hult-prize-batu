import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isSheetsConfigured } from "@/lib/sheets";
import { RegistrationForm } from "@/components/registration-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.nav.register };
}

export default async function RegisterPage() {
  const p = await requireUser();
  const sb = await supabaseServer();
  const { data: s } = await sb.from("app_settings").select("*").single();
  return (
    <RegistrationForm
      min={s?.min_team_size ?? 2}
      max={s?.max_team_size ?? 5}
      formOpen={!!s?.registration_open}
      canRegister={p.can_register}
      configured={isSheetsConfigured()}
      isAdmin={p.role === "admin"}
    />
  );
}
