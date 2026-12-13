import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { REMEMBER_COOKIE, SUPABASE_ANON_KEY, SUPABASE_URL, sessionCookieOptions } from "@/lib/supabase/env";

const PROTECTED = ["/dashboard", "/admin", "/onboarding", "/project"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const remember = request.cookies.get(REMEMBER_COOKIE)?.value !== "0";

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, sessionCookieOptions(options, remember, value)));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;

  if (!data.user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    const toAdmin = path === "/admin" || path.startsWith("/admin/");
    url.pathname = toAdmin ? "/admin-login" : "/login";
    const team = path === "/dashboard" || path.startsWith("/dashboard/") || path === "/onboarding";
    url.search = toAdmin ? "" : team ? `?as=team&next=${encodeURIComponent(path)}` : `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|brand|sounds|icon.png|apple-icon.png|favicon.ico|api/).*)"],
};
