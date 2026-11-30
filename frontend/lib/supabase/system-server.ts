import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies"
import { SESSION_COOKIE } from "./session-cookie"

// SSR client for **System's** Supabase project, the login shared with Map.
// Never Adiva's: a password changed there doesn't change the one used here.
export async function createSystemClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SYSTEM_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SYSTEM_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Partial<ResponseCookie> }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Server Components can't mutate cookies — safe to ignore.
          }
        },
      },
      cookieOptions: SESSION_COOKIE,
    }
  )
}
