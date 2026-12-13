"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Field, Input, Notice } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { onboardingAction } from "../actions";

export function OnboardingForm({ first, last, email }: { first: string; last: string; email: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [v, setV] = useState({ first, last, username: "" });
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div>
      <title>{t.auth.onboardingTitle}</title>
      <h1 className="text-[28px] font-bold">{t.auth.onboardingTitle}</h1>
      <p className="mt-1 text-ink-2 leading-7">{t.auth.onboardingLead}</p>
      <p className="mt-3 text-[14px] text-ink-3" dir="ltr">{email}</p>
      <form
        className="mt-6 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await onboardingAction(v.username, v.first, v.last);
            if (!r.ok) return setError((t.auth.errors as Record<string, string>)[r.error] ?? t.auth.errors.generic);
            router.replace("/dashboard");
            router.refresh();
          });
        }}
      >
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.auth.firstName} htmlFor="first" required>
            <Input id="first" value={v.first} onChange={(e) => setV({ ...v, first: e.target.value })} required />
          </Field>
          <Field label={t.auth.lastName} htmlFor="last" required>
            <Input id="last" value={v.last} onChange={(e) => setV({ ...v, last: e.target.value })} required />
          </Field>
        </div>
        <Field label={t.auth.username} htmlFor="username" hint={t.auth.usernameHint} required>
          <Input id="username" dir="ltr" value={v.username} onChange={(e) => setV({ ...v, username: e.target.value })} required />
        </Field>
        <Button type="submit" size="lg" loading={pending}>{t.auth.continue}</Button>
      </form>
    </div>
  );
}
