"use server";

import { revalidatePath } from "next/cache";
import { requireProject } from "@/lib/auth";
import { telegramConfigured } from "@/lib/telegram";
import { supabaseServer } from "@/lib/supabase/server";

export async function markReadAction(ids: string[]) {
  await requireProject();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("mark_messages_read", { p_ids: ids.slice(0, 200) });
  revalidatePath("/project", "layout");
  return { ok: !error };
}

export async function markNotificationsReadAction() {
  await requireProject();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("mark_notifications_read");
  revalidatePath("/project", "layout");
  return { ok: !error };
}

/** Returns a one-time t.me deep link. The token is stored hashed, expires in 30 minutes and is consumed when the bot receives /start. */
export async function startTelegramLinkAction(): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  await requireProject();
  if (!telegramConfigured()) return { ok: false, error: "not_configured" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_telegram_link");
  if (error || typeof data !== "string") return { ok: false, error: "generic" };
  return { ok: true, url: `https://t.me/${process.env.TELEGRAM_BOT_USERNAME}?start=${data}` };
}

export async function unlinkTelegramAction() {
  await requireProject();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("unlink_my_telegram");
  revalidatePath("/project", "layout");
  return { ok: !error };
}
