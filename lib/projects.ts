
import "server-only";
import { createHmac, randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callSheets, type SheetRecord } from "./sheets";
import { encryptCredentials, vaultConfigured } from "./vault";

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";

/** Generates exactly 8 characters, containing letters and digits. */
export function generatePassword() {
  const pick = (set: string) => set[randomInt(set.length)];

  const chars = [
    pick(ALPHA),
    pick(DIGITS),
    ...Array.from({ length: 6 }, () => pick(ALPHA + DIGITS)),
  ];

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

export function usernameFor(projectName: string, registrationId: string, attempt = 0) {
  const slug = projectName.normalize("NFKD").replace(/[^A-Za-z0-9]/g, "").toLowerCase().slice(0, 12) || "team";
  const num = (registrationId.match(/\d+/g)?.join("") ?? "").slice(-6) || String(randomInt(100000, 999999));
  const extra = attempt ? `_${randomInt(10, 99)}` : "";
  return `${slug}_${num}${extra}`.slice(0, 24);
}

const sign = (msg: string) => createHmac("sha256", process.env.SHEETS_HMAC_SECRET ?? "").update(msg).digest("hex");

export type Provision =
  | { ok: true; username: string; password: string; existing?: false }
  | { ok: true; existing: true; username?: undefined; password?: undefined }
  | { ok: false; error: string };

/**
 * Runs ONLY after the Sheet confirmed the registration (the RPC itself re-checks status = succeeded + receipt).
 * Credentials are generated here, encrypted with the vault key, and written atomically with the account.
 */
export async function provisionProjectAccount(
  sb: SupabaseClient, key: string, registrationId: string, payload: Record<string, unknown>,
): Promise<Provision> {
  if (!vaultConfigured()) return { ok: false, error: "vault_not_configured" };
  if (!process.env.SHEETS_HMAC_SECRET) return { ok: false, error: "not_configured" };
  const name = String(payload.projectName ?? "");
  const payloadText = JSON.stringify(payload);

  for (let attempt = 0; attempt < 5; attempt++) {
    const username = usernameFor(name, registrationId, attempt);
    const password = generatePassword();
    const ciphertext = encryptCredentials({ username, password });
    const sig = sign([key, username, password, ciphertext, payloadText].join("|"));

    const { data, error } = await sb.rpc("create_project_account", {
      p_key: key,
      p_username: username,
      p_password: password,
      p_ciphertext: ciphertext,
      p_payload: payloadText,
      p_sig: sig,
    });

    if (!error) {
      if ((data as { existing?: boolean }).existing) {
        return { ok: true, existing: true };
      }
      return { ok: true, username, password };
    }

    if (error.message.includes("username_taken")) continue;

    return {
      ok: false,
      error: error.message.match(/not_confirmed|invalid_signature|forbidden|weak_password/)?.[0] ?? "account_failed",
    };
  }

  return { ok: false, error: "username_taken" };
}

export async function storePayload(
  sb: SupabaseClient,
  key: string,
  payload: Record<string, unknown>,
) {
  const text = JSON.stringify(payload);
  await sb.rpc("save_submission_payload", {
    p_key: key,
    p_payload: text,
    p_sig: sign(`${key}|${text}`),
  });
}

/** Rebuilds the parts of the payload the dashboard and Telegram need from a Sheet row (recovery path). */
export function payloadFromRecord(r: SheetRecord) {
  const members = [] as Record<string, string>[];

  for (let i = 0; i < 5; i++) {
    const p = i === 0 ? "Leader" : `Member ${i + 1}`;

    if (!r[`${p} First Name`] && !r[`${p} Email`]) continue;

    members.push({
      firstName: r[`${p} First Name`] ?? "",
      lastName: r[`${p} Last Name`] ?? "",
      email: r[`${p} Email`] ?? "",
      phone: r[`${p} Phone`] ?? "",
      university: r[`${p} University`] ?? "",
      college: r[`${p} College`] ?? "",
      department: r[`${p} Department`] ?? "",
      academicId: r[`${p} Academic ID`] ?? "",
    });
  }

  return {
    projectName: r["Project Name"] ?? "",
    description: r["Project Description"] ?? "",
    sdg: r["Selected SDG"] ?? "",
    experience: r["Previous Experience"] ?? "",
    members,
  };
}

export type RecoverResult = {
  key: string;
  registrationId: string;
  ok: boolean;
  error?: string;
  username?: string;
  password?: string;
};

/**
 * Registration succeeded in the Sheet but no project account exists (account creation failed earlier).
 * Rebuilds the payload (stored copy, else the Sheet row) and creates the account. Idempotent.
 */
export async function recoverMissingAccounts(
  sb: SupabaseClient,
): Promise<RecoverResult[]> {
  const { data } = await sb.rpc("missing_project_accounts");
  const rows = (data ?? []) as {
    idempotency_key: string;
    registration_id: string;
  }[];

  const out: RecoverResult[] = [];

  for (const r of rows) {
    const stored = await sb.rpc("submission_payload", {
      p_key: r.idempotency_key,
    });

    let payload = stored.data as Record<string, unknown> | null;

    if (!payload) {
      const rec = await callSheets<{ record: SheetRecord }>({
        action: "get",
        id: r.registration_id,
      });

      if (!rec.ok) {
        out.push({
          key: r.idempotency_key,
          registrationId: r.registration_id,
          ok: false,
          error: rec.error,
        });
        continue;
      }

      payload = payloadFromRecord(rec.record);
    }

    const res = await provisionProjectAccount(
      sb,
      r.idempotency_key,
      r.registration_id,
      payload,
    );

    out.push({
      key: r.idempotency_key,
      registrationId: r.registration_id,
      ok: res.ok,
      error: res.ok ? undefined : res.error,
      username: res.ok && !res.existing ? res.username : undefined,
      password: res.ok && !res.existing ? res.password : undefined,
    });
  }

  return out;
}
