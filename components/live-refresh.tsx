"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export function LiveRefresh({ tables, everyMs = 0 }: { tables: string[]; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const sb = supabaseBrowser();
    let t: ReturnType<typeof setTimeout> | undefined;
    const bump = () => {
      clearTimeout(t);
      t = setTimeout(() => router.refresh(), 400);
    };
    let ch = sb.channel(`live:${tables.join(",")}:${Math.random().toString(36).slice(2, 7)}`);
    for (const table of tables) ch = ch.on("postgres_changes", { event: "*", schema: "public", table }, bump);
    ch.subscribe();
    const id = everyMs ? setInterval(() => router.refresh(), everyMs) : undefined;
    return () => {
      clearTimeout(t);
      if (id) clearInterval(id);
      sb.removeChannel(ch);
    };
  }, [router, tables, everyMs]);
  return null;
}

