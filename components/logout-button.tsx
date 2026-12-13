"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "./ui";

export function LogoutButton() {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="outline" loading={pending} onClick={() => start(async () => { await logoutAction(); router.replace("/login?as=team"); router.refresh(); })}>
      {t.common.logout}
    </Button>
  );
}
