import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { isSheetsConfigured, listRegistrations } from "@/lib/sheets";
import { PageHeader } from "@/components/app-shell";
import { Notice } from "@/components/ui";
import { RegistrationsTable } from "./registrations-table";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.regsTitle };
}

export default async function RegistrationsPage() {
  const { t } = await getDict();
  const configured = isSheetsConfigured();
  const res = configured ? await listRegistrations() : null;
  return (
    <div className="max-w-7xl">
      <PageHeader title={t.admin.regsTitle} lead={t.admin.regsLead} />
      {!configured && <Notice tone="warn" title={t.admin.sheetUnavailable}>{t.admin.integrationMissing}</Notice>}
      {res && !res.ok && <Notice tone="danger">{t.admin.integrationFail.replace("{error}", res.error)}</Notice>}
      {res?.ok && <RegistrationsTable records={res.records} />}
    </div>
  );
}
