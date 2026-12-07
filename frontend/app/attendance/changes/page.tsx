"use client"

// Работно време → Промени: swipes someone edited, deleted or restored in
// Infogater, as the nightly sync found them, with the values before and after;
// swipes typed into Infogater rather than read from a reader; and reader swipes
// that never reached Infogater. Data: infogater.swipe_changes (migrations 130
// and 131), see directives/infogater-integration.md, "Change history".

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import { DepartmentSelect, MonthPicker, NameSearch, formatDate, matchesName, useLabels } from "@/components/attendance/format"
import { monthBounds } from "@/lib/attendance"
import {
  loadChanges, type ChangeField, type ChangeKind, type Employee, type Reference, type SwipeChange,
} from "@/lib/attendance-data"

export default function AttendanceChangesPage() {
  return (
    <Suspense>
      <AttendanceShell>{ref => <ChangesView data={ref} />}</AttendanceShell>
    </Suspense>
  )
}

const KINDS: ChangeKind[] = ["added", "changed", "deleted", "missing", "restored"]
const FIELDS: ChangeField[] = ["swiped_at", "employee_id", "code", "reader_id", "card_no", "note", "link_id"]

const KIND_STYLE: Record<ChangeKind, string> = {
  changed: "bg-amber-50 text-amber-800",
  deleted: "bg-red-50 text-red-700",
  restored: "bg-blue-50 text-blue-700",
  added: "bg-orange-100 text-orange-800",
  missing: "bg-purple-50 text-purple-700",
}

/** The one set of values a change has when it isn't a before-and-after. */
function single(c: SwipeChange): SwipeChange["old"] | null {
  if (c.kind === "deleted" || c.kind === "missing") return c.old
  if (c.kind === "added") return c.new
  return null
}

/** This month in the browser's time zone, as "YYYY-MM". */
function thisMonth(): string {
  return new Date().toLocaleDateString("sv-SE").slice(0, 7)
}

function employeeOf(data: Reference, id: unknown): Employee | undefined {
  return typeof id === "number" ? data.employeeById.get(id) : undefined
}

/** "YYYY-MM-DDTHH:MM:SS" → "30.11.2026 07:38:12", or just the time when the date is `sameDate`. */
function formatWhen(at: string, sameDate?: string): string {
  const time = at.slice(11, 19)
  return sameDate && at.slice(0, 10) === sameDate ? time : `${formatDate(at.slice(0, 10))} ${time}`
}

