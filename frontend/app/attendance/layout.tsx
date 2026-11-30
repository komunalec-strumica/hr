import { Suspense, type ReactNode } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import AppHeader from "@/components/AppHeader"
import { canView } from "@/lib/access"
import { LangProvider } from "@/lib/i18n"
import { LANG_COOKIE, translate, type Lang } from "@/lib/strings"
import { createSystemClient } from "@/lib/supabase/system-server"

export const dynamic = "force-dynamic"

// Everything under /attendance: signed in and on infogater.viewers. The login
// already turns away people not on the list; this catches anyone removed since.
export default async function AttendanceLayout({ children }: { children: ReactNode }) {
  const system = await createSystemClient()
  const { data: { user } } = await system.auth.getUser()
  if (!user) redirect("/login")

  const lang: Lang = (await cookies()).get(LANG_COOKIE)?.value === "en" ? "en" : "mk"

  let allowed: boolean | null
  try {
    allowed = await canView(system)
  } catch (e) {
    console.error(e)
    allowed = null
  }

  return (
    <LangProvider lang={lang}>
      <div className="min-h-screen bg-gray-50" lang={lang}>
        <Suspense>
          <AppHeader email={user.email ?? ""} />
        </Suspense>
        <main className="max-w-7xl mx-auto px-4 py-5 sm:px-6 sm:py-6">
          {allowed === true && children}
          {allowed === false && (
            <p className="bg-white border border-gray-200 rounded-xl p-6 text-sm text-gray-600">{translate(lang, "app.noAccess")}</p>
          )}
          {allowed === null && (
            <p className="text-sm text-red-600">{translate(lang, "attendance.loadError", { error: "can_view" })}</p>
          )}
        </main>
      </div>
    </LangProvider>
  )
}
