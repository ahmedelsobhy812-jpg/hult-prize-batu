import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

  if (code) {
    const supabase = await supabaseServer(true);
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      if (safe === "/reset-password") return NextResponse.redirect(new URL("/reset-password", url.origin));
      await supabase.rpc("touch_login");
      const { data: p } = await supabase.from("profiles").select("role, onboarded").eq("id", data.user.id).single();
      if (p && !p.onboarded) return NextResponse.redirect(new URL("/onboarding", url.origin));
      return NextResponse.redirect(new URL(safe ?? (p?.role === "admin" ? "/admin" : p?.role === "project" ? "/project" : "/dashboard"), url.origin));
    }
  }
  const dest = safe === "/reset-password" ? "/reset-password?expired=1" : "/login?error=google";
  return NextResponse.redirect(new URL(dest, url.origin));
}
