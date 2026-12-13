"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function ReportActions() {
  const { t } = useI18n();
  return <Button onClick={() => window.print()}><Printer className="size-4" />{t.common.print}</Button>;
}
