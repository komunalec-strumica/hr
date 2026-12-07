"use client"

// Работно време → Месец: indicative monthly totals per employee, by department
// or all together. Data: Infogater and the card readers, see
// directives/infogater-integration.md. Not for payroll.

import { Suspense, useMemo, useState } from "react"
import Link from "next/link"
import { Download } from "lucide-react"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import {
  Chip, DepartmentSelect, GroupRow, GroupToggle, MonthNav, NameSearch, Toolbar, matchesName, useGrouping, useLabels,
  useMonthParam,
} from "@/components/attendance/format"
import { FULL_DAY_FROM, addDays, datesBetween, hours, monthBounds, totals, type Totals } from "@/lib/attendance"
import { logExport, useMonthDays, type Employee, type Reference } from "@/lib/attendance-data"
import { downloadSheet } from "@/lib/export"

export default function AttendanceMonthPage() {
  return (
    <Suspense>
      <AttendanceShell center={ref => <MonthNav path="/attendance/month" max={ref.lastDate?.slice(0, 7) ?? null} />}>
        {ref => <MonthView data={ref} />}
      </AttendanceShell>
    </Suspense>
  )
}

interface Row { emp: Employee; dept: string; tot: Totals }

function MonthView({ data }: { data: Reference }) {
  const { t } = useLabels()
  const month = useMonthParam(data.lastDate?.slice(0, 7) ?? null)
  const [grouping, setGrouping] = useGrouping()
  const { people, error } = useMonthDays(data, month)
  const rows = useMemo<Row[] | null>(() => {
    if (!people) return null
    const { first, last } = monthBounds(month)
    const dates = datesBetween(first, last)
    const countUntil = data.lastDate ? addDays(data.lastDate, -1) : null
    return people.map(p => ({ emp: p.emp, dept: p.dept || t("attendance.noDepartment"), tot: totals(p.days, dates, p.emp, data.ctx, countUntil) }))
  }, [people, month, data, t])
  const [dept, setDept] = useState("")
  const [query, setQuery] = useState("")
  const [exportError, setExportError] = useState<string | null>(null)

  const fullDayCodes = data.codes.filter(c => c.code >= FULL_DAY_FROM)
  const all = grouping === "all"

  // After the filters: by name when all together, by department then name when grouped.
  const shown = useMemo(() => (rows ?? [])
    .filter(r => (!dept || String(r.emp.departmentId) === dept) && matchesName(r.emp.name, query))
    .sort((a, b) => (all ? 0 : a.dept.localeCompare(b.dept, "mk")) || a.emp.name.localeCompare(b.emp.name, "mk")),
  [rows, dept, query, all])
  const groups = useMemo(() => {
    const out: { name: string; rows: Row[] }[] = []
    for (const r of shown) {
      if (!out.length || out[out.length - 1].name !== r.dept) out.push({ name: r.dept, rows: [] })
      out[out.length - 1].rows.push(r)
    }
    return out
  }, [shown])
  const seen = useMemo(() => new Set<number | null>((rows ?? []).map(r => r.emp.departmentId)), [rows])
  const sum = (list: Row[], f: (t: Totals) => number) => list.reduce((n, r) => n + f(r.tot), 0)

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

  const span = (all ? 10 : 9) + fullDayCodes.length
  const th = "px-2 py-2 font-medium text-right"
  const num = "px-2 py-2 tabular-nums text-right"
  const row = ({ emp, dept: d, tot }: Row) => (
    <tr key={emp.id} className="hover:bg-gray-50">
      <td className="px-4 py-2 whitespace-nowrap">
        <Link href={`/attendance/employees/${emp.id}?month=${month}`} className="text-gray-900 hover:text-brand-500 hover:underline">{emp.name}</Link>
      </td>
      {all && <td className="px-2 py-2 text-gray-500 whitespace-nowrap">{d}</td>}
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
  )

  return (
    <div>
      <Toolbar
        left={<>
          <NameSearch value={query} onChange={setQuery} />
          <DepartmentSelect data={data} value={dept} onChange={setDept} only={seen} />
          <GroupToggle value={grouping} onChange={setGrouping} />
        </>}
        right={<>
          {rows && <>
            <Chip label={t("attendance.employees")} value={shown.length} />
            <Chip label={t("attendance.worked")} value={hours(sum(shown, x => x.workedMin))} tone="text-brand-500" />
            <Chip label={t("attendance.missingDays")} value={sum(shown, x => x.missingDays)} tone="text-amber-700" />
          </>}
          <button onClick={exportSheet} disabled={!shown.length}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-sm rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-brand-500 disabled:opacity-40">
            <Download size={15} /> {t("attendance.export")}
          </button>
        </>}
      />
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
                {all && <th className="px-2 py-2 font-medium">{t("attendance.department")}</th>}
                <th className={th} title={t("attendance.daysHint")}>{t("attendance.days")}</th>
                <th className={th}>{t("attendance.worked")}</th>
                <th className={th}>{t("attendance.overtime")}</th>
                <th className={th}>{t("attendance.night")}</th>
                <th className={th}>{t("attendance.weekend")}</th>
                <th className={th}>{t("attendance.holiday")}</th>
                {fullDayCodes.map(c => <th key={c.code} className={th}>{c.description}</th>)}
                <th className={th}>{t("attendance.missingDays")}</th>
                <th className={`${th} pr-4`} title={t("attendance.noSwipeHint")}>{t("attendance.noSwipeDays")}</th>
              </tr>
            </thead>
            {all
              ? <tbody className="divide-y divide-gray-100">{shown.map(row)}</tbody>
              : groups.map(g => (
                  <tbody key={g.name} className="divide-y divide-gray-100">
                    <GroupRow span={span} name={g.name}
                      detail={`${t("attendance.people", { count: g.rows.length })} · ${hours(sum(g.rows, x => x.workedMin))}`} />
                    {g.rows.map(row)}
                  </tbody>
                ))}
          </table>
        </div>
      )}
    </div>
  )
}
