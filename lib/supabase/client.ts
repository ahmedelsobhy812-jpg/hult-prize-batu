"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

export function supabaseBrowser() {
  if (!client) {
    client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookies: {
        getAll() {
          return document.cookie.split("; ").filter(Boolean).map((c) => {
            const i = c.indexOf("=");
            return { name: c.slice(0, i), value: decodeURIComponent(c.slice(i + 1)) };
          });
        },
        setAll(list) {
          const remember = !document.cookie.split("; ").includes("hp_rm=0");
          for (const { name, value, options } of list) {
            let c = `${name}=${encodeURIComponent(value)}; path=${options.path ?? "/"}; samesite=${options.sameSite ?? "lax"}`;
            if (location.protocol === "https:") c += "; secure";
            if (!value) c += "; max-age=0";
            else if (remember && options.maxAge) c += `; max-age=${options.maxAge}`;
            document.cookie = c;
          }
        },
      },
    });
  }
  return client;
}
