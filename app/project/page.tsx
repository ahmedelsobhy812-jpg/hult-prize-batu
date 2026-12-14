import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";
import { requireProject } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { fmtDate } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui";
import { TelegramLink } from "./optin";
import { telegramConfigured } from "@/lib/telegram";
import { MessageFeed, type Msg } from "./feed";
import Link from "next/link";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.proj.nav.overview };
}

type Member = Record<string, string>;
type Proj = {
  registration_id: string; project_name: string; username: string; leader_name: string; leader_phone: string | null; created_at: string;
  payload: { description?: string; sdg?: string; experience?: string; members?: Member[] } | null;
  telegram_linked: boolean; telegram_username: string | null; contact: { name: string; whatsapp: string; title: string | null } | null;
  unread_messages: number; unread_notifications: number;
};

export default async function ProjectHome() {
  await requireProject();
  const { t, locale } = await getDict();
  const sb = await supabaseServer();
  const [{ data: pd }, { data: md }] = await Promise.all([sb.rpc("my_project"), sb.rpc("my_messages", { p_kinds: null })]);
  const p = pd as Proj | null;
  if (!p) return null;
  const members = p.payload?.members ?? [];
  const latest = ((md as Msg[] | null) ?? []).slice(0, 3);
  const text = fmt(t.proj.whatsappPrefill, { project: p.project_name, id: p.registration_id });
  const wa = p.contact ? `https://wa.me/${p.contact.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : null;

  const Row = ({ k, v }: { k: string; v?: string | null }) => v ? (
    <div className="py-2.5 flex gap-4 border-t border-line first:border-0"><dt className="w-40 shrink-0 text-[13.5px] text-ink-3">{k}</dt><dd className="min-w-0 break-words text-[14.5px]">{v}</dd></div>
  ) : null;

  return (
    <div className="max-w-5xl">
      <PageHeader title={fmt(t.proj.hello, { name: p.project_name })} lead={t.proj.lead} />
      <div className="mt-4 flex flex-wrap gap-2">
        {p.unread_messages > 0 && <Link href="/project/inbox"><Badge tone="brand" dot>{fmt(t.proj.unread, { n: String(p.unread_messages) })}</Badge></Link>}
      </div>

      <div className="grid lg:grid-cols-2 gap-5 mt-5">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-[17px] font-bold mb-2">{p.project_name}</h2>
          <dl>
            <Row k={t.proj.registrationId} v={p.registration_id} />
            <Row k={t.proj.registeredOn} v={fmtDate(p.created_at, locale)} />
            <Row k={t.proj.description} v={p.payload?.description} />
            <Row k={t.proj.sdg} v={p.payload?.sdg} />
            <Row k={t.proj.experience} v={p.payload?.experience} />
          </dl>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-[17px] font-bold">{t.proj.contactTitle}</h2>
          <p className="text-[13.5px] text-ink-3 mt-1">{t.proj.contactLead}</p>
          {p.contact && wa ? (
            <div className="mt-4 flex flex-col gap-3">
              <div><p className="font-semibold">{p.contact.name}</p>{p.contact.title && <p className="text-[13px] text-ink-3">{p.contact.title}</p>}</div>
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-action text-white font-semibold text-sm px-4 shine self-start">
                <MessageCircle className="size-4" />{t.proj.whatsapp}
              </a>
            </div>
          ) : (
            <p className="mt-4 text-[14px] text-ink-2 leading-6">{t.proj.contactNone}</p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-[17px] font-bold mb-2">{t.proj.team}</h2>
          <ul className="divide-y divide-line">
            {members.map((m, i) => (
              <li key={i} className="py-2.5">
                <p className="font-semibold text-[14.5px]">{`${m.firstName ?? ""} ${m.lastName ?? ""}`.trim()} <span className="text-[12.5px] font-normal text-ink-3">· {i === 0 ? t.proj.leader : t.proj.member}</span></p>
                <p className="text-[13px] text-ink-3" dir="ltr">{[m.email, m.phone].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-col gap-5">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-[17px] font-bold">{t.proj.account}</h2>
            <p className="text-[13.5px] text-ink-3 mt-1 mb-2">{t.proj.accountLead}</p>
            <dl><Row k={t.proj.username} v={p.username} /></dl>
          </section>
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-[17px] font-bold mb-2">{t.proj.optInTitle}</h2>
            <TelegramLink linked={p.telegram_linked} username={p.telegram_username} configured={telegramConfigured()} />
          </section>
        </div>
      </div>

      <h2 className="text-[18px] font-bold mt-8">{t.proj.latest}</h2>
      <MessageFeed items={latest} empty={t.proj.empty.announcements} />
      {latest.length > 0 && <Link className="inline-block mt-3 text-brand font-semibold text-[14px]" href="/project/announcements">{t.proj.all}</Link>}
    </div>
  );
}
