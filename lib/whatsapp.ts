import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { normalizePhone } from "./form/schema";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./supabase/env";

/** Server-only Supabase client with no user session (used by the worker, which authenticates with WA_WORKER_SECRET). */
export const supabaseAnon = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

export function whatsappConfigured() {
  const e = process.env;
  return Boolean(e.WHATSAPP_TOKEN && e.WHATSAPP_PHONE_NUMBER_ID && e.WHATSAPP_TEMPLATE_NAME && e.WA_WORKER_SECRET);
}

const TEMPORARY_CODES = new Set([130429, 131000, 131016, 133004, 133016, 80007]);
const clean = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n) || "-";

type Claimed = { id: string; to_phone: string | null; project_name: string; title: string; attempts: number };

/**
 * Official WhatsApp Business Cloud API, template messages from the system-owned number.
 * The website message is already saved before any of this runs: a failure here never loses content.
 * Failed sends are retried by the DB queue (1, 5, 15, 60 minutes, then marked failed).
 */
export async function processWhatsappQueue(sb: SupabaseClient, limit = 20): Promise<number> {
  if (!whatsappConfigured()) return 0;
  const secret = process.env.WA_WORKER_SECRET!;
  const { data, error } = await sb.rpc("wa_claim_due", { p_secret: secret, p_limit: limit });
  if (error || !data) return 0;
  const rows = data as Claimed[];
  const version = process.env.WHATSAPP_API_VERSION || "v21.0";
  const url = `https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

  for (const r of rows) {
    const phone = r.to_phone ? normalizePhone(r.to_phone) : null;
    if (!phone) {
      await sb.rpc("wa_report", { p_secret: secret, p_id: r.id, p_ok: false, p_provider_id: null, p_error: "invalid_phone", p_permanent: true });
      continue;
    }
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: phone.replace("+", ""),
          type: "template",
          template: {
            name: process.env.WHATSAPP_TEMPLATE_NAME,
            language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "ar" },
            components: [{ type: "body", parameters: [{ type: "text", text: clean(r.project_name, 60) }, { type: "text", text: clean(r.title, 80) }] }],
          },
        }),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { code?: number; message?: string } };
      if (res.ok && json.messages?.[0]?.id) {
        await sb.rpc("wa_report", { p_secret: secret, p_id: r.id, p_ok: true, p_provider_id: json.messages[0].id, p_error: null, p_permanent: false });
      } else {
        const c = json.error?.code ?? 0;
        const temporary = res.status >= 500 || res.status === 429 || TEMPORARY_CODES.has(c);
        await sb.rpc("wa_report", {
          p_secret: secret, p_id: r.id, p_ok: false, p_provider_id: null,
          p_error: `${res.status} ${c} ${json.error?.message ?? ""}`.slice(0, 300), p_permanent: !temporary,
        });
      }
    } catch (e) {
      await sb.rpc("wa_report", { p_secret: secret, p_id: r.id, p_ok: false, p_provider_id: null, p_error: e instanceof Error ? e.name : "network", p_permanent: false });
    }
  }
  return rows.length;
}
