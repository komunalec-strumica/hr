"use client"

// Работно време → Ден: who came in and when on one day, and who swiped in the
// last 30 days but not that day, by department or all together. Data:
// Infogater and the card readers, see directives/infogater-integration.md.

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import {
  Chip, DayNav, DepartmentSelect, GroupRow, GroupToggle, NameSearch, OriginLegend, SwipeTime, Toolbar,
  dayStatus, matchesName, useDateParam, useGrouping, useLabels,
} from "@/components/attendance/format"
import { addDays, byEmployee, computeDays, hours, type Day } from "@/lib/attendance"
import { loadRecent, loadSwipes, type Employee, type Reference } from "@/lib/attendance-data"

export default function AttendanceDayPage() {
  return (
    <Suspense>
      <AttendanceShell center={ref => <DayNav data={ref} path="/attendance" />}>
        {ref => <DayView data={ref} />}
      </AttendanceShell>
    </Suspense>
  )
}

interface Row { emp: Employee; day: Day }
interface Group { id: number | null; name: string; present: Row[]; absent: Employee[] }

function DayView({ data }: { data: Reference }) {
  const { t, flagLabel } = useLabels()
  const date = useDateParam(data)
  const [grouping, setGrouping] = useGrouping()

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

  const deptName = (id: number | null) => (id !== null && data.departments.get(id)) || t("attendance.noDepartment")

  // Who is shown after the filters: present by arrival, absent by name.
  const { present, absent } = useMemo(() => {
    const present: Row[] = [], absent: Employee[] = []
    if (!rows) return { present, absent }
    const here = new Set(rows.map(r => r.emp.id))
    const keep = (emp: Employee) => (!dept || String(emp.departmentId) === dept) && matchesName(emp.name, query)
    for (const r of rows) if (keep(r.emp)) present.push(r)
    for (const id of Array.from(recent)) {
      const emp = data.employeeById.get(id)
      if (emp && !here.has(id) && !emp.removedAt && keep(emp)) absent.push(emp)
    }
    present.sort((a, b) => a.day.swipes[0].t - b.day.swipes[0].t || a.emp.name.localeCompare(b.emp.name, "mk"))
    absent.sort((a, b) => a.name.localeCompare(b.name, "mk"))
    return { present, absent }
  }, [rows, recent, dept, query, data])

  const groups = useMemo<Group[]>(() => {
    const byDept = new Map<number | null, Group>()
    const slot = (id: number | null) => {
      let g = byDept.get(id)
      if (!g) {
        g = { id, name: (id !== null && data.departments.get(id)) || t("attendance.noDepartment"), present: [], absent: [] }
        byDept.set(id, g)
      }
      return g
    }
    for (const r of present) slot(r.emp.departmentId).present.push(r)
    for (const e of absent) slot(e.departmentId).absent.push(e)
    return Array.from(byDept.values()).sort((a, b) => a.name.localeCompare(b.name, "mk"))
  }, [present, absent, data, t])

  // The dots' key, for the swipes the table shows: the first arrival and a closing departure.
  const marks = useMemo(() => {
    let typed = false, pending = false
    for (const { day } of present) {
      const lastPair = day.pairs[day.pairs.length - 1]
      const shown = [day.swipes[0]]
      if (lastPair && lastPair.out === day.swipes[day.swipes.length - 1]) shown.push(lastPair.out)
      for (const s of shown) {
        if (s.flag === "typed") typed = true
        else if (s.flag === "pending") pending = true
      }
    }
    return { typed, pending }
  }, [present])

  const departmentsSeen = useMemo(() => new Set<number | null>([
    ...(rows ?? []).map(r => r.emp.departmentId),
    ...Array.from(recent).map(id => data.employeeById.get(id)?.departmentId ?? null),
  ]), [rows, recent, data])

  const noOut = present.filter(r => r.day.flags.includes("missing")).length
  const isLast = date === data.lastDate
  const absentLabel = `${t("attendance.absent")}${isLast && data.dataUntil ? ` (${t("attendance.absentUntil", { time: data.dataUntil.slice(11, 16) })})` : ""}`

  const all = grouping === "all"
  const span = all ? 7 : 6
  const month = date.slice(0, 7)
  const th = "px-2 py-2 font-medium"
  const person = (emp: Employee) => (
    <Link href={`/attendance/employees/${emp.id}?month=${month}`} className="text-gray-900 hover:text-brand-500 hover:underline">{emp.name}</Link>
  )

  const presentRow = ({ emp, day }: Row) => {
    const first = day.swipes[0]
    const lastPair = day.pairs[day.pairs.length - 1]
    const closed = lastPair && lastPair.out === day.swipes[day.swipes.length - 1]
    const status = dayStatus(day, data, flagLabel, t("attendance.stillIn"))
    return (
      <tr key={emp.id} className="hover:bg-gray-50">
        <td className="px-4 py-2 whitespace-nowrap">{person(emp)}</td>
        {all && <td className="px-2 py-2 text-gray-500 whitespace-nowrap">{deptName(emp.departmentId)}</td>}
        <td className="px-2 py-2 tabular-nums"><SwipeTime s={first} /></td>
        <td className="px-2 py-2 tabular-nums">{closed ? <SwipeTime s={lastPair.out} /> : "—"}</td>
        <td className="px-2 py-2 tabular-nums text-right">{day.workedMin > 0 ? hours(day.workedMin) : "—"}</td>
        <td className="px-2 py-2 text-gray-500 whitespace-nowrap hidden sm:table-cell">{first.readerId !== null ? data.readers.get(first.readerId) ?? "" : ""}</td>
        <td className="px-4 py-2 text-xs">
          {status.map(s => (
            <span key={s} className={`inline-block whitespace-nowrap mr-1 mb-0.5 px-1.5 py-0.5 rounded ${
              day.flags.length ? "bg-amber-50 text-amber-700" : day.open ? "bg-green-50 text-green-700" : "bg-blue-50 text-blue-700"
            }`}>{s}</span>
          ))}
        </td>
      </tr>
    )
  }

  const absentRow = (list: Employee[], withLabel: boolean) => (
    <tr>
      <td colSpan={span} className="px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {withLabel && <span className="text-xs text-gray-500 mr-1" title={t("attendance.absentHint")}>{t("attendance.absent")}:</span>}
          {list.map(emp => (
            <Link key={emp.id} href={`/attendance/employees/${emp.id}?month=${month}`}
              className="text-xs px-2 py-0.5 rounded-full bg-gray-50 border border-gray-200 text-gray-700 hover:border-brand-300 hover:bg-white">
              {emp.name}
            </Link>
          ))}
        </div>
      </td>
    </tr>
  )

  return (
    <div>
      <Toolbar
        left={<>
          <NameSearch value={query} onChange={setQuery} />
          <DepartmentSelect data={data} value={dept} onChange={setDept} only={departmentsSeen} />
          <GroupToggle value={grouping} onChange={setGrouping} />
        </>}
        right={rows && <>
          <Chip label={t("attendance.present")} value={present.length} tone="text-green-700" />
          <Chip label={t("attendance.noOut")} value={noOut} tone="text-amber-700" />
          <Chip label={absentLabel} value={absent.length} tone="text-gray-700" title={t("attendance.absentHint")} />
        </>}
      />

      {error && <p className="text-red-600 text-sm mb-3">{t("attendance.loadError", { error })}</p>}
      {!rows && !error && <p className="text-gray-500 text-sm">{t("attendance.loading")}</p>}

      {rows && (
        <>
          <OriginLegend {...marks} />
          {present.length === 0 && absent.length === 0 && <p className="text-gray-500 text-sm">{t("attendance.empty")}</p>}
          {(present.length > 0 || absent.length > 0) && (
            <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                    <th className="px-4 py-2 font-medium">{t("attendance.employee")}</th>
                    {all && <th className={th}>{t("attendance.department")}</th>}
                    <th className={`${th} w-24`}>{t("attendance.in")}</th>
                    <th className={`${th} w-24`}>{t("attendance.out")}</th>
                    <th className={`${th} w-20 text-right`}>{t("attendance.hours")}</th>
                    <th className={`${th} hidden sm:table-cell`}>{t("attendance.location")}</th>
                    <th className="px-4 py-2 font-medium">{t("attendance.status")}</th>
                  </tr>
                </thead>
                {all ? (
                  <>
                    <tbody className="divide-y divide-gray-100">{present.map(presentRow)}</tbody>
                    {absent.length > 0 && (
                      <tbody>
                        <GroupRow span={span} name={absentLabel} detail={absent.length} />
                        {absentRow(absent, false)}
                      </tbody>
                    )}
                  </>
                ) : groups.map(g => (
                  <tbody key={String(g.id)} className="divide-y divide-gray-100">
                    <GroupRow span={span} name={g.name} detail={<>
                      {t("attendance.present")} {g.present.length}
                      {g.absent.length > 0 && <> · {t("attendance.absent")} {g.absent.length}</>}
                    </>} />
                    {g.present.map(presentRow)}
                    {g.absent.length > 0 && absentRow(g.absent, true)}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
