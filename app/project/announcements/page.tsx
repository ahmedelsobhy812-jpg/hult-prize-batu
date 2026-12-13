import type { Metadata } from "next";
import { requireProject } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app-shell";
import { MessageFeed, type Msg } from "../feed";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.proj.nav.announcements };
}

export default async function Page() {
  await requireProject();
  const { t } = await getDict();
  const sb = await supabaseServer();
  const { data } = await sb.rpc("my_messages", { p_kinds: ["announcement","update"] });
  return (
    <div className="max-w-3xl">
      <PageHeader title={t.proj.nav.announcements} lead={t.proj.announcementsLead} />
      <MessageFeed items={(data as Msg[] | null) ?? []} empty={t.proj.empty.announcements} />
    </div>
  );
}
