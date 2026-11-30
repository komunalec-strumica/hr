"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { LogOut } from "lucide-react"
import { useT } from "@/lib/i18n"

export default function AppHeader({ email }: { email: string }) {
  const { t, lang } = useT()
  const pathname = usePathname()
  const search = useSearchParams()
  const back = search.size ? `${pathname}?${search}` : pathname
  const langHref = `/lang?${new URLSearchParams({ to: lang === "mk" ? "en" : "mk", back })}`

  return (
    <header className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
        <a href="/attendance" className="flex items-center gap-2.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.webp" alt="" width={32} height={32} className="rounded-md shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm font-bold text-brand-500 leading-tight truncate">{t("app.title")}</span>
            <span className="block text-[11px] text-gray-500 leading-tight truncate">{t("app.company")}</span>
          </span>
        </a>
        <div className="flex-1" />
        <span className="hidden md:block text-xs text-gray-500 truncate max-w-[220px]">{email}</span>
        <a href={langHref} className="text-xs text-gray-600 hover:text-brand-500 px-2 py-1">{t("app.switchLang")}</a>
        <form method="post" action="/auth/logout">
          <button type="submit" className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-brand-500 px-2 py-1 rounded-md hover:bg-gray-100">
            <LogOut size={14} /> <span className="hidden sm:inline">{t("app.logout")}</span>
          </button>
        </form>
      </div>
    </header>
  )
}
