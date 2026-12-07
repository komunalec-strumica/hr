"use client"

// Промени: swipes someone edited, deleted or restored in
// Infogater, as the nightly sync found them, with the values before and after;
// swipes typed into Infogater rather than read from a reader; and reader swipes
// that never reached Infogater. Data: infogater.swipe_changes (migrations 130
// and 131), see directives/infogater-integration.md, "Change history".

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import {
  Chip, DepartmentSelect, NameSearch, Toolbar, formatDate, matchesName, thisMonth, useLabels, useMonthParam, type Tone,
} from "@/components/attendance/format"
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

const KIND_TONE: Record<ChangeKind, Tone> = { changed: "warn", deleted: "bad", restored: "info", added: "hot", missing: "note" }

/** The one set of values a change has when it isn't a before-and-after. */
function single(c: SwipeChange): SwipeChange["old"] | null {
  if (c.kind === "deleted" || c.kind === "missing") return c.old
  if (c.kind === "added") return c.new
  return null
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
  const { t, weekdayShort } = useLabels()
  const month = useMonthParam(thisMonth())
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
      <Toolbar
        left={<>
          <NameSearch value={query} onChange={setQuery} />
          <DepartmentSelect data={data} value={dept} onChange={setDept} only={seen} />
        </>}
        right={changes && <>
          <Chip label={t("attendance.changes.all")} value={rows.length} active={!kind} onClick={() => setKind("")} />
          {KINDS.filter(k => counts[k]).map(k => (
            <Chip key={k} label={t(`attendance.changes.kind.${k}`)} value={counts[k]} tone={KIND_TONE[k]}
              active={kind === k} onClick={() => setKind(kind === k ? "" : k)} />
          ))}
        </>}
      />
      <p className="page-note">{t("attendance.changes.hint")}</p>

      {error && <p className="text-bad text-sm">{t("attendance.loadError", { error })}</p>}
      {!changes && !error && <p className="muted text-sm">{t("app.loading")}</p>}
      {changes && shown.length === 0 && <p className="muted text-sm">{t("attendance.changes.empty")}</p>}

      {shown.length > 0 && (
        <div className="table-wrap" style={{ maxHeight: "calc(100dvh - 200px)" }}>
          <table className="data">
            <thead>
              <tr>
                <th>{t("attendance.changes.found")}</th>
                <th>{t("attendance.employee")}</th>
                <th>{t("attendance.department")}</th>
                <th>{t("attendance.changes.swipe")}</th>
                <th>{t("attendance.changes.change")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ c, emp, dept: d }) => {
                const swipeDate = c.swipedAt.slice(0, 10)
                const one = single(c)
                const fields = one
                  ? (["reader_id", "code"] as ChangeField[]).filter(f => f === "reader_id" || (one.code ?? 0) !== 0)
                  : FIELDS.filter(f => f in c.old || f in c.new)
                return (
                  <tr key={c.id} className="align-top">
                    <td className="fit tabular-nums text-ink-2 !align-top">{formatWhen(c.foundAt)}</td>
                    <td className="fit !align-top">
                      {emp
                        ? <Link href={`/attendance/employees/${emp.id}?month=${c.swipedAt.slice(0, 7)}`} className="name-link">{emp.name}</Link>
                        : <span className="muted">{c.employeeId === null ? "—" : `#${c.employeeId}`}</span>}
                    </td>
                    <td className="fit text-ink-2 !align-top">{d}</td>
                    <td className="fit tabular-nums !align-top">{weekdayShort(swipeDate)} {formatWhen(c.swipedAt)}</td>
                    <td className="!align-top">
                      <span className={`badge ${KIND_TONE[c.kind]} mr-2`}>{t(`attendance.changes.kind.${c.kind}`)}</span>
                      {fields.map(f => (
                        <div key={f} className="text-xs tabular-nums mt-0.5">
                          <span className="muted">{t(`attendance.changes.field.${f}`)}:</span>{" "}
                          {one
                            ? show(f, one[f], swipeDate)
                            : <>
                                <span className="line-through muted">{show(f, c.old[f], swipeDate)}</span>
                                {" → "}
                                <span className="font-semibold">{show(f, c.new[f], swipeDate)}</span>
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
