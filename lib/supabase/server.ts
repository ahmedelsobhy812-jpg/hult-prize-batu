import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { REMEMBER_COOKIE, SUPABASE_ANON_KEY, SUPABASE_URL, sessionCookieOptions } from "./env";

export async function supabaseServer(rememberOverride?: boolean) {
  const store = await cookies();
  const remember = rememberOverride ?? store.get(REMEMBER_COOKIE)?.value !== "0";
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, sessionCookieOptions(options, remember, value)));
        } catch {}
      },
    },
  });
}
