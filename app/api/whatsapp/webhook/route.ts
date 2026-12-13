import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAnon } from "@/lib/whatsapp";

export const runtime = "nodejs";

/** Meta webhook verification handshake. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ok = u.searchParams.get("hub.mode") === "subscribe" && !!process.env.WHATSAPP_VERIFY_TOKEN && u.searchParams.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN;
  return ok ? new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 }) : new Response("forbidden", { status: 403 });
}

/** Delivery receipts (sent / delivered / read / failed) → whatsapp_deliveries. The body is verified with the app secret. */
export async function POST(req: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const worker = process.env.WA_WORKER_SECRET;
  if (!appSecret || !worker) return NextResponse.json({ ok: false }, { status: 503 });
  const raw = await req.text();
  const got = (req.headers.get("x-hub-signature-256") ?? "").replace("sha256=", "");
  const want = createHmac("sha256", appSecret).update(raw).digest("hex");
  if (got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return NextResponse.json({ ok: false }, { status: 401 });

  const sb = supabaseAnon();
  const body = JSON.parse(raw) as { entry?: { changes?: { value?: { statuses?: { id: string; status: string; errors?: { code?: number; title?: string }[] }[] } }[] }[] };
  for (const e of body.entry ?? []) for (const c of e.changes ?? []) for (const s of c.value?.statuses ?? []) {
    await sb.rpc("wa_status", { p_secret: worker, p_provider_id: s.id, p_status: s.status, p_error: s.errors?.[0] ? `${s.errors[0].code} ${s.errors[0].title}` : null });
  }
  return NextResponse.json({ ok: true });
}
