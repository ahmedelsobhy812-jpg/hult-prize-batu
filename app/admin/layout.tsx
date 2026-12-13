import { fullName, requireAdmin } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { AppShell, type NavItem } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const p = await requireAdmin();
  const { t } = await getDict();
  const nav: NavItem[] = [
    { href: "/admin", label: t.nav.overview, icon: "overview", exact: true },
    { href: "/admin/users", label: t.nav.users, icon: "users" },
    { href: "/admin/monitoring", label: t.nav.monitoring, icon: "monitoring" },
    { href: "/admin/registrations", label: t.nav.registrations, icon: "registrations" },
    { href: "/admin/projects", label: t.adm.nav.projects, icon: "projects" },
    { href: "/admin/startups", label: t.adm.nav.startups, icon: "startups" },
    { href: "/admin/messages", label: t.adm.nav.messages, icon: "messages" },
    { href: "/admin/schedule", label: t.adm.nav.schedule, icon: "schedule" },
    { href: "/admin/register", label: t.admin.adminRegister, icon: "register" },
    { href: "/admin/analytics", label: t.nav.analytics, icon: "analytics" },
    { href: "/admin/reports", label: t.nav.reports, icon: "reports" },
    { href: "/admin/settings", label: t.nav.globalSettings, icon: "settings" },
  ];
  return (
    <AppShell nav={nav} name={fullName(p)} roleLabel={t.roles.admin} loginHref="/admin-login">
      <LiveRefresh tables={["profiles"]} />
      {children}
    </AppShell>
  );
}
