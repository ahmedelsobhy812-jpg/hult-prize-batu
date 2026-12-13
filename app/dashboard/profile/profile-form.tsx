"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Field, Input } from "@/components/ui";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { supabaseBrowser } from "@/lib/supabase/client";

export function ProfileForm({ first, last, phone }: { first: string; last: string; phone: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [v, setV] = useState({ first, last, phone });
  const [pending, start] = useTransition();
  return (
    <form
      className="grid sm:grid-cols-2 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const { error } = await supabaseBrowser().rpc("update_my_profile", { p_first: v.first, p_last: v.last, p_locale: locale, p_phone: v.phone });
          if (error) return toast(error.message.includes("invalid_phone") ? t.profile.invalidPhone : t.auth.errors.generic, "danger");
          toast(t.common.saved);
          router.refresh();
        });
      }}
    >
      <Field label={t.auth.firstName} htmlFor="f" required><Input id="f" value={v.first} onChange={(e) => setV({ ...v, first: e.target.value })} required /></Field>
      <Field label={t.auth.lastName} htmlFor="l" required><Input id="l" value={v.last} onChange={(e) => setV({ ...v, last: e.target.value })} required /></Field>
      <Field label={t.profile.whatsapp} hint={t.profile.whatsappHint} htmlFor="w" className="sm:col-span-2"><Input id="w" dir="ltr" inputMode="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
      <div className="sm:col-span-2"><Button type="submit" loading={pending}>{t.common.save}</Button></div>
    </form>
  );
}
