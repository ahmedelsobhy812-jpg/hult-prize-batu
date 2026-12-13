import type { Metadata } from "next";
import { CalendarDays, MapPin } from "lucide-react";
import { requireProject } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.proj.nav.schedule };
}

type Item = { id: string; title: string; details: string | null; starts_at: string; ends_at: string | null; location: string | null };

export default async function Page() {
  await requireProject();
  const { t, locale } = await getDict();
  const sb = await supabaseServer();
  const { data } = await sb.rpc("my_schedule");
  const items = (data as Item[] | null) ?? [];
  return (
    <div className="max-w-3xl">
      <PageHeader title={t.proj.nav.schedule} lead={t.proj.scheduleLead} />
      {items.length === 0 ? (
        <p className="py-10 text-ink-2">{t.proj.empty.schedule}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {items.map((s) => (
            <li key={s.id} className="rounded-2xl border border-line bg-surface p-5">
              <h3 className="text-[17px] font-bold">{s.title}</h3>
              <p className="mt-1.5 text-[13.5px] text-ink-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" />{fmtDateTime(s.starts_at, locale)}{s.ends_at && ` → ${fmtDateTime(s.ends_at, locale)}`}</span>
                {s.location && <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{s.location}</span>}
              </p>
              {s.details && <p className="mt-2 text-[14.5px] text-ink-2 leading-7 whitespace-pre-line">{s.details}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
