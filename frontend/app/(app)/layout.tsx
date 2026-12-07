import { Suspense, type ReactNode } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import AppHeader from "@/components/AppHeader"
import TipLayer from "@/components/TipLayer"
import { canManage, canView } from "@/lib/access"
import { LangProvider } from "@/lib/i18n"
import { LANG_COOKIE, translate, type Lang } from "@/lib/strings"
import { createSystemClient } from "@/lib/supabase/system-server"

export const dynamic = "force-dynamic"

// Every page of the app: signed in and on infogater.viewers. The login already
// turns away people not on the list; this catches anyone removed since.
export default async function AppLayout({ children }: { children: ReactNode }) {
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
  // Only decides whether the menu shows Пристап. The database checks again on every call.
  const manage = allowed === true && await canManage(system)

  return (
    <LangProvider lang={lang}>
      <div className="hr-app" lang={lang}>
        <Suspense>
          <AppHeader email={user.email ?? ""} allowed={allowed === true} manage={manage} />
        </Suspense>
        <main className="hr-main">
          {allowed === true && children}
          {allowed === false && (
            <div className="page"><p className="panel text-sm text-ink-2">{translate(lang, "app.noAccess")}</p></div>
          )}
          {allowed === null && (
            <div className="page"><p className="text-sm text-bad">{translate(lang, "attendance.loadError", { error: "can_view" })}</p></div>
          )}
        </main>
        <TipLayer />
      </div>
    </LangProvider>
  )
}
