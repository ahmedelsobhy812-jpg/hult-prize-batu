import { redirect } from "next/navigation";
import { fullName, requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { AppShell, type NavItem } from "@/components/app-shell";
import { LiveUserProvider, MonitorIndicator } from "@/components/live-user";
import { AccountGate } from "@/components/gate";

export const dynamic = "force-dynamic";

export default async function UserLayout({ children }: { children: React.ReactNode }) {
  const p = await requireUser();
  if (p.role === "admin") redirect("/admin");
  if (p.role === "project") redirect("/project");
  if (p.status !== "active") return <AccountGate status={p.status} />;

  const { t } = await getDict();
  const sb = await supabaseServer();
  const [{ data: stats }, { data: open }] = await Promise.all([
    sb.rpc("my_stats"),
    sb.from("activity_sessions").select("id, started_at").eq("user_id", p.id).is("ended_at", null).maybeSingle(),
  ]);

  const nav: NavItem[] = [
    { href: "/dashboard", label: t.nav.dashboard, icon: "dashboard", exact: true },
    { href: "/dashboard/register", label: t.nav.register, icon: "register" },
    { href: "/dashboard/publish", label: t.pub.nav.publish, icon: "announcements" },
    { href: "/dashboard/schedule", label: t.pub.nav.schedule, icon: "schedule" },
    { href: "/dashboard/profile", label: t.nav.profile, icon: "profile" },
    { href: "/dashboard/settings", label: t.nav.settings, icon: "settings" },
  ];

  return (
    <LiveUserProvider
      userId={p.id}
      initialSession={open ?? null}
      initialStats={stats ?? { registrations: 0, sessions: 0, seconds: 0, monitored: false }}
      serverNow={Date.now()}
    >
      <AppShell nav={nav} name={fullName(p)} roleLabel={t.roles[p.role]} topExtra={<MonitorIndicator />} loginHref="/login?as=team">
        {children}
      </AppShell>
    </LiveUserProvider>
  );
}
