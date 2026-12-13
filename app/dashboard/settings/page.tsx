import type { Metadata } from "next";
import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { PageHeader } from "@/components/app-shell";
import { LanguageSwitch, ThemeSwitch } from "@/components/prefs";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.settings.title };
}

export default async function SettingsPage() {
  const { t } = await getDict();
  return (
    <div className="max-w-2xl">
      <PageHeader title={t.settings.title} />
      <div className="border-t border-line">
        <div className="flex items-center justify-between gap-4 py-4 border-b border-line">
          <div><p className="font-semibold">{t.common.language}</p><p className="text-[14px] text-ink-2">{t.settings.languageLead}</p></div>
          <LanguageSwitch />
        </div>
        <div className="flex items-center justify-between gap-4 py-4 border-b border-line">
          <p className="font-semibold">{t.common.theme}</p>
          <ThemeSwitch />
        </div>
        <div className="flex items-center justify-between gap-4 py-4 border-b border-line">
          <p className="font-semibold">{t.profile.changePassword}</p>
          <Link href="/forgot-password" className="text-[14px] font-semibold text-brand hover:underline underline-offset-4">{t.auth.sendLink}</Link>
        </div>
      </div>
    </div>
  );
}
