"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Notice, PasswordInput } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { signupAction } from "../actions";
import { GoogleButton, OrDivider } from "../google-button";

type Errors = Partial<Record<"first" | "last" | "email" | "username" | "password" | "confirm" | "form", string>>;

export function SignupForm() {
  const { t } = useI18n();
  const e = t.auth.errors;
  const router = useRouter();
  const [v, setV] = useState({ first: "", last: "", email: "", username: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (ev: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: ev.target.value }));

  function validate(): Errors {
    const x: Errors = {};
    if (!v.first.trim()) x.first = e.name_required;
    if (!v.last.trim()) x.last = e.name_required;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) x.email = e.invalid_email;
    if (!/^[A-Za-z0-9_.]{3,24}$/.test(v.username.trim())) x.username = e.invalid_username;
    if (v.password.length < 8 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) x.password = e.weak_password;
    if (v.confirm !== v.password) x.confirm = e.mismatch;
    return x;
  }

  if (done) {
    return (
      <div>
        <CheckCircle2 className="size-10 text-ok" />
        <h1 className="mt-4 text-[26px] font-bold">{t.auth.created}</h1>
        <p className="mt-2 text-ink-2 leading-7">{t.auth.createdPending}</p>
        <Link href="/login?as=team" className="mt-6 inline-flex h-11 items-center px-5 rounded-[10px] bg-action text-white font-semibold">{t.common.login}</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[28px] font-bold">{t.auth.signupTitle}</h1>
      <p className="mt-1 text-ink-2 leading-7">{t.auth.signupLead}</p>

      <form
        noValidate
        className="mt-7 flex flex-col gap-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          const x = validate();
          setErrors(x);
          if (Object.keys(x).length) return;
          start(async () => {
            const r = await signupAction(v);
            if (!r.ok) {
              const map: Record<string, keyof Errors> = { username_taken: "username", email_taken: "email", invalid_email: "email", invalid_username: "username", weak_password: "password" };
              const msg = (e as Record<string, string>)[r.error] ?? e.generic;
              return setErrors({ [map[r.error] ?? "form"]: msg });
            }
            if (r.status === "active" && r.redirect) {
              router.replace(r.redirect);
              router.refresh();
            } else setDone(true);
          });
        }}
      >
        {errors.form && <Notice tone="danger">{errors.form}</Notice>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.auth.firstName} htmlFor="first" error={errors.first} required>
            <Input id="first" autoComplete="given-name" value={v.first} onChange={set("first")} invalid={!!errors.first} />
          </Field>
          <Field label={t.auth.lastName} htmlFor="last" error={errors.last} required>
            <Input id="last" autoComplete="family-name" value={v.last} onChange={set("last")} invalid={!!errors.last} />
          </Field>
        </div>
        <Field label={t.auth.email} htmlFor="email" error={errors.email} required>
          <Input id="email" type="email" dir="ltr" autoComplete="email" value={v.email} onChange={set("email")} invalid={!!errors.email} />
        </Field>
        <Field label={t.auth.username} htmlFor="username" error={errors.username} hint={t.auth.usernameHint} required>
          <Input id="username" dir="ltr" autoComplete="username" value={v.username} onChange={set("username")} invalid={!!errors.username} />
        </Field>
        <Field label={t.auth.password} htmlFor="password" error={errors.password} hint={t.auth.passwordHint} required>
          <PasswordInput id="password" autoComplete="new-password" value={v.password} onChange={set("password")} invalid={!!errors.password} showLabel={t.auth.show} hideLabel={t.auth.hide} />
        </Field>
        <Field label={t.auth.confirmPassword} htmlFor="confirm" error={errors.confirm} required>
          <PasswordInput id="confirm" autoComplete="new-password" value={v.confirm} onChange={set("confirm")} invalid={!!errors.confirm} showLabel={t.auth.show} hideLabel={t.auth.hide} />
        </Field>
        <Button type="submit" size="lg" loading={pending} className="mt-2">{t.auth.createBtn}</Button>
      </form>

      <OrDivider />
      <GoogleButton onError={(x) => setErrors({ form: (e as Record<string, string>)[x] ?? e.generic })} />

      <p className="mt-8 text-[14px] text-ink-2">
        {t.landing.haveAccount}{" "}
        <Link href="/login?as=team" className="font-semibold text-brand hover:underline underline-offset-4">{t.common.login}</Link>
      </p>
    </div>
  );
}
