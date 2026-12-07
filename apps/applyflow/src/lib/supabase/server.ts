import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { resolveServerAuthCookieOptions } from "./auth-cookie-options";

type CookieOption = { name: string; value: string; options?: Record<string, unknown> };

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const cookieOptions = resolveServerAuthCookieOptions();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions,
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: CookieOption[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Component — middleware refreshes session when configured.
          }
        },
      },
    },
  );
}
