"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, useTransition } from "react";
import { Button, Field, Notice, PasswordInput } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { resetAction } from "../actions";

function ResetForm() {
  const { t } = useI18n();
  const expired = useSearchParams().get("expired") === "1";
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  if (expired) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <Notice tone="warn">{t.auth.resetExpired}</Notice>
        <Link href="/forgot-password" className="text-[14px] font-semibold text-brand hover:underline underline-offset-4">{t.auth.sendLink}</Link>
      </div>
    );
  }
  if (done) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <Notice tone="ok">{t.auth.passwordUpdated}</Notice>
        <Link href="/dashboard" className="inline-flex h-11 w-fit items-center px-5 rounded-[10px] bg-action text-white font-semibold">{t.auth.continue}</Link>
      </div>
    );
  }
  return (
    <form
      className="mt-7 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (pw !== confirm) return setError(t.auth.errors.mismatch);
        setError(undefined);
        start(async () => {
          const r = await resetAction(pw);
          if (r.ok) setDone(true);
          else if (r.error === "expired") setError(t.auth.resetExpired);
          else setError((t.auth.errors as Record<string, string>)[r.error] ?? t.auth.errors.generic);
        });
      }}
    >
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label={t.auth.newPassword} htmlFor="pw" hint={t.auth.passwordHint} required>
        <PasswordInput id="pw" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.auth.show} hideLabel={t.auth.hide} />
      </Field>
      <Field label={t.auth.confirmPassword} htmlFor="confirm" required>
        <PasswordInput id="confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} showLabel={t.auth.show} hideLabel={t.auth.hide} />
      </Field>
      <Button type="submit" size="lg" loading={pending}>{t.auth.updatePassword}</Button>
    </form>
  );
}

export default function ResetPage() {
  const { t } = useI18n();
  return (
    <div>
      <title>{t.auth.resetTitle}</title>
      <h1 className="text-[28px] font-bold">{t.auth.resetTitle}</h1>
      <Suspense>
        <ResetForm />
      </Suspense>
    </div>
  );
}