function ChangesView({ data }: { data: Reference }) {
  const { t, weekdayShort, monthLabel } = useLabels()
  const router = useRouter()
  const params = useSearchParams()
  const maxMonth = thisMonth()
  const month = params.get("month") ?? maxMonth
  const [changes, setChanges] = useState<SwipeChange[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dept, setDept] = useState("")
  const [query, setQuery] = useState("")
  const [kind, setKind] = useState<ChangeKind | "">("")

  useEffect(() => {
    let live = true
    setChanges(null)
    setError(null)
    const { first, last } = monthBounds(month)
    loadChanges(first, last)
      .then(rows => { if (live) setChanges(rows) })
      .catch(e => { if (live) setError(e?.message ?? String(e)) })
    return () => { live = false }
  }, [month])

  const employee = (id: unknown): Employee | undefined => employeeOf(data, id)

  const rows = useMemo(() => (changes ?? []).map(c => {
    const emp = employeeOf(data, c.employeeId)
    const after = employeeOf(data, c.new.employee_id)
    const dept = (emp?.departmentId != null && data.departments.get(emp.departmentId)) || ""
    return { c, emp, after, dept }
  }), [changes, data])

  const shown = useMemo(() => rows.filter(r =>
    (!kind || r.c.kind === kind)
    && (!dept || String(r.emp?.departmentId ?? "") === dept)
    && (matchesName(r.emp?.name ?? "", query) || (!!r.after && matchesName(r.after.name, query)))),
  [rows, kind, dept, query])

  const counts = useMemo(() => {
    const n: Record<string, number> = {}
    for (const r of rows) n[r.c.kind] = (n[r.c.kind] ?? 0) + 1
    return n
  }, [rows])
  const seen = useMemo(() => new Set<number | null>(rows.map(r => r.emp?.departmentId ?? null)), [rows])

  /** One value of a field, as people read it. */
  const show = (field: ChangeField, v: string | number | null | undefined, swipeDate: string): string => {
    if (v === null || v === undefined || v === "") return "—"
    switch (field) {
      case "swiped_at": return formatWhen(String(v), swipeDate)
      case "employee_id": return employee(v)?.name ?? `#${v}`
      case "reader_id": return data.readers.get(Number(v)) ?? `#${v}`
      case "code": {
        const desc = data.ctx.codes.get(Number(v))?.description
        return desc ? `${v} · ${desc}` : String(v)
      }
      default: return String(v)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <MonthPicker month={month} max={maxMonth} onChange={m => router.replace(`/attendance/changes?month=${m}`)} />
        <span className="text-sm text-gray-600 px-1">{monthLabel(month)}</span>
        <div className="flex-1" />
        <select value={kind} onChange={e => setKind(e.target.value as ChangeKind | "")}
          className="h-9 px-3 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500">
          <option value="">{t("attendance.changes.all")} ({rows.length})</option>
          {KINDS.filter(k => counts[k]).map(k => <option key={k} value={k}>{t(`attendance.changes.kind.${k}`)} ({counts[k]})</option>)}
        </select>
        <DepartmentSelect data={data} value={dept} onChange={setDept} only={seen} />
        <NameSearch value={query} onChange={setQuery} />
      </div>
      <p className="text-xs text-gray-500 mb-4">{t("attendance.changes.hint")}</p>

      {error && <p className="text-red-600 text-sm">{t("attendance.loadError", { error })}</p>}
      {!changes && !error && <p className="text-gray-500 text-sm">{t("app.loading")}</p>}
      {changes && shown.length === 0 && <p className="text-gray-500 text-sm">{t("attendance.changes.empty")}</p>}

      {shown.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                <th className="px-4 py-2 font-medium">{t("attendance.changes.found")}</th>
                <th className="px-2 py-2 font-medium">{t("attendance.employee")}</th>
                <th className="px-2 py-2 font-medium">{t("attendance.department")}</th>
                <th className="px-2 py-2 font-medium">{t("attendance.changes.swipe")}</th>
                <th className="px-4 py-2 font-medium">{t("attendance.changes.change")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map(({ c, emp, dept: d }) => {
                const swipeDate = c.swipedAt.slice(0, 10)
                const one = single(c)
                const fields = one
                  ? (["reader_id", "code"] as ChangeField[]).filter(f => f === "reader_id" || (one.code ?? 0) !== 0)
                  : FIELDS.filter(f => f in c.old || f in c.new)
                return (
                  <tr key={c.id} className="hover:bg-gray-50 align-top">
                    <td className="px-4 py-2 whitespace-nowrap tabular-nums text-gray-600">{formatWhen(c.foundAt)}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {emp
                        ? <Link href={`/attendance/employees/${emp.id}?month=${c.swipedAt.slice(0, 7)}`} className="text-gray-900 hover:text-brand-500 hover:underline">{emp.name}</Link>
                        : <span className="text-gray-500">{c.employeeId === null ? "—" : `#${c.employeeId}`}</span>}
                    </td>
                    <td className="px-2 py-2 text-gray-500 whitespace-nowrap">{d}</td>
                    <td className="px-2 py-2 whitespace-nowrap tabular-nums">{weekdayShort(swipeDate)} {formatWhen(c.swipedAt)}</td>
                    <td className="px-4 py-2">
                      <span className={`inline-block mr-2 mb-0.5 px-1.5 py-0.5 rounded text-xs ${KIND_STYLE[c.kind]}`}>
                        {t(`attendance.changes.kind.${c.kind}`)}
                      </span>
                      {fields.map(f => (
                        <div key={f} className="text-xs text-gray-700 tabular-nums">
                          <span className="text-gray-500">{t(`attendance.changes.field.${f}`)}:</span>{" "}
                          {one
                            ? show(f, one[f], swipeDate)
                            : <>
                                <span className="line-through text-gray-500">{show(f, c.old[f], swipeDate)}</span>
                                {" → "}
                                <span className="font-medium">{show(f, c.new[f], swipeDate)}</span>
                              </>}
                        </div>
                      ))}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
