import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./supabase/env";

/** Server-only Supabase client with no user session (the bot worker authenticates with TELEGRAM_WORKER_SECRET). */
export const supabaseAnon = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

export function telegramConfigured() {
  const e = process.env;
  return Boolean(e.TELEGRAM_BOT_TOKEN && e.TELEGRAM_BOT_USERNAME && e.TELEGRAM_WORKER_SECRET && e.TELEGRAM_WEBHOOK_SECRET);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const api = (method: string) => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`;

export async function sendTelegram(chatId: string, html: string) {
  const res = await fetch(api("sendMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: "HTML", disable_web_page_preview: true }),
    signal: AbortSignal.timeout(15000),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: { message_id: number }; description?: string; error_code?: number };
  return { res, json };
}

type Claimed = { id: string; chat_id: string | null; project_name: string; title: string; body: string; attempts: number };

/**
 * Drains due alerts from the DB queue and sends them from the Telegram bot.
 * The message is already saved on the website before this runs, so a failure here never loses content.
 * Temporary failures are retried by the queue (1, 5, 15, 60 minutes, then marked failed).
 * "Bot was blocked" / "chat not found" are permanent: the project is unlinked until it links again.
 */
export async function processTelegramQueue(sb: SupabaseClient, limit = 20): Promise<number> {
  if (!telegramConfigured()) return 0;
  const secret = process.env.TELEGRAM_WORKER_SECRET!;
  const { data, error } = await sb.rpc("tg_claim_due", { p_secret: secret, p_limit: limit });
  if (error || !data) return 0;
  const rows = data as Claimed[];
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");

  for (const r of rows) {
    if (!r.chat_id) {
      await sb.rpc("tg_report", { p_secret: secret, p_id: r.id, p_ok: false, p_provider_id: null, p_error: "not_linked", p_permanent: true });
      continue;
    }
    const body = r.body.length > 700 ? `${r.body.slice(0, 700)}…` : r.body;
    const html = `📢 <b>${esc(r.title)}</b>\n<i>${esc(r.project_name)}</i>\n\n${esc(body)}${site ? `\n\n<a href="${site}/project/inbox">${site.replace(/^https?:\/\//, "")}/project</a>` : ""}`;
    try {
      const { res, json } = await sendTelegram(r.chat_id, html);
      if (res.ok && json.ok && json.result) {
        await sb.rpc("tg_report", { p_secret: secret, p_id: r.id, p_ok: true, p_provider_id: String(json.result.message_id), p_error: null, p_permanent: false });
      } else {
        const code = json.error_code ?? res.status;
        const temporary = code === 429 || code >= 500;
        await sb.rpc("tg_report", { p_secret: secret, p_id: r.id, p_ok: false, p_provider_id: null, p_error: `${code} ${json.description ?? ""}`.slice(0, 300), p_permanent: !temporary });
      }
    } catch (e) {
      await sb.rpc("tg_report", { p_secret: secret, p_id: r.id, p_ok: false, p_provider_id: null, p_error: e instanceof Error ? e.name : "network", p_permanent: false });
    }
  }
  return rows.length;
}
