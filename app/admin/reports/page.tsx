import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { fullName } from "@/lib/auth";
import { loadTeam } from "@/lib/admin-data";
import { parsePeriod } from "@/lib/metrics";
import { PageHeader } from "@/components/app-shell";
import { ReportPicker } from "./picker";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.reportsTitle };
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { t } = await getDict();
  const period = parsePeriod(await searchParams);
  const users = (await loadTeam()).filter((x) => x.profile.role !== "admin").map((x) => ({ id: x.profile.id, name: fullName(x.profile) }));
  return (
    <div className="max-w-3xl">
      <PageHeader title={t.admin.reportsTitle} lead={t.admin.reportsLead} />
      {users.length === 0 ? <p className="text-ink-2">{t.admin.noUsers}</p> : <ReportPicker users={users} from={period.from} to={period.to} />}
    </div>
  );
}
