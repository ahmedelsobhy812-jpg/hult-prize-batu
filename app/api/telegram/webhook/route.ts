import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendTelegram, supabaseAnon, telegramConfigured } from "@/lib/telegram";

export const runtime = "nodejs";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const T = {
  linked: (p: string) => `✅ تم ربط مشروع <b>${p}</b>. هتوصلك هنا تنبيهات الإعلانات والرسائل الجديدة.\nالنص الكامل بيفضل في لوحة المشروع.\n\n✅ Linked <b>${p}</b>. You'll get new announcements here. The full text stays in your project dashboard.`,
  bad: "⚠️ الرابط منتهي أو غير صحيح. افتح لوحة المشروع واضغط «ربط تليجرام» تاني.\n\n⚠️ This link is invalid or expired. Open your project dashboard and press “Connect Telegram” again.",
  stopped: "تم إيقاف التنبيهات. تقدر تربطها تاني من لوحة المشروع.\n\nAlerts stopped. You can link again from your project dashboard.",
  help: "ده بوت تنبيهات هالت برايز BATU. للربط افتح لوحة مشروعك واضغط «ربط تليجرام».\n\nThis is the Hult Prize BATU alerts bot. To link, open your project dashboard and press “Connect Telegram”.",
};

/** Telegram → us. Authenticated by the secret token set with setWebhook; only /start <token> and /stop are handled. */
export async function POST(req: Request) {
  if (!telegramConfigured()) return NextResponse.json({ ok: false }, { status: 503 });
  const got = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!same(got, process.env.TELEGRAM_WEBHOOK_SECRET!)) return NextResponse.json({ ok: false }, { status: 401 });

  const update = (await req.json().catch(() => null)) as { message?: { text?: string; chat?: { id: number; type: string }; from?: { username?: string } } } | null;
  const m = update?.message;
  if (!m?.text || !m.chat || m.chat.type !== "private") return NextResponse.json({ ok: true });

  const chat = String(m.chat.id);
  const secret = process.env.TELEGRAM_WORKER_SECRET!;
  const sb = supabaseAnon();
  const [cmd, arg] = m.text.trim().split(/\s+/, 2);

  try {
    if (cmd.startsWith("/start") && arg && /^[A-Za-z0-9_-]{16,64}$/.test(arg)) {
      const { data } = await sb.rpc("tg_link", { p_secret: secret, p_token: arg, p_chat: chat, p_username: m.from?.username ?? "" });
      const name = typeof data === "string" ? data.replace(/&/g, "&amp;").replace(/</g, "&lt;") : null;
      await sendTelegram(chat, name ? T.linked(name) : T.bad);
    } else if (cmd.startsWith("/stop")) {
      await sb.rpc("tg_unlink_chat", { p_secret: secret, p_chat: chat });
      await sendTelegram(chat, T.stopped);
    } else {
      await sendTelegram(chat, T.help);
    }
  } catch {}
  return NextResponse.json({ ok: true });
}
