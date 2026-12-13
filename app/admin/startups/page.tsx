import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app-shell";
import { ContactsTable } from "./contacts-table";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.adm.startups.title };
}

export default async function StartupsPage() {
  const { t } = await getDict();
  const sb = await supabaseServer();
  const [{ data: ct }, { data: as }] = await Promise.all([
    sb.from("startups_contacts").select("id, name, whatsapp, role_title, active").order("name"),
    sb.from("project_assignments").select("contact_id"),
  ]);
  const count = new Map<string, number>();
  for (const a of as ?? []) count.set(a.contact_id as string, (count.get(a.contact_id as string) ?? 0) + 1);
  return (
    <div className="max-w-5xl">
      <PageHeader title={t.adm.startups.title} lead={t.adm.startups.lead} />
      <ContactsTable rows={(ct ?? []).map((c) => ({ id: c.id, name: c.name, whatsapp: c.whatsapp, title: c.role_title ?? "", active: c.active, projects: count.get(c.id as string) ?? 0 }))} />
    </div>
  );
}
