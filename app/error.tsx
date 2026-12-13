"use client";

import { useI18n } from "@/lib/i18n/client";
import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="min-h-dvh grid place-items-center px-6">
      <div className="max-w-md">
        <h1 className="text-[26px] font-bold">{t.errors.serverTitle}</h1>
        <p className="mt-2 text-ink-2 leading-7">{t.errors.serverBody}</p>
        <Button className="mt-6" onClick={reset}>{t.common.tryAgain}</Button>
      </div>
    </div>
  );
}
