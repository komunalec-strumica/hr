import { NextResponse, type NextRequest } from "next/server"
import { toCompanyEmail } from "@/lib/auth-email"
import { createSystemClient } from "@/lib/supabase/system-server"

// System's recovery email returns to redirectTo, which must be on Supabase's
// redirect allow list.
export async function POST(req: NextRequest) {
  const form = await req.formData()

  const back = (key: string, value: string) => {
    const url = new URL("/forgot-password", req.url)
    url.searchParams.set(key, value)
    if (form.get("lang") === "en") url.searchParams.set("lang", "en")
    return NextResponse.redirect(url, 303)
  }

  const email = toCompanyEmail(String(form.get("email") ?? ""))
  if (!email) return back("error", "domain")

  const system = await createSystemClient()
  const { error } = await system.auth.resetPasswordForEmail(email, {
    redirectTo: new URL("/auth/reset-password", req.url).toString(),
  })

  if (error) {
    console.error(`recovery: ${error.code} ${error.message}`)
    return back("error", error.status === 429 ? "rate_limit" : "failed")
  }

  return back("sent", "1")
}
