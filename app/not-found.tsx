import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { ArchBand } from "@/components/brand";

export default async function NotFound() {
  const { t } = await getDict();
  return (
    <div className="min-h-dvh grid md:grid-cols-[1fr_minmax(0,0.5fr)]">
      <div className="flex flex-col justify-center px-6 sm:px-16 py-16">
        <p className="num text-[72px] font-bold leading-none text-brand">404</p>
        <h1 className="mt-4 text-[26px] font-bold">{t.errors.notFoundTitle}</h1>
        <p className="mt-2 text-ink-2 max-w-md">{t.errors.notFoundBody}</p>
        <Link href="/" className="mt-6 inline-flex h-11 w-fit items-center px-5 rounded-[10px] bg-action text-white font-semibold">{t.errors.goHome}</Link>
      </div>
      <div className="relative hidden md:block"><ArchBand className="absolute inset-0 size-full" /></div>
    </div>
  );
}
