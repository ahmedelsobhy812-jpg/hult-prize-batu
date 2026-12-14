import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { telegramConfigured } from "@/lib/telegram";
import { PageHeader } from "@/components/app-shell";
import { Notice } from "@/components/ui";
import { MessagesPanel, type Item } from "./messages-panel";
import { deleteAnnouncementAction, processTelegramAction, publishAction, retryTelegramAction, updateAnnouncementAction } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.adm.messages.title };
}

export default async function MessagesPage() {
  const { t } = await getDict();
  const sb = await supabaseServer();
  const [{ data: an }, { data: pm }, { data: wd }, { data: pa }] = await Promise.all([
    sb.from("announcements").select("id, kind, title, body, audience, important, created_at, created_by_name").is("deleted_at", null).order("created_at", { ascending: false }).limit(100),
    sb.from("project_messages").select("id, announcement_id, read_at").limit(10000),
    sb.from("telegram_deliveries").select("id, message_id, status, last_error").limit(10000),
    sb.from("project_accounts").select("id, project_name").order("project_name"),
  ]);
  const msgToAnn = new Map<string, string>();
  const items = new Map<string, Item>();
  for (const a of an ?? []) items.set(a.id as string, { id: a.id, kind: a.kind, title: a.title, body: a.body, audience: a.audience, important: a.important, createdAt: a.created_at, by: a.created_by_name ?? undefined, recipients: 0, read: 0, wa: {}, failedIds: [] });
  for (const m of pm ?? []) {
    msgToAnn.set(m.id as string, m.announcement_id as string);
    const it = items.get(m.announcement_id as string);
    if (it) { it.recipients++; if (m.read_at) it.read++; }
  }
  for (const w of wd ?? []) {
    const it = items.get(msgToAnn.get(w.message_id as string) ?? "");
    if (!it) continue;
    it.wa[w.status as string] = (it.wa[w.status as string] ?? 0) + 1;
    if (w.status === "failed") it.failedIds.push(w.id as string);
  }
  return (
    <div className="max-w-5xl">
      <PageHeader title={t.adm.messages.title} lead={t.adm.messages.lead} />
      {!telegramConfigured() && <Notice tone="warn">{t.adm.messages.waNotConfigured}</Notice>}
      <MessagesPanel
        items={[...items.values()]}
        projects={(pa ?? []).map((p) => ({ id: p.id, name: p.project_name }))}
        actions={{
          publish: publishAction as never,
          update: updateAnnouncementAction as never,
          remove: deleteAnnouncementAction as never,
          retry: retryTelegramAction as never,
          processNow: processTelegramAction as never,
        }}
      />
    </div>
  );
}
