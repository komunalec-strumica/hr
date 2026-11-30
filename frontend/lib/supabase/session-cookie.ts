import type { CookieOptionsWithName } from "@supabase/ssr"

// HR keeps its session apart from the parent-domain cookie Map uses.
// Host-only, so it is never sent to other komunalec-strumica.com.mk sites.
// httpOnly, so page scripts can't read it; all auth here runs on the server.
// Its own name, because a host-only cookie named like Map's would reach the
// server next to Map's, which is the duplicate-cookie bug.
export const SESSION_COOKIE: CookieOptionsWithName = {
  name: "hr-auth",
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
}
