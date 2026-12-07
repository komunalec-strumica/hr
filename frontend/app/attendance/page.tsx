"use client"

// Работно време → Ден: who came in and when, by department, for one day, and
// who swiped in the last 30 days but not that day. Data: Infogater, see
// directives/infogater-integration.md. Hours are indicative.

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import {
  DayPicker, DepartmentSelect, NameSearch, OriginLegend, SwipeTime, dayStatus, formatDate, matchesName, useLabels,
} from "@/components/attendance/format"
import { addDays, byEmployee, computeDays, hhmm, hours, isWeekend, type Day } from "@/lib/attendance"
import { loadRecent, loadSwipes, type Employee, type Reference } from "@/lib/attendance-data"

export default function AttendanceDayPage() {
  return (
    <Suspense>
      <AttendanceShell>{ref => <DayView data={ref} />}</AttendanceShell>
    </Suspense>
  )
}

interface Row { emp: Employee; day: Day }

function DayView({ data }: { data: Reference }) {
  const { t, weekdayShort, flagLabel } = useLabels()
  const router = useRouter()
  const params = useSearchParams()
  const date = params.get("date") ?? data.lastDate ?? new Date().toISOString().slice(0, 10)

  const [rows, setRows] = useState<Row[] | null>(null)
  const [recent, setRecent] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [dept, setDept] = useState("")
  const [query, setQuery] = useState("")

  useEffect(() => {
    let live = true
    setRows(null)
    setError(null)
    // A day before, for a night shift that ends this morning; a day after, for one that starts tonight.
    Promise.all([loadSwipes(addDays(date, -1), addDays(date, 1)), loadRecent(date, 30)])
      .then(([swipes, rec]) => {
        if (!live) return
        const out: Row[] = []
        for (const [id, list] of Array.from(byEmployee(swipes))) {
          const emp = data.employeeById.get(id)
          if (!emp) continue
          const day = computeDays(list, emp, data.ctx).get(date)
          if (day) out.push({ emp, day })
        }
        setRows(out)
        setRecent(rec)
      })
      .catch(e => { if (live) setError(e?.message ?? String(e)) })
    return () => { live = false }
  }, [date, data])

  const setDate = (d: string) => router.replace(`/attendance?date=${d}`)

  const groups = useMemo(() => {
    if (!rows) return []
    const present = new Set(rows.map(r => r.emp.id))
    const byDept = new Map<number | null, { present: Row[]; absent: Employee[] }>()
    const slot = (id: number | null) => {
      let g = byDept.get(id)
      if (!g) { g = { present: [], absent: [] }; byDept.set(id, g) }
      return g
    }
    for (const r of rows) {
      if (dept && String(r.emp.departmentId) !== dept) continue
      if (!matchesName(r.emp.name, query)) continue
      slot(r.emp.departmentId).present.push(r)
    }
    for (const id of Array.from(recent)) {
      const emp = data.employeeById.get(id)
      if (!emp || present.has(id) || emp.removedAt) continue
      if (dept && String(emp.departmentId) !== dept) continue
      if (!matchesName(emp.name, query)) continue
      slot(emp.departmentId).absent.push(emp)
    }
    for (const g of Array.from(byDept.values())) {
      g.present.sort((a, b) => a.day.swipes[0].t - b.day.swipes[0].t)
      g.absent.sort((a, b) => a.name.localeCompare(b.name, "mk"))
    }
    const name = (id: number | null) => (id !== null && data.departments.get(id)) || t("attendance.noDepartment")
    return Array.from(byDept.entries())
      .map(([id, g]) => ({ id, name: name(id), ...g }))
      .sort((a, b) => a.name.localeCompare(b.name, "mk"))
  }, [rows, recent, dept, query, data, t])

  const counts = useMemo(() => {
    let present = 0, noOut = 0, absent = 0
    for (const g of groups) {
      present += g.present.length
      absent += g.absent.length
      noOut += g.present.filter(r => r.day.flags.includes("missing")).length
    }
    return { present, noOut, absent }
  }, [groups])

  // Only the swipes the table shows: the first arrival and a closing departure.
  const marks = useMemo(() => {
    let typed = false, pending = false
    for (const { day } of rows ?? []) {
      const lastPair = day.pairs[day.pairs.length - 1]
      const shown = [day.swipes[0]]
      if (lastPair && lastPair.out === day.swipes[day.swipes.length - 1]) shown.push(lastPair.out)
      for (const s of shown) {
        if (s.flag === "typed") typed = true
        else if (s.flag === "pending") pending = true
      }
    }
    return { typed, pending }
  }, [rows])
  const general = data.ctx.holidays.get(date)?.find(h => h.community_id === null)
  const isLast = date === data.lastDate
  const departmentsSeen = useMemo(() => new Set<number | null>([
    ...(rows ?? []).map(r => r.emp.departmentId),
    ...Array.from(recent).map(id => data.employeeById.get(id)?.departmentId ?? null),
  ]), [rows, recent, data])

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <DayPicker date={date} max={data.lastDate} onChange={setDate} />
        <span className="text-sm text-gray-600 px-1">
          {weekdayShort(date)}, {formatDate(date)}
          {general && <span className="ml-2 text-purple-700">· {general.description}</span>}
          {!general && isWeekend(date) && <span className="ml-2 text-gray-400">· {t("attendance.weekend")}</span>}
        </span>
        <div className="flex-1" />
        <DepartmentSelect data={data} value={dept} onChange={setDept} only={departmentsSeen} />
        <NameSearch value={query} onChange={setQuery} />
      </div>

      {error && <p className="text-red-600 text-sm mb-3">{t("attendance.loadError", { error })}</p>}
      {!rows && !error && <p className="text-gray-500 text-sm">{t("attendance.loading")}</p>}

      {rows && (
        <>
          <div className="flex flex-wrap gap-2 mb-4 text-sm">
            <Stat label={t("attendance.present")} value={counts.present} tone="text-green-700" />
            <Stat label={t("attendance.noOut")} value={counts.noOut} tone="text-amber-700" />
            <Stat
              label={`${t("attendance.absent")}${isLast && data.dataUntil ? ` (${t("attendance.absentUntil", { time: data.dataUntil.slice(11, 16) })})` : ""}`}
              value={counts.absent}
              tone="text-gray-700"
              title={t("attendance.absentHint")}
            />
          </div>

          <OriginLegend {...marks} />
          {groups.length === 0 && <p className="text-gray-500 text-sm">{t("attendance.empty")}</p>}

          <div className="space-y-4">
            {groups.map(g => (
              <section key={String(g.id)} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                <header className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-gray-900">{g.name}</h2>
                  <p className="text-xs text-gray-500">
                    {t("attendance.present")} {g.present.length}
                    {g.absent.length > 0 && <> · {t("attendance.absent")} {g.absent.length}</>}
                  </p>
                </header>
                {g.present.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs text-gray-500 border-b border-gray-100">
                          <th className="px-4 py-2 font-medium">{t("attendance.employee")}</th>
                          <th className="px-2 py-2 font-medium">{t("attendance.in")}</th>
                          <th className="px-2 py-2 font-medium">{t("attendance.out")}</th>
                          <th className="px-2 py-2 font-medium text-right">{t("attendance.hours")}</th>
                          <th className="px-2 py-2 font-medium hidden sm:table-cell">{t("attendance.location")}</th>
                          <th className="px-4 py-2 font-medium">{t("attendance.status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {g.present.map(({ emp, day }) => {
                          const first = day.swipes[0]
                          const lastPair = day.pairs[day.pairs.length - 1]
                          const closed = lastPair && lastPair.out === day.swipes[day.swipes.length - 1]
                          const status = dayStatus(day, data, flagLabel, t("attendance.stillIn"))
                          return (
                            <tr key={emp.id} className="hover:bg-gray-50">
                              <td className="px-4 py-2">
                                <Link href={`/attendance/employees/${emp.id}?month=${date.slice(0, 7)}`} className="text-gray-900 hover:text-brand-500 hover:underline">
                                  {emp.name}
                                </Link>
                              </td>
                              <td className="px-2 py-2 tabular-nums"><SwipeTime s={first} /></td>
                              <td className="px-2 py-2 tabular-nums">{closed ? <SwipeTime s={lastPair.out} /> : "—"}</td>
                              <td className="px-2 py-2 tabular-nums text-right">{day.workedMin > 0 ? hours(day.workedMin) : "—"}</td>
                              <td className="px-2 py-2 text-gray-500 hidden sm:table-cell">{first.readerId !== null ? data.readers.get(first.readerId) ?? "" : ""}</td>
                              <td className="px-4 py-2 text-xs">
                                {status.map(s => (
                                  <span key={s} className={`inline-block mr-1 mb-0.5 px-1.5 py-0.5 rounded ${
                                    day.flags.length ? "bg-amber-50 text-amber-700" : day.open ? "bg-green-50 text-green-700" : "bg-blue-50 text-blue-700"
                                  }`}>{s}</span>
                                ))}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {g.absent.length > 0 && (
                  <div className="px-4 py-2.5 border-t border-gray-100 bg-gray-50">
                    <p className="text-xs text-gray-500 mb-1.5" title={t("attendance.absentHint")}>{t("attendance.absent")}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.absent.map(emp => (
                        <Link key={emp.id} href={`/attendance/employees/${emp.id}?month=${date.slice(0, 7)}`}
                          className="text-xs px-2 py-0.5 rounded-full bg-white border border-gray-200 text-gray-700 hover:border-brand-300">
                          {emp.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Stat({ label, value, tone, title }: { label: string; value: number; tone: string; title?: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-3 py-1.5" title={title}>
      <span className="text-gray-500">{label}</span> <span className={`font-semibold tabular-nums ${tone}`}>{value}</span>
    </div>
  )
}
