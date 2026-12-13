"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { recoverMissingAccounts } from "@/lib/projects";
import { supabaseServer } from "@/lib/supabase/server";
import { vaultConfigured } from "@/lib/vault";

/** Creates the project account for this user's own confirmed registrations that have none. Never touches the Sheet's rows. */
export async function recoverMyAccountsAction(): Promise<{ ok: boolean; done: number; failed: number; error?: string }> {
  const p = await requireUser();
  if (p.role === "project" || p.role === "admin") return { ok: false, done: 0, failed: 0, error: "forbidden" };
  if (!vaultConfigured()) return { ok: false, done: 0, failed: 0, error: "vault_not_configured" };
  const sb = await supabaseServer();
  const res = await recoverMissingAccounts(sb);
  revalidatePath("/dashboard");
  return { ok: true, done: res.filter((r) => r.ok).length, failed: res.filter((r) => !r.ok).length };
}
