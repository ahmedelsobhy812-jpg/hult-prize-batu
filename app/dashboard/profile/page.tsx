import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { fmtDate } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui";
import { ProfileForm } from "./profile-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.profile.title };
}

export default async function ProfilePage() {
  const p = await requireUser();
  const { t, locale } = await getDict();
  const rows: [string, React.ReactNode][] = [
    [t.auth.username, <span dir="ltr" key="u">{p.username}</span>],
    [t.auth.email, <span dir="ltr" key="e">{p.email}</span>],
    [t.profile.role, t.roles[p.role]],
    [t.profile.joined, fmtDate(p.created_at, locale)],
    [t.profile.permission, <Badge key="b" tone={p.can_register ? "ok" : "neutral"}>{p.can_register ? t.profile.granted : t.profile.notGranted}</Badge>],
  ];
  return (
    <div className="max-w-2xl">
      <PageHeader title={t.profile.title} lead={t.profile.lead} />
      <ProfileForm first={p.first_name} last={p.last_name} phone={p.whatsapp_phone ?? ""} />
      <dl className="mt-8 border-t border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-3.5 border-b border-line">
            <dt className="text-ink-2">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
