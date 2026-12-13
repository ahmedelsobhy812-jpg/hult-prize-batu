"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { recoverMyAccountsAction } from "./actions";

export function RecoverButton() {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button size="sm" loading={busy} onClick={async () => {
      setBusy(true);
      const r = await recoverMyAccountsAction();
      setBusy(false);
      if (r.ok && r.done > 0 && r.failed === 0) toast(t.creds.retried);
      else toast(r.error === "vault_not_configured" ? t.creds.vaultMissing : t.creds.retryFailed, "danger");
      router.refresh();
    }}>{busy ? t.creds.retrying : t.creds.retry}</Button>
  );
}
