"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Send } from "lucide-react";
import { Button, Notice } from "@/components/ui";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { startTelegramLinkAction, unlinkTelegramAction } from "./actions";

export function TelegramLink({ linked, username, configured }: { linked: boolean; username: string | null; configured: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [waiting, setWaiting] = useState(false);
  const [pending, start] = useTransition();

  // After opening Telegram, poll until the bot has confirmed the link (up to 3 minutes).
  useEffect(() => {
    if (!waiting || linked) return;
    const id = setInterval(() => router.refresh(), 3000);
    const stop = setTimeout(() => setWaiting(false), 180000);
    return () => { clearInterval(id); clearTimeout(stop); };
  }, [waiting, linked, router]);

  useEffect(() => { if (linked) setWaiting(false); }, [linked]);

  if (!configured) return <Notice tone="warn">{t.proj.tgNotConfigured}</Notice>;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[14px] text-ink-2 leading-6">{t.proj.optInBody}</p>
      {linked ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[14px] font-semibold text-ok">{t.proj.tgLinked.replace("{user}", username ? ` (@${username})` : "")}</span>
          <Button size="sm" variant="outline" loading={pending} onClick={() => start(async () => { await unlinkTelegramAction(); router.refresh(); })}>{t.proj.tgUnlink}</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 items-start">
          <Button loading={pending} onClick={() => start(async () => {
            const r = await startTelegramLinkAction();
            if (!r.ok) return toast(r.error === "not_configured" ? t.proj.tgNotConfigured : t.proj.tgFailed, "danger");
            window.open(r.url, "_blank", "noopener,noreferrer");
            setWaiting(true);
          })}><Send className="size-4" />{waiting ? t.proj.tgOpen : t.proj.tgConnect}</Button>
          {waiting && <p className="text-[13px] text-ink-3">{t.proj.tgWaiting}</p>}
        </div>
      )}
    </div>
  );
}
