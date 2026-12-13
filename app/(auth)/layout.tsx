import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { ArchBand, Wordmark } from "@/components/brand";
import { LanguageSwitch, ThemeSwitch } from "@/components/prefs";
import { AuthStage } from "@/components/tilt-stage";
import { ParallaxPanes } from "@/components/parallax-panes";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getDict();
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <ArchBand className="pointer-events-none absolute inset-y-0 start-0 h-full w-[42%] min-w-[320px] opacity-[.92] dark:opacity-80 hidden md:block" />
      <ParallaxPanes />
      <div className="relative z-10 flex min-h-dvh flex-col">
        <header className="flex items-center justify-between gap-3 px-4 sm:px-8 h-[72px]">
          <Link href="/" aria-label={t.brand.name} className="rounded-full border border-line md:border-white/25 bg-surface md:bg-white/10 px-3.5 py-2 text-ink md:text-white"><Wordmark name={t.brand.name} /></Link>
          <div className="flex items-center gap-2">
            <ThemeSwitch />
            <LanguageSwitch compact />
          </div>
        </header>
        <main className="flex-1 flex items-start sm:items-center justify-center px-4 sm:px-8 py-8">
          <AuthStage>{children}</AuthStage>
        </main>
        <p className="hidden md:block px-10 pb-8 w-[34%] text-[22px] leading-[1.45] font-bold text-white drop-shadow-[0_2px_20px_rgba(0,0,0,.35)]">{t.brand.full}</p>
      </div>
    </div>
  );
}
