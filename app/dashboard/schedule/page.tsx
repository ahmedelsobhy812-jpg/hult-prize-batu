import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { requireUser } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app-shell";
import { Notice } from "@/components/ui";
import { ScheduleTable } from "@/app/admin/schedule/schedule-table";
import { deleteMyScheduleAction, saveMyScheduleAction } from "../publish/actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.pub.scheduleTitle };
}

type S = { id: string; title: string; details: string | null; starts_at: string; ends_at: string | null; location: string | null; project_ids: string[] | null };

export default async function MySchedulePage() {
  const { t } = await getDict();
  const me = await requireUser();
  const sb = await supabaseServer();
  const [{ data: pr }, { data: sc }] = await Promise.all([sb.rpc("my_projects"), sb.rpc("my_schedule_items")]);
  const projects = ((pr ?? []) as { id: string; name: string }[]).map((p) => ({ id: p.id, name: p.name }));
  const rows = ((sc ?? []) as S[]).map((d) => ({ id: d.id, title: d.title, details: d.details ?? "", starts: d.starts_at, ends: d.ends_at ?? "", location: d.location ?? "", projectIds: d.project_ids }));
  return (
    <div className="max-w-5xl">
      <PageHeader title={t.pub.scheduleTitle} lead={t.pub.scheduleLead} />
      {projects.length === 0 && <Notice tone="warn">{t.pub.noProjects}</Notice>}
      <ScheduleTable
        rows={rows}
        projects={projects}
        canAll={me.role === "admin" || me.can_broadcast}
        actions={{ save: saveMyScheduleAction as never, remove: deleteMyScheduleAction as never }}
      />
    </div>
  );
}
