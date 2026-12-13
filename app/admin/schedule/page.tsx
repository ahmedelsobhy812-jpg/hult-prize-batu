import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app-shell";
import { ScheduleTable } from "./schedule-table";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.adm.schedule.title };
}

export default async function SchedulePage() {
  const { t } = await getDict();
  const sb = await supabaseServer();
  const { data } = await sb.from("schedule_items").select("id, title, details, starts_at, ends_at, location").order("starts_at");
  return (
    <div className="max-w-5xl">
      <PageHeader title={t.adm.schedule.title} lead={t.adm.schedule.lead} />
      <ScheduleTable rows={(data ?? []).map((d) => ({ id: d.id, title: d.title, details: d.details ?? "", starts: d.starts_at, ends: d.ends_at ?? "", location: d.location ?? "" }))} />
    </div>
  );
}
