"use client"

// Frame for the attendance pages: title and when the data was taken on the
// left, the page's day or month picker in the middle, the tabs on the right.
// On narrower screens the picker drops to its own row, still centered.
// Access is checked by app/attendance/layout.tsx and by the database on every
// read.

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Clock } from "lucide-react"
import { useReference, type Reference } from "@/lib/attendance-data"
import { useT } from "@/lib/i18n"
import { formatDate } from "@/components/attendance/format"

export default function AttendanceShell({ children, center }: {
  children: (ref: Reference) => React.ReactNode
  center?: (ref: Reference) => React.ReactNode
}) {
  const { t } = useT()
  const pathname = usePathname()
  const { ref, error } = useReference()

  const tabs = [
    { href: "/attendance", label: t("attendance.tabs.day") },
    { href: "/attendance/month", label: t("attendance.tabs.month") },
    { href: "/attendance/flags", label: t("attendance.tabs.flags") },
    { href: "/attendance/changes", label: t("attendance.tabs.changes") },
  ]
  const active = pathname.startsWith("/attendance/employees") ? "/attendance/month"
    : tabs.map(x => x.href).filter(h => pathname === h || pathname.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0]

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] xl:grid-cols-[1fr_auto_1fr] items-center gap-x-6 gap-y-3 mb-5">
        <div className="order-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-brand-500 flex items-center gap-2">
            <Clock size={22} /> {t("attendance.title")}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {t("attendance.source")} · {ref?.dataUntil
              ? t("attendance.dataUntil", { when: `${formatDate(ref.dataUntil.slice(0, 10))} ${ref.dataUntil.slice(11, 16)}` })
              : ref ? t("attendance.noData") : "…"}
          </p>
        </div>
        {center && ref && (
          <div className="order-3 sm:col-span-2 justify-self-center xl:order-2 xl:col-span-1">{center(ref)}</div>
        )}
        <nav className="order-2 xl:order-3 justify-self-start sm:justify-self-end flex gap-1 bg-gray-100 rounded-lg p-1">
          {tabs.map(tab => (
            <Link
              key={tab.href}
              href={tab.href}
              className={`px-3 py-1.5 rounded-md text-sm whitespace-nowrap transition-colors ${
                tab.href === active ? "bg-white text-brand-500 font-medium shadow-sm" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>

      {error && <p className="text-red-600 text-sm">{t("attendance.loadError", { error })}</p>}
      {!error && !ref && <p className="text-gray-500 text-sm">{t("app.loading")}</p>}
      {ref && children(ref)}
    </div>
  )
}
