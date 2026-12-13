"use client";

import { X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

/** Same modal shell used by the users table. */
export function Dialog({ onClose, children, wide }: { onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className={`relative w-full ${wide ? "max-w-xl" : "max-w-md"} max-h-[90dvh] overflow-y-auto rounded-2xl bg-solid border border-line p-6 shadow-xl`}>
        <button onClick={onClose} aria-label={t.common.close} className="absolute top-3 end-3 size-8 grid place-items-center rounded-lg hover:bg-surface"><X className="size-4" /></button>
        {children}
      </div>
    </div>
  );
}
