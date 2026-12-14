import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app-shell";
import { ScheduleTable } from "./schedule-table";
import { deleteScheduleAction, saveScheduleAction } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.adm.schedule.title };
}

export default async function SchedulePage() {
  const { t } = await getDict();
  const sb = await supabaseServer();
  const { data: pa } = await sb.from("project_accounts").select("id, project_name").order("project_name");
  const { data } = await sb.from("schedule_items").select("id, title, details, starts_at, ends_at, location, project_ids").order("starts_at");
  return (
    <div className="max-w-5xl">
      <PageHeader title={t.adm.schedule.title} lead={t.adm.schedule.lead} />
      <ScheduleTable rows={(data ?? []).map((d) => ({ id: d.id, title: d.title, details: d.details ?? "", starts: d.starts_at, ends: d.ends_at ?? "", location: d.location ?? "", projectIds: d.project_ids ?? null }))}
        projects={(pa ?? []).map((p) => ({ id: p.id, name: p.project_name }))}
        actions={{ save: saveScheduleAction as never, remove: deleteScheduleAction as never }}
      />
    </div>
  );
}
