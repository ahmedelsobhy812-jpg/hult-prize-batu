"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function ReportPicker({ users, from, to }: { users: { id: string; name: string }[]; from: string; to: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [id, setId] = useState(users[0].id);
  const [f, setF] = useState(from);
  const [e, setE] = useState(to);
  return (
    <form className="flex flex-col gap-5 border-t border-line pt-6" onSubmit={(ev) => { ev.preventDefault(); router.push(`/admin/reports/${id}?from=${f}&to=${e}`); }}>
      <Field label={t.admin.name} htmlFor="u"><Select id="u" value={id} onChange={(x) => setId(x.target.value)}>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label={t.common.from} htmlFor="f"><Input id="f" type="date" value={f} max={e} onChange={(x) => setF(x.target.value)} required /></Field>
        <Field label={t.common.to} htmlFor="t"><Input id="t" type="date" value={e} min={f} onChange={(x) => setE(x.target.value)} required /></Field>
      </div>
      <Button type="submit" className="w-fit">{t.admin.generate}</Button>
    </form>
  );
}
