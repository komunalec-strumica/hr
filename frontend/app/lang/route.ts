import { NextResponse, type NextRequest } from "next/server"
import { LANG_COOKIE } from "@/lib/strings"

// Switches the app's language and returns to the page the person was on.
export function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get("to") === "en" ? "en" : "mk"
  const back = req.nextUrl.searchParams.get("back") ?? "/attendance"
  // Same-site paths only, so the link can't be used to send people elsewhere.
  const target = back.startsWith("/") && !back.startsWith("//") ? back : "/attendance"
  const res = NextResponse.redirect(new URL(target, req.url), 303)
  res.cookies.set(LANG_COOKIE, to, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 })
  return res
}
