"use client"

// Работно време → Означени денови: days that need a look in Infogater: a
// missing swipe, a pair too long to count, or an unknown code. Data:
// Infogater, see directives/infogater-integration.md.

import { Suspense, useMemo, useState } from "react"
import Link from "next/link"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import {
  Chip, DepartmentSelect, MonthNav, NameSearch, Toolbar, formatDate, matchesName, useLabels, useMonthParam,
} from "@/components/attendance/format"
import { hhmm, monthBounds, type Day, type Flag } from "@/lib/attendance"
import { useMonthDays, type Employee, type Reference } from "@/lib/attendance-data"

export default function AttendanceFlagsPage() {
  return (
    <Suspense>
      <AttendanceShell center={ref => <MonthNav path="/attendance/flags" max={ref.lastDate?.slice(0, 7) ?? null} />}>
        {ref => <FlagsView data={ref} />}
      </AttendanceShell>
    </Suspense>
  )
}

const FLAGS: Flag[] = ["missing", "too_long", "unknown_code"]

function FlagsView({ data }: { data: Reference }) {
  const { t, weekdayShort, flagLabel } = useLabels()
  const month = useMonthParam(data.lastDate?.slice(0, 7) ?? null)
  const { people, error } = useMonthDays(data, month)
  const [dept, setDept] = useState("")
  const [query, setQuery] = useState("")
  const [kind, setKind] = useState<Flag | "">("")

  const all = useMemo(() => {
    if (!people) return null
    const { first, last } = monthBounds(month)
    const out: { emp: Employee; dept: string; day: Day }[] = []
    for (const p of people) {
      for (const day of Array.from(p.days.values())) {
        if (day.date < first || day.date > last || !day.flags.length) continue
        out.push({ emp: p.emp, dept: p.dept, day })
      }
    }
    out.sort((a, b) => a.day.date.localeCompare(b.day.date) || a.dept.localeCompare(b.dept, "mk") || a.emp.name.localeCompare(b.emp.name, "mk"))
    return out
  }, [people, month])

  const shown = useMemo(() => (all ?? []).filter(r =>
    (!dept || String(r.emp.departmentId) === dept) && matchesName(r.emp.name, query) && (!kind || r.day.flags.includes(kind))),
  [all, dept, query, kind])

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const r of all ?? []) for (const f of r.day.flags) c[f] = (c[f] ?? 0) + 1
    return c
  }, [all])
  const seen = useMemo(() => new Set<number | null>((people ?? []).map(p => p.emp.departmentId)), [people])

  return (
    <div>
      <Toolbar
        left={<>
          <NameSearch value={query} onChange={setQuery} />
          <DepartmentSelect data={data} value={dept} onChange={setDept} only={seen} />
        </>}
        right={all && <>
          <Chip label={t("attendance.allFlags")} value={all.length} active={!kind} onClick={() => setKind("")} />
          {FLAGS.filter(f => counts[f]).map(f => (
            <Chip key={f} label={flagLabel(f, data)} value={counts[f]} tone="text-amber-700"
              active={kind === f} onClick={() => setKind(kind === f ? "" : f)} />
          ))}
        </>}
      />

      {error && <p className="text-red-600 text-sm">{t("attendance.loadError", { error })}</p>}
      {!all && !error && <p className="text-gray-500 text-sm">{t("attendance.loading")}</p>}
      {all && shown.length === 0 && <p className="text-gray-500 text-sm">{t("attendance.noFlags")}</p>}

      {shown.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                <th className="px-4 py-2 font-medium">{t("attendance.date")}</th>
                <th className="px-2 py-2 font-medium">{t("attendance.employee")}</th>
                <th className="px-2 py-2 font-medium">{t("attendance.department")}</th>
                <th className="px-2 py-2 font-medium">{t("attendance.swipes")}</th>
                <th className="px-4 py-2 font-medium">{t("attendance.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map(({ emp, dept: d, day }) => (
                <tr key={`${emp.id}-${day.date}`} className="hover:bg-gray-50">
                  <td className="px-4 py-2 whitespace-nowrap tabular-nums">{weekdayShort(day.date)} {formatDate(day.date)}</td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    <Link href={`/attendance/employees/${emp.id}?month=${month}`} className="text-gray-900 hover:text-brand-500 hover:underline">{emp.name}</Link>
                  </td>
                  <td className="px-2 py-2 text-gray-500 whitespace-nowrap">{d}</td>
                  <td className="px-2 py-2 tabular-nums text-gray-700">{day.swipes.map(s => hhmm(s.t)).join(" · ")}</td>
                  <td className="px-4 py-2 text-xs">
                    {day.flags.map(f => (
                      <span key={f} className="inline-block whitespace-nowrap mr-1 mb-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">{flagLabel(f, data)}</span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
