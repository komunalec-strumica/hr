"use client"

// Работно време → Месец: indicative monthly totals per employee. Data:
// Infogater, see directives/infogater-integration.md. Not for payroll.

import { Suspense, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Download } from "lucide-react"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import { DepartmentSelect, MonthPicker, NameSearch, matchesName, useLabels } from "@/components/attendance/format"
import { FULL_DAY_FROM, addDays, datesBetween, hours, monthBounds, totals, type Totals } from "@/lib/attendance"
import { logExport, useMonthDays, type Employee, type Reference } from "@/lib/attendance-data"
import { downloadSheet } from "@/lib/export"

export default function AttendanceMonthPage() {
  return (
    <Suspense>
      <AttendanceShell>{ref => <MonthView data={ref} />}</AttendanceShell>
    </Suspense>
  )
}

interface Row { emp: Employee; dept: string; tot: Totals }

function MonthView({ data }: { data: Reference }) {
  const { t, monthLabel } = useLabels()
  const router = useRouter()
  const params = useSearchParams()
  const maxMonth = data.lastDate?.slice(0, 7) ?? null
  const month = params.get("month") ?? maxMonth ?? new Date().toISOString().slice(0, 7)
  const { people, error } = useMonthDays(data, month)
  const rows = useMemo<Row[] | null>(() => {
    if (!people) return null
    const { first, last } = monthBounds(month)
    const dates = datesBetween(first, last)
    const countUntil = data.lastDate ? addDays(data.lastDate, -1) : null
    return people.map(p => ({ emp: p.emp, dept: p.dept, tot: totals(p.days, dates, p.emp, data.ctx, countUntil) }))
  }, [people, month, data])
  const [dept, setDept] = useState("")
  const [query, setQuery] = useState("")
  const [exportError, setExportError] = useState<string | null>(null)

  const fullDayCodes = data.codes.filter(c => c.code >= FULL_DAY_FROM)
  const shown = useMemo(() => (rows ?? []).filter(r =>
    (!dept || String(r.emp.departmentId) === dept) && matchesName(r.emp.name, query)), [rows, dept, query])
  const seen = useMemo(() => new Set<number | null>((rows ?? []).map(r => r.emp.departmentId)), [rows])

  async function exportSheet() {
    const header = [
      t("attendance.department"), t("attendance.persNo"), t("attendance.employee"), t("attendance.days"),
      t("attendance.worked"), t("attendance.overtime"), t("attendance.night"), t("attendance.weekend"), t("attendance.holiday"),
      ...fullDayCodes.map(c => c.description), t("attendance.missingDays"), t("attendance.noSwipeDays"),
    ]
    const h = (m: number) => Math.round(m / 60 * 100) / 100
    const body = shown.map(r => [
      r.dept, r.emp.persNo ?? "", r.emp.name, r.tot.daysPresent,
      h(r.tot.workedMin), h(r.tot.overtimeMin), h(r.tot.nightMin), h(r.tot.weekendMin), h(r.tot.holidayMin),
      ...fullDayCodes.map(c => r.tot.fullDays[c.code] ?? 0), r.tot.missingDays, r.tot.noSwipeWorkdays,
    ])
    setExportError(null)
    try {
      await logExport({ page: "month", month, department: dept || null, rows: body.length })
      await downloadSheet(`${t("attendance.title")} ${month}.xlsx`, month, header, body)
    } catch (e: any) {
      setExportError(t("attendance.exportFailed", { error: e?.message ?? String(e) }))
    }
  }

  const num = "px-2 py-2 tabular-nums text-right"
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <MonthPicker month={month} max={maxMonth} onChange={m => router.replace(`/attendance/month?month=${m}`)} />
        <span className="text-sm text-gray-600 px-1">{monthLabel(month)}</span>
        <div className="flex-1" />
        <DepartmentSelect data={data} value={dept} onChange={setDept} only={seen} />
        <NameSearch value={query} onChange={setQuery} />
        <button onClick={exportSheet} disabled={!shown.length}
          className="h-9 px-3 inline-flex items-center gap-1.5 text-sm rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40">
          <Download size={15} /> {t("attendance.export")}
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-4">{t("attendance.monthHint")}</p>
      {exportError && <p className="text-red-600 text-sm mb-3">{exportError}</p>}

      {error && <p className="text-red-600 text-sm">{t("attendance.loadError", { error })}</p>}
      {!rows && !error && <p className="text-gray-500 text-sm">{t("attendance.loading")}</p>}
      {rows && shown.length === 0 && <p className="text-gray-500 text-sm">{t("attendance.emptyMonth")}</p>}

      {shown.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                <th className="px-4 py-2 font-medium">{t("attendance.employee")}</th>
                <th className="px-2 py-2 font-medium">{t("attendance.department")}</th>
                <th className="px-2 py-2 font-medium text-right" title={t("attendance.daysHint")}>{t("attendance.days")}</th>
                <th className="px-2 py-2 font-medium text-right">{t("attendance.worked")}</th>
                <th className="px-2 py-2 font-medium text-right">{t("attendance.overtime")}</th>
                <th className="px-2 py-2 font-medium text-right">{t("attendance.night")}</th>
                <th className="px-2 py-2 font-medium text-right">{t("attendance.weekend")}</th>
                <th className="px-2 py-2 font-medium text-right">{t("attendance.holiday")}</th>
                {fullDayCodes.map(c => <th key={c.code} className="px-2 py-2 font-medium text-right">{c.description}</th>)}
                <th className="px-2 py-2 font-medium text-right">{t("attendance.missingDays")}</th>
                <th className="px-4 py-2 font-medium text-right" title={t("attendance.noSwipeHint")}>{t("attendance.noSwipeDays")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map(({ emp, dept: d, tot }) => (
                <tr key={emp.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2 whitespace-nowrap">
                    <Link href={`/attendance/employees/${emp.id}?month=${month}`} className="text-gray-900 hover:text-brand-500 hover:underline">{emp.name}</Link>
                  </td>
                  <td className="px-2 py-2 text-gray-500 whitespace-nowrap">{d}</td>
                  <td className={num}>{tot.daysPresent}</td>
                  <td className={`${num} font-medium`}>{hours(tot.workedMin)}</td>
                  <td className={num}>{tot.overtimeMin ? hours(tot.overtimeMin) : "—"}</td>
                  <td className={num}>{tot.nightMin ? hours(tot.nightMin) : "—"}</td>
                  <td className={num}>{tot.weekendMin ? hours(tot.weekendMin) : "—"}</td>
                  <td className={num}>{tot.holidayMin ? hours(tot.holidayMin) : "—"}</td>
                  {fullDayCodes.map(c => <td key={c.code} className={num}>{tot.fullDays[c.code] || "—"}</td>)}
                  <td className={`${num} ${tot.missingDays ? "text-amber-700" : ""}`}>{tot.missingDays || "—"}</td>
                  <td className={`${num} pr-4`}>{tot.noSwipeWorkdays || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > 0 && <p className="text-xs text-gray-400 mt-2">{t("attendance.people", { count: shown.length })}</p>}
    </div>
  )
}
