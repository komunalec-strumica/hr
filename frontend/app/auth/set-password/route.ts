import { NextResponse, type NextRequest } from "next/server"
import { admit } from "@/lib/access"
import { createSystemClient } from "@/lib/supabase/system-server"

const MIN_PASSWORD_LENGTH = 8

// Second half of the password reset. The same password also opens Map, because
// both sign in against System's project.
export async function POST(req: NextRequest) {
  const form = await req.formData()
  const tokenHash = String(form.get("token_hash") ?? "")
  const password = String(form.get("password") ?? "")
  const lang = form.get("lang") === "en" ? "en" : null

  const back = (code: string, verified = !tokenHash) => {
    const url = new URL("/auth/reset-password", req.url)
    url.searchParams.set("error", code)
    if (verified) url.searchParams.set("verified", "1")
    else url.searchParams.set("token_hash", tokenHash)
    if (lang) url.searchParams.set("lang", lang)
    return NextResponse.redirect(url, 303)
  }

  // Checked first, so a mistyped password doesn't spend the single-use token.
  if (password.length < MIN_PASSWORD_LENGTH) return back("too_short")
  if (password !== form.get("confirm")) return back("differ")

  const system = await createSystemClient()

  if (tokenHash) {
    const { error } = await system.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })
    if (error) return back("link")
  } else {
    // A retry after a rejected password: the token is spent, the session is not.
    const { data: { session } } = await system.auth.getSession()
    if (!session) return back("link")
  }

  const { error } = await system.auth.updateUser({ password })
  if (error) {
    console.error(`set-password: ${error.code} ${error.message}`)
    const code = error.code === "same_password" || error.code === "weak_password" ? error.code : "failed"
    return back(code, true)
  }

  return admit(system, req, code => {
    const url = new URL("/login", req.url)
    url.searchParams.set("error", code)
    if (lang) url.searchParams.set("lang", lang)
    return NextResponse.redirect(url, 303)
  })
}
