import { NextResponse, type NextRequest } from "next/server"
import { createServerClient } from "@supabase/ssr"
import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies"
import { SESSION_COOKIE } from "@/lib/supabase/session-cookie"

// An exact list of what opens without a session.
const PUBLIC_PATHS = [
  "/login", "/auth/login", "/forgot-password", "/auth/forgot-password", "/auth/reset-password", "/auth/set-password",
]

// Turns away anyone without a valid System session and keeps the session fresh.
// Whether a signed-in person is on the list is checked by the pages and the
// database.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next()

  let res = NextResponse.next({ request: req })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SYSTEM_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SYSTEM_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return req.cookies.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Partial<ResponseCookie> }[]) {
          // Update the request as well, so the route sees a token refreshed here.
          cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value))
          res = NextResponse.next({ request: req })
          cookiesToSet.forEach(({ name, value, options }) => res.cookies.set(name, value, options))
        },
      },
      cookieOptions: SESSION_COOKIE,
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }
    const loginUrl = req.nextUrl.clone()
    loginUrl.pathname = "/login"
    loginUrl.search = ""
    return NextResponse.redirect(loginUrl)
  }

  return res
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.webp|icon.png|apple-icon.png).*)"],
}
