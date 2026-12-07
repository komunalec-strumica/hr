"use client"

// The brand header, as in the Structure app: logo and title, the menu, the
// page's day or month picker in line with the menu, language and sign out.
// The picker follows the page: a day on Преглед and Ден, a month on the rest,
// none on Пристап. The menu keeps the period when it leads to a page of the
// same kind, and a day's month when it leads from a day to a month.

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { LogOut } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useReference } from "@/lib/attendance-data"
import { DayNav, MonthNav, formatDate, thisMonth } from "@/components/attendance/format"

type PeriodKind = "day" | "month" | null

const PAGES: { href: string; label: string; period: PeriodKind; manage?: boolean }[] = [
  { href: "/overview", label: "nav.overview", period: "day" },
  { href: "/analytics", label: "nav.analytics", period: "month" },
  { href: "/attendance", label: "attendance.tabs.day", period: "day" },
  { href: "/attendance/month", label: "attendance.tabs.month", period: "month" },
  { href: "/attendance/flags", label: "attendance.tabs.flags", period: "month" },
  { href: "/attendance/changes", label: "attendance.tabs.changes", period: "month" },
  { href: "/access", label: "nav.access", period: null, manage: true },
]

export default function AppHeader({ email, allowed, manage }: { email: string; allowed: boolean; manage: boolean }) {
  const { t, lang } = useT()
  const pathname = usePathname()
  const search = useSearchParams()
  const back = search.size ? `${pathname}?${search}` : pathname
  const langHref = `/lang?${new URLSearchParams({ to: lang === "mk" ? "en" : "mk", back })}`

  // One employee's month belongs to Месец.
  const at = pathname.startsWith("/attendance/employees") ? "/attendance/month"
    : PAGES.map(p => p.href).filter(h => pathname === h || pathname.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0]
  const period: PeriodKind = PAGES.find(p => p.href === at)?.period ?? null

  const date = search.get("date"), month = search.get("month")
  const carry = (to: PeriodKind) =>
    to === "day" ? (date ? `?date=${date}` : "")
    : to === "month" ? (month ? `?month=${month}` : date ? `?month=${date.slice(0, 7)}` : "")
    : ""

  return (
    <header className="hr-header">
      <Link href="/overview" className="hr-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.webp" alt="" width={38} height={38} />
        <span>
          <b>{t("app.title")}</b>
          {allowed ? <DataUntil /> : <small>{t("app.company")}</small>}
        </span>
      </Link>

      {allowed && (
        <div className="hr-navrow">
          <nav className="hr-nav">
            {PAGES.filter(p => !p.manage || manage).map(p => (
              <Link key={p.href} href={p.href + carry(p.period)} aria-current={p.href === at ? "page" : undefined}>{t(p.label)}</Link>
            ))}
          </nav>
          {period && <div className="hr-period"><PagePeriod kind={period} pathname={pathname} /></div>}
        </div>
      )}

      <div className="hr-actions">
        <a href={langHref}>{t("app.switchLang")}</a>
        <form method="post" action="/auth/logout">
          <button type="submit" title={`${t("app.logout")} · ${email}`} aria-label={t("app.logout")}>
            <LogOut size={14} /> <span className="hidden sm:inline">{t("app.logout")}</span>
          </button>
        </form>
      </div>
    </header>
  )
}

/** Under the title: what the data is and when it was taken. */
function DataUntil() {
  const { t } = useT()
  const { ref } = useReference()
  return (
    <small title={t("attendance.source")}>
      {t("attendance.title")}
      {ref?.dataUntil && <> · {t("attendance.dataUntil", { when: `${formatDate(ref.dataUntil.slice(0, 10))} ${ref.dataUntil.slice(11, 16)}` })}</>}
      {ref && !ref.dataUntil && <> · {t("attendance.noData")}</>}
    </small>
  )
}

function PagePeriod({ kind, pathname }: { kind: "day" | "month"; pathname: string }) {
  const { ref } = useReference()
  if (!ref) return null
  if (kind === "day") return <DayNav data={ref} path={pathname} />
  // Changes are dated by when they were found, which can be after the last day of swipes.
  return <MonthNav path={pathname} max={pathname === "/attendance/changes" ? thisMonth() : ref.lastDate?.slice(0, 7) ?? null} />
}
