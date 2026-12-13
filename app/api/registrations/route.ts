import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseServer } from "@/lib/supabase/server";
import { registrationShape, validateRegistration } from "@/lib/form/schema";
import { callSheets, toSheetFields } from "@/lib/sheets";
import { provisionProjectAccount, storePayload } from "@/lib/projects";
import { decryptCredentials } from "@/lib/vault";

export const runtime = "nodejs";
export const maxDuration = 60;

const body = z.object({ key: z.string().uuid(), data: registrationShape });

type BeginResult = {
  status: "pending" | "succeeded" | "failed";
  registration_id: string | null;
  created_by: string;
  created_by_name: string;
  created_by_role: string;
  min_team_size: number;
  max_team_size: number;
};

const KNOWN = ["form_closed", "no_permission", "account_inactive", "not_authenticated", "forbidden"];

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
  const { key, data } = parsed.data;

  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ ok: false, error: "not_authenticated" }, { status: 401 });

  const begin = await supabase.rpc("begin_submission", { p_key: key, p_project: data.projectName });
  if (begin.error) {
    const code = KNOWN.find((k) => begin.error.message.includes(k)) ?? "generic";
    return NextResponse.json({ ok: false, error: code }, { status: code === "generic" ? 500 : 403 });
  }
  const b = begin.data as BeginResult;
  if (b.status === "succeeded") {
    // retry of an already-confirmed registration: never a second Sheet row, never a second account.
    const prior = await existingOrRecovered(supabase, key, b.registration_id!, data);
    return NextResponse.json({ ok: true, registrationId: b.registration_id, duplicate: true, ...prior });
  }

  const errors = validateRegistration(data, b.min_team_size, b.max_team_size);
  if (Object.keys(errors).length) {
    await supabase.rpc("finish_submission", { p_key: key, p_registration_id: null, p_row: null, p_receipt: null, p_error: "validation" });
    return NextResponse.json({ ok: false, error: "validation", fields: errors }, { status: 422 });
  }

  const res = await callSheets<{ registrationId: string; row: number; receipt: string; duplicate: boolean }>({
    action: "append",
    requestId: key,
    meta: { userId: b.created_by, name: b.created_by_name, role: b.created_by_role },
    fields: toSheetFields(data),
  });

  if (!res.ok) {
    await supabase.rpc("finish_submission", { p_key: key, p_registration_id: null, p_row: null, p_receipt: null, p_error: res.error });
    const error = res.error === "not_configured" ? "not_configured" : "sheet";
    return NextResponse.json({ ok: false, error }, { status: 502 });
  }

  const fin = await supabase.rpc("finish_submission", {
    p_key: key, p_registration_id: res.registrationId, p_row: res.row, p_receipt: res.receipt, p_error: null,
  });
  if (fin.error) return NextResponse.json({ ok: false, error: "sheet" }, { status: 502 });

  // Sheet confirmed → NOW (and only now) create the project account. If this fails the registration still stands;
  // the account is recovered later (dashboard banner / admin "recover" button) without touching the Sheet again.
  await storePayload(supabase, key, data).catch(() => {});
  const acct = await provisionProjectAccount(supabase, key, res.registrationId, data);
  if (acct.ok && acct.username) {
    return NextResponse.json({ ok: true, registrationId: res.registrationId, duplicate: res.duplicate, credentials: { username: acct.username, password: acct.password } });
  }
  return NextResponse.json({ ok: true, registrationId: res.registrationId, duplicate: res.duplicate, accountPending: !acct.ok, accountError: acct.ok ? undefined : acct.error });
}

async function existingOrRecovered(supabase: Awaited<ReturnType<typeof supabaseServer>>, key: string, registrationId: string, data: z.infer<typeof registrationShape>) {
  const latest = await supabase.rpc("my_latest_credentials");
  const row = latest.data as { ciphertext: string; registration_id: string } | null;
  if (row && row.registration_id === registrationId) {
    try {
      const c = decryptCredentials(row.ciphertext);
      return { credentials: { username: c.username, password: c.password } };
    } catch {}
  }
  const stored = await supabase.rpc("submission_payload", { p_key: key });
  const acct = await provisionProjectAccount(supabase, key, registrationId, (stored.data as Record<string, unknown> | null) ?? data);
  if (acct.ok && acct.username) return { credentials: { username: acct.username, password: acct.password } };
  return acct.ok ? {} : { accountPending: true, accountError: acct.error };
}
