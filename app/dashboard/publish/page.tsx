import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { requireUser } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app-shell";
import { Notice } from "@/components/ui";
import { MessagesPanel, type Item } from "@/app/admin/messages/messages-panel";
import { deleteMineAction, publishMineAction, updateMineAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.pub.title };
}

type Mine = { id: string; kind: string; title: string; body: string; audience: string; important: boolean; created_at: string; recipients: number; read: number; tg: Record<string, number> };

export default async function PublishPage() {
  const { t } = await getDict();
  const me = await requireUser();
  const sb = await supabaseServer();
  const [{ data: pr }, { data: pub }] = await Promise.all([sb.rpc("my_projects"), sb.rpc("my_published")]);
  const projects = ((pr ?? []) as { id: string; name: string }[]).map((p) => ({ id: p.id, name: p.name }));
  const items: Item[] = ((pub ?? []) as Mine[]).map((a) => ({
    id: a.id, kind: a.kind, title: a.title, body: a.body, audience: a.audience, important: a.important, createdAt: a.created_at,
    recipients: Number(a.recipients), read: Number(a.read), wa: a.tg ?? {}, failedIds: [],
  }));
  const canBroadcast = me.role === "admin" || me.can_broadcast;
  return (
    <div className="max-w-5xl">
      <PageHeader title={t.pub.title} lead={t.pub.lead} />
      {projects.length === 0 && <Notice tone="warn">{t.pub.noProjects}</Notice>}
      {!canBroadcast && projects.length > 0 && <Notice>{t.pub.broadcastNote}</Notice>}
      <MessagesPanel
        mode="internal"
        canBroadcast={canBroadcast}
        items={items}
        projects={projects}
        actions={{ publish: publishMineAction as never, update: updateMineAction as never, remove: deleteMineAction as never }}
      />
    </div>
  );
}
