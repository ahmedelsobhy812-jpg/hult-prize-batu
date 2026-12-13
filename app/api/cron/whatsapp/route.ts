import { NextResponse } from "next/server";
import { processWhatsappQueue, supabaseAnon } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Drains due WhatsApp alerts (first sends + retries). Called by Vercel Cron or pg_cron with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 });
  const processed = await processWhatsappQueue(supabaseAnon(), 50);
  return NextResponse.json({ ok: true, processed });
}
