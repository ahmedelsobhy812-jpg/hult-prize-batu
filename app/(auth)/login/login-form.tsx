"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { Button, Checkbox, Field, Input, Notice, PasswordInput } from "@/components/ui";
import { useAuthCard } from "@/components/tilt-stage";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { adminLoginAction, loginAction, projectLoginAction } from "../actions";
import { GoogleButton, OrDivider } from "../google-button";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function LoginForm({ next, initialError, variant = "project" }: { next?: string; initialError?: string; variant?: "project" | "internal" | "admin" }) {
  const { t } = useI18n();
  const router = useRouter();
  const card = useAuthCard();
  const admin = variant === "admin";
  const project = variant === "project";
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | undefined>(initialError);
  const [pending, start] = useTransition();

  const msg = error ? (t.auth.errors as Record<string, string>)[error] ?? t.auth.errors.generic : undefined;

  return (
    <div>
      <PortalTabs active={variant} />
      {admin ? (
        <motion.span
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-gradient-to-r from-[#7e288b] to-[#fb0001] text-white text-[12.5px] font-bold shadow-[0_8px_20px_-8px_rgba(251,0,1,.7)]"
        >
          <ShieldCheck className="size-3.5" /> {t.auth.adminBadge}
        </motion.span>
      ) : null}
      <h1 className={`${admin ? "mt-3" : "mt-5"} text-[30px] font-bold leading-tight`}>{admin ? t.auth.adminTitle : project ? t.portal.projectTitle : t.auth.loginTitle}</h1>
      <p className="mt-1 text-ink-2">{admin ? t.auth.adminLead : project ? t.portal.projectLead : t.auth.loginLead}</p>

      <form
        className="mt-7 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError(undefined);
          start(async () => {
            const r = admin ? await adminLoginAction(identifier, password, remember) : project ? await projectLoginAction(identifier, password, remember) : await loginAction(identifier, password, remember, next);
            if (!r.ok) {
              setError(r.error);
              card.shake();
              return;
            }
            // success: flip the glass card to its other face, show the check, then go in
            const name = r.name || identifier;
            await Promise.all([
              card.celebrate({ title: t.auth.loggedIn, sub: fmt(t.auth.welcomeName, { name }), foot: t.auth.opening }),
              sleep(0),
            ]);
            await sleep(1250);
            router.replace(r.redirect ?? "/dashboard");
            router.refresh();
          });
        }}
      >
        {msg && <Notice tone="danger">{msg}</Notice>}
        <Field label={t.auth.identifier} htmlFor="identifier">
          <Input id="identifier" autoComplete="username" dir="ltr" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
        </Field>
        <Field label={t.auth.password} htmlFor="password">
          <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required showLabel={t.auth.show} hideLabel={t.auth.hide} />
        </Field>
        <div className="flex items-center justify-between gap-3">
          <Checkbox checked={remember} onChange={setRemember} label={<span className="text-[14px]">{t.auth.remember}</span>} />
          {variant === "internal" && <Link href="/forgot-password" className="text-[14px] font-semibold text-brand hover:underline underline-offset-4 shrink-0">{t.auth.forgot}</Link>}
        </div>
        <Button type="submit" size="lg" loading={pending} className="mt-1">{t.common.login}</Button>
      </form>

      {variant === "internal" ? (
        <>
          <OrDivider />
          <GoogleButton onError={setError} />
          <p className="mt-7 text-[14px] text-ink-2">
            {t.auth.noAccount}{" "}
            <Link href="/signup" className="font-semibold text-brand hover:underline underline-offset-4">{t.common.signup}</Link>
          </p>
        </>
      ) : project ? (
        <p className="mt-7 text-[13.5px] leading-6 text-ink-3">{t.portal.projectHelp}</p>
      ) : null}
    </div>
  );
}

/** Same pill-segment style as the theme switch. */
function PortalTabs({ active }: { active: "project" | "internal" | "admin" }) {
  const { t } = useI18n();
  const tabs = [
    { id: "project", href: "/login", label: t.portal.project },
    { id: "internal", href: "/login?as=team", label: t.portal.team },
    { id: "admin", href: "/admin-login", label: t.portal.admin },
  ] as const;
  return (
    <div role="tablist" className="grid grid-cols-3 rounded-full border border-line bg-surface p-0.5 gap-0.5">
      {tabs.map((x) => (
        <Link
          key={x.id}
          href={x.href}
          role="tab"
          aria-selected={active === x.id}
          replace
          className={`h-9 grid place-items-center rounded-full text-[13.5px] font-semibold transition-all ${active === x.id ? "bg-solid text-ink shadow-[0_2px_8px_rgba(0,0,0,.18)]" : "text-ink-3 hover:text-ink"}`}
        >
          {x.label}
        </Link>
      ))}
    </div>
  );
}
