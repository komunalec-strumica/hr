import { NextResponse, type NextRequest } from "next/server"
import { admit } from "@/lib/access"
import { toCompanyEmail } from "@/lib/auth-email"
import { createSystemClient } from "@/lib/supabase/system-server"

// Signs in on the server against System's project, so the session cookie can be
// httpOnly.
export async function POST(req: NextRequest) {
  const form = await req.formData()
  const password = String(form.get("password") ?? "")

  const fail = (code: string) => {
    const url = new URL("/login", req.url)
    url.searchParams.set("error", code)
    if (form.get("lang") === "en") url.searchParams.set("lang", "en")
    return NextResponse.redirect(url, 303)
  }

  const email = toCompanyEmail(String(form.get("email") ?? ""))
  if (!email) return fail("domain")

  const system = await createSystemClient()
  const { data, error } = await system.auth.signInWithPassword({ email, password })

  if (error || !data.session) {
    if (error?.status === 429) return fail("rate_limit")
    if (error?.code === "invalid_credentials" || error?.code === "invalid_grant") return fail("invalid")
    console.error(`sign-in: ${error?.code} ${error?.message}`)
    return fail("failed")
  }

  return admit(system, req, fail)
}
