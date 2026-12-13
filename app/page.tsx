import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { getDict } from "@/lib/i18n/server";
import { getProfile } from "@/lib/auth";
import { Wordmark } from "@/components/brand";
import { LanguageSwitch, ThemeSwitch } from "@/components/prefs";
import { HeroStage } from "@/components/hero-stage";
import { Reveal } from "@/components/reveal";

export default async function Landing() {
  const profile = await getProfile();
  if (profile) redirect(profile.role === "admin" ? "/admin" : "/dashboard");
  const { t } = await getDict();

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-8 h-[72px]">
        <Wordmark name={t.brand.name} />
        <div className="flex items-center gap-2">
          <Link href="/admin-login" className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-line bg-surface text-[13.5px] font-semibold text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors">
            <ShieldCheck className="size-4" /> {t.auth.adminButton}
          </Link>
          <ThemeSwitch />
          <LanguageSwitch compact />
        </div>
      </header>

      <main className="flex-1 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] items-center gap-12 lg:gap-8 px-4 sm:px-8 lg:ps-16 lg:pe-12 xl:ps-24 py-8 lg:py-0">
        <section className="max-w-xl">
          <Reveal>
            <h1 className="text-[36px] sm:text-[52px] leading-[1.18] font-extrabold text-balance text-gradient pb-1">{t.landing.title}</h1>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="mt-5 text-[17px] leading-8 text-ink-2 max-w-[52ch]">{t.landing.lead}</p>
          </Reveal>
          <Reveal delay={0.24} className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href="/login" className="shine inline-flex items-center justify-center h-[52px] px-9 rounded-full bg-action text-white text-[16px] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_16px_34px_-12px_rgba(126,40,139,.8)] hover:brightness-110 active:scale-[.98] transition-[filter,transform]">
              {t.common.start}
            </Link>
            <Link href="/signup" className="inline-flex items-center h-[52px] px-6 rounded-full border border-line-strong bg-surface text-[15px] font-semibold text-ink hover:bg-surface-2 transition-colors">
              {t.common.signup}
            </Link>
          </Reveal>
          <Reveal delay={0.4} className="mt-12 text-[13px] text-ink-3 max-w-[48ch]">{t.landing.footer}</Reveal>
        </section>

        <div className="order-first lg:order-none">
          <HeroStage steps={t.landing.steps as [string, string][]} />
        </div>
      </main>
    </div>
  );
}
