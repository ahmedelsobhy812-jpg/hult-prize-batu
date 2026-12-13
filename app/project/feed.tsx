"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CheckCheck } from "lucide-react";
import { Badge, Button, Notice } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { fmtDateTime } from "@/lib/format";
import { markNotificationsReadAction, markReadAction } from "./actions";

export type Msg = { id: string; kind: string; title: string; body: string; important: boolean; created_at: string; updated_at: string; read_at: string | null };
export type Notif = { id: string; title: string; message_id: string | null; kind: string | null; read_at: string | null; created_at: string };

export function MessageFeed({ items, empty, note }: { items: Msg[]; empty: string; note?: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const unread = items.filter((m) => !m.read_at);
  const mark = (ids: string[]) => start(async () => { await markReadAction(ids); router.refresh(); });
  return (
    <div className="mt-4">
      {note && <Notice tone="brand">{t.proj.replyNote}</Notice>}
      {unread.length > 0 && (
        <div className="flex items-center gap-3 my-3">
          <Badge tone="brand">{fmt(t.proj.unread, { n: String(unread.length) })}</Badge>
          <Button size="sm" variant="outline" loading={pending} onClick={() => mark(unread.map((m) => m.id))}><CheckCheck className="size-4" />{t.proj.markAll}</Button>
        </div>
      )}
      {items.length === 0 ? (
        <p className="py-10 text-ink-2">{empty}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {items.map((m) => (
            <li key={m.id} className={`rounded-2xl border bg-surface p-5 ${m.read_at ? "border-line" : "border-brand/60"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={m.important ? "warn" : "neutral"}>{m.important ? t.proj.important : t.proj.kind[m.kind as keyof typeof t.proj.kind] ?? m.kind}</Badge>
                {!m.read_at && <Badge tone="brand" dot>{t.proj.unread.replace("{n}", "1")}</Badge>}
                <span className="text-[12.5px] text-ink-3 ms-auto">{fmtDateTime(m.created_at, locale)}{m.updated_at !== m.created_at && ` · ${t.proj.edited}`}</span>
              </div>
              <h3 className="mt-2 text-[17px] font-bold">{m.title}</h3>
              <p className="mt-1.5 text-[14.5px] text-ink-2 leading-7 whitespace-pre-line">{m.body}</p>
              {!m.read_at && <div className="mt-3"><Button size="sm" variant="ghost" onClick={() => mark([m.id])}>{t.proj.markRead}</Button></div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NotificationList({ items }: { items: Notif[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const unread = items.some((n) => !n.read_at);
  return (
    <div className="mt-4">
      {unread && <Button size="sm" variant="outline" loading={pending} onClick={() => start(async () => { await markNotificationsReadAction(); router.refresh(); })}><CheckCheck className="size-4" />{t.proj.markAll}</Button>}
      {items.length === 0 ? (
        <p className="py-10 text-ink-2">{t.proj.empty.notifications}</p>
      ) : (
        <ul className="mt-3 border-y border-line divide-y divide-line">
          {items.map((n) => (
            <li key={n.id} className="py-3.5 px-1 flex items-center gap-3">
              <span className={`size-2 rounded-full shrink-0 ${n.read_at ? "bg-line-strong" : "bg-brand"}`} aria-hidden />
              <span className="flex-1 min-w-0 truncate">{n.title}</span>
              <span className="text-[12.5px] text-ink-3 whitespace-nowrap">{fmtDateTime(n.created_at, locale)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
