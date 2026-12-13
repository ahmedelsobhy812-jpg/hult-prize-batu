export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
export const REMEMBER_COOKIE = "hp_rm";

type CookieOptions = { maxAge?: number; expires?: Date; [k: string]: unknown };

export function sessionCookieOptions<T extends CookieOptions>(options: T, remember: boolean, value: string): T {
  if (remember || !value) return options;
  const { maxAge: _m, expires: _e, ...rest } = options;
  return rest as T;
}
