"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { toast } from "@/components/toast";
import { useI18n } from "@/lib/i18n/client";
import { updateSettingsAction, updateUserAction } from "./actions";

type S = { open: boolean; min: number; max: number; approval: boolean; timeout: number };

export function FormSwitch({ settings }: { settings: S }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      variant={settings.open ? "danger" : "primary"}
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await updateSettingsAction({ ...settings, open: !settings.open });
          if (!r.ok) return toast(t.auth.errors.generic, "danger");
          toast(settings.open ? t.admin.formIsClosed : t.admin.formIsOpen);
          router.refresh();
        })
      }
    >
      {settings.open ? t.admin.closeForm : t.admin.openForm}
    </Button>
  );
}

export function ApproveButton({ profile }: { profile: { id: string; first: string; last: string; role: "admin" | "head" | "vice_head"; canRegister: boolean } }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await updateUserAction({ id: profile.id, first: profile.first, last: profile.last, role: profile.role, status: "active", canRegister: profile.canRegister });
          if (!r.ok) return toast(t.auth.errors.generic, "danger");
          router.refresh();
        })
      }
    >
      {t.admin.approve}
    </Button>
  );
}
