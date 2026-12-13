import { fullName, requireProject } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { AppShell, type NavItem } from "@/components/app-shell";
import { AccountGate } from "@/components/gate";
import { LiveRefresh } from "@/components/live-refresh";

export const dynamic = "force-dynamic";

export default async function ProjectLayout({ children }: { children: React.ReactNode }) {
  const p = await requireProject();
  if (p.status !== "active") return <AccountGate status={p.status === "pending" ? "pending" : "disabled"} />;
  const { t } = await getDict();
  const nav: NavItem[] = [
    { href: "/project", label: t.proj.nav.overview, icon: "dashboard", exact: true },
    { href: "/project/announcements", label: t.proj.nav.announcements, icon: "announcements" },
    { href: "/project/inbox", label: t.proj.nav.inbox, icon: "inbox" },
    { href: "/project/requirements", label: t.proj.nav.requirements, icon: "requirements" },
    { href: "/project/schedule", label: t.proj.nav.schedule, icon: "schedule" },
    { href: "/project/notifications", label: t.proj.nav.notifications, icon: "notifications" },
  ];
  return (
    <AppShell nav={nav} name={p.username} roleLabel={t.roles.project} loginHref="/login">
      <LiveRefresh tables={["project_messages", "notifications"]} />
      {children}
    </AppShell>
  );
}
