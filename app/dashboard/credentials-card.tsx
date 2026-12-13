import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { supabaseServer } from "@/lib/supabase/server";
import { decryptCredentials, vaultConfigured } from "@/lib/vault";
import { SecretField } from "@/components/secret-field";
import { Notice } from "@/components/ui";
import { RecoverButton } from "./recover-button";

/**
 * The submitting user's most recent project credentials. Read through a definer RPC scoped to auth.uid(),
 * decrypted on the server only, rendered as HTML — never sent through a public API or kept in browser storage.
 */
export async function CredentialsCard() {
  const { t } = await getDict();
  const sb = await supabaseServer();
  const [{ data: latest }, { data: missing }] = await Promise.all([sb.rpc("my_latest_credentials"), sb.rpc("missing_project_accounts")]);
  const row = latest as { project_name: string; registration_id: string; ciphertext: string } | null;
  const miss = (missing as unknown[] | null)?.length ?? 0;

  let creds: { username: string; password: string } | null = null;
  let problem: string | null = null;
  if (row) {
    if (!vaultConfigured()) problem = t.creds.vaultMissing;
    else {
      try { creds = decryptCredentials(row.ciphertext); } catch { problem = t.creds.unavailable; }
    }
  }

  return (
    <section className="mt-5 flex flex-col gap-4">
      {miss > 0 && (
        <Notice tone="warn" title={t.creds.pendingTitle} action={<RecoverButton />}>
          {fmt(t.creds.pendingBody, { n: String(miss) })}
        </Notice>
      )}
      <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h2 className="text-[18px] font-bold">{t.creds.title}</h2>
        {creds && row ? (
          <div className="mt-3 flex flex-col gap-4">
            <p className="text-[14px] text-ink-2 leading-6">{t.creds.lead}</p>
            <p className="text-[14px]"><span className="text-ink-3">{t.creds.project}: </span><b>{row.project_name}</b> · <span dir="ltr" className="num">{row.registration_id}</span></p>
            <div className="grid sm:grid-cols-2 gap-4">
              <SecretField label={t.creds.username} value={creds.username} />
              <SecretField label={t.creds.password} value={creds.password} secret />
            </div>
            <p className="text-[13px] text-ink-3">{t.creds.note}</p>
          </div>
        ) : (
          <p className="mt-2 text-[14px] text-ink-2">{problem ?? t.creds.none}</p>
        )}
      </div>
    </section>
  );
}
