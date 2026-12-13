"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, Field, Input, Notice } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { forgotAction } from "../actions";

export default function ForgotPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div>
      <title>{t.auth.forgotTitle}</title>
      <h1 className="text-[28px] font-bold">{t.auth.forgotTitle}</h1>
      <p className="mt-1 text-ink-2 leading-7">{t.auth.forgotLead}</p>
      {sent ? (
        <div className="mt-6"><Notice tone="ok">{t.auth.linkSent}</Notice></div>
      ) : (
        <form
          className="mt-7 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            start(async () => {
              const r = await forgotAction(email);
              if (!r.ok) setError(t.auth.errors.invalid_email);
              else setSent(true);
            });
          }}
        >
          <Field label={t.auth.email} htmlFor="email" error={error} required>
            <Input id="email" type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!error} />
          </Field>
          <Button type="submit" size="lg" loading={pending}>{t.auth.sendLink}</Button>
        </form>
      )}
      <Link href="/login?as=team" className="mt-8 inline-block text-[14px] font-semibold text-brand hover:underline underline-offset-4">{t.common.back}</Link>
    </div>
  );
}
