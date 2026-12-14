import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { fullName } from "@/lib/auth";
import { loadTeam } from "@/lib/admin-data";
import { PageHeader } from "@/components/app-shell";
import { UsersTable } from "./users-table";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.admin.usersTitle };
}

export default async function UsersPage() {
  const { t } = await getDict();
  const team = await loadTeam();
  const rows = team.map(({ profile: p, stat }) => ({
    id: p.id, name: fullName(p), first: p.first_name, last: p.last_name, username: p.username, email: p.email,
    role: p.role as "admin" | "head" | "vice_head", whatsapp: p.whatsapp_phone, status: p.status, canRegister: p.can_register, broadcast: p.can_broadcast ?? false, created: p.created_at, lastLogin: p.last_login_at,
    registrations: stat?.registrations ?? 0, seconds: stat?.seconds ?? 0, sessions: stat?.sessions ?? 0,
  }));
  return (
    <div className="max-w-7xl">
      <PageHeader title={t.admin.usersTitle} />
      <UsersTable rows={rows} />
    </div>
  );
}
