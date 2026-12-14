import type { Metadata } from "next";
import { fullName } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { vaultConfigured } from "@/lib/vault";
import { PageHeader } from "@/components/app-shell";
import { Notice } from "@/components/ui";
import { ProjectsTable, type ProjectRow } from "./projects-table";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.adm.projects.title };
}

export default async function ProjectsPage() {
  const { t } = await getDict();
  const sb = await supabaseServer();
  const [{ data: pa }, { data: pr }, { data: ct }, { data: as }, { data: miss }] = await Promise.all([
    sb.from("project_accounts").select("id, registration_id, project_name, leader_name, leader_phone, created_by, created_at, telegram_chat_id").order("created_at", { ascending: false }),
    sb.from("profiles").select("id, username, status, first_name, last_name"),
    sb.from("startups_contacts").select("id, name, active").order("name"),
    sb.from("project_assignments").select("project_id, contact_id"),
    sb.rpc("missing_project_accounts"),
  ]);
  const prof = new Map((pr ?? []).map((p) => [p.id as string, p]));
  const assigned = new Map((as ?? []).map((a) => [a.project_id as string, a.contact_id as string]));
  const rows: ProjectRow[] = (pa ?? []).map((p) => {
    const me = prof.get(p.id as string);
    const by = p.created_by ? prof.get(p.created_by as string) : null;
    return {
      id: p.id, registrationId: p.registration_id, project: p.project_name, leader: p.leader_name, phone: p.leader_phone,
      username: me?.username ?? "", status: me?.status ?? "disabled", createdAt: p.created_at, telegram: !!p.telegram_chat_id,
      by: by ? fullName(by as never) : "-", contact: assigned.get(p.id as string) ?? "",
    };
  });
  return (
    <div className="max-w-7xl">
      <PageHeader title={t.adm.projects.title} lead={t.adm.projects.lead} />
      {!vaultConfigured() && <Notice tone="warn">{t.adm.projects.vaultMissing}</Notice>}
      <ProjectsTable rows={rows} contacts={(ct ?? []).map((c) => ({ id: c.id, name: c.name, active: c.active }))} missing={(miss as unknown[] | null)?.length ?? 0} />
    </div>
  );
}
