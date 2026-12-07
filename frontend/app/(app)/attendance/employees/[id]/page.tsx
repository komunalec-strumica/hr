"use client"

// One employee's month: every day with its swipes, the pairs
// as counted, and indicative hours. Data: Infogater, see
// directives/infogater-integration.md. Not for payroll.

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import { OriginLegend, StatusBadges, SwipeTime, dayStatus, flagsIn, formatDate, useLabels, useMonthParam } from "@/components/attendance/format"
import { Tile } from "@/components/charts"
import {
  FULL_DAY_FROM, addDays, computeDays, datesBetween, hhmm, holidayFor, hours, isWeekend, monthBounds, totals,
  type Day,
} from "@/lib/attendance"
import { loadSwipes, type Reference } from "@/lib/attendance-data"

export default function AttendanceEmployeePage() {
  return (
    <Suspense>
      <AttendanceShell>{ref => <EmployeeMonth data={ref} />}</AttendanceShell>
    </Suspense>
  )
}

function EmployeeMonth({ data }: { data: Reference }) {
  const { t, weekdayShort, flagLabel } = useLabels()
  const { id } = useParams<{ id: string }>()
  const emp = data.employeeById.get(Number(id))
  const month = useMonthParam(data.lastDate?.slice(0, 7) ?? null)
  const { first, last } = monthBounds(month)

  const [days, setDays] = useState<Map<string, Day> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!emp) return
    let live = true
    setDays(null)
    setError(null)
    loadSwipes(addDays(first, -1), addDays(last, 1), emp.id)
      .then(list => { if (live) setDays(computeDays(list, emp, data.ctx)) })
      .catch(e => { if (live) setError(e?.message ?? String(e)) })
    return () => { live = false }
  }, [emp, first, last, data])

  const dates = useMemo(() => datesBetween(first, last), [first, last])
  const countUntil = data.lastDate ? addDays(data.lastDate, -1) : null
  const tot = useMemo(() => days && emp ? totals(days, dates, emp, data.ctx, countUntil) : null, [days, dates, emp, data, countUntil])
  const marks = useMemo(() => days ? flagsIn(Array.from(days.values()).filter(d => d.date >= first && d.date <= last)) : null, [days, first, last])

  if (!emp) return <p className="muted text-sm">{t("attendance.notFound")}</p>

  const dept = (emp.departmentId !== null && data.departments.get(emp.departmentId)) || t("attendance.noDepartment")
  const fullDayCodes = data.codes.filter(c => c.code >= FULL_DAY_FROM)
  const codeName = (code: number) => data.ctx.codes.get(code)?.description ?? String(code)

  return (
    <div>
      <div className="mb-3">
        <Link href={`/attendance/month?month=${month}`} className="text-xs muted hover:text-ink inline-flex items-center gap-1 mb-1">
          <ArrowLeft size={12} /> {t("attendance.back")}
        </Link>
        <h2 className="page-title">{emp.name}</h2>
        <p className="text-xs muted">
          {dept}{emp.persNo !== null && <> · {t("attendance.persNo")} {emp.persNo}</>}
          {emp.removedAt && <span className="badge bad ml-2">{t("attendance.removed")}</span>}
        </p>
      </div>

      {error && <p className="text-bad text-sm">{t("attendance.loadError", { error })}</p>}
      {!days && !error && <p className="muted text-sm">{t("attendance.loading")}</p>}

      {days && tot && (
        <>
          <div className="tiles">
            <Tile value={tot.daysPresent} label={t("attendance.days")} title={t("attendance.daysHint")} />
            <Tile value={hours(tot.workedMin)} label={t("attendance.worked")} />
            <Tile value={hours(tot.overtimeMin)} label={t("attendance.overtime")} />
            <Tile value={hours(tot.nightMin)} label={t("attendance.night")} />
            <Tile value={hours(tot.weekendMin)} label={t("attendance.weekend")} />
            <Tile value={hours(tot.holidayMin)} label={t("attendance.holiday")} />
            <Tile value={tot.missingDays} label={t("attendance.missingDays")} />
            <Tile value={tot.noSwipeWorkdays} label={t("attendance.noSwipeDays")} title={t("attendance.noSwipeHint")} />
          </div>
          {fullDayCodes.some(c => tot.fullDays[c.code]) && (
            <p className="text-xs text-ink-2 mb-2">
              {fullDayCodes.filter(c => tot.fullDays[c.code]).map(c => `${c.description}: ${tot.fullDays[c.code]}`).join(" · ")}
            </p>
          )}
          <p className="page-note" style={{ marginBottom: marks?.typed || marks?.pending ? 4 : 12 }}>{t("attendance.monthHint")}</p>
          {marks && <OriginLegend {...marks} />}

          <div className="table-wrap free">
            <table className="data">
              <thead>
                <tr>
                  <th>{t("attendance.date")}</th>
                  <th>{t("attendance.swipes")}</th>
                  <th className="num fit">{t("attendance.hours")}</th>
                  <th className="num fit">{t("attendance.overtime")}</th>
                  <th className="num fit">{t("attendance.night")}</th>
                  <th>{t("attendance.status")}</th>
                </tr>
              </thead>
              <tbody>
                {dates.map(date => {
                  const day = days.get(date)
                  const holiday = day?.holiday ?? holidayFor(date, emp, data.ctx)
                  const weekend = isWeekend(date)
                  const status = day ? dayStatus(day, data, flagLabel, t("attendance.stillIn")) : []
                  if (!day && !weekend && !holiday && countUntil && date <= countUntil) status.push(t("attendance.noSwipeDays"))
                  return (
                    <tr key={date} className={weekend || holiday ? "off" : ""}>
                      <td className="fit tabular-nums">
                        <span className={weekend || holiday ? "muted" : "text-ink-2"}>{weekdayShort(date)}</span> {formatDate(date)}
                        {holiday && <span className="block text-[11px] text-note">{holiday.description}</span>}
                      </td>
                      <td className="tabular-nums">
                        {day?.swipes.map((s, k) => (
                          <span key={k} className="inline-block mr-2" title={s.readerId !== null ? data.readers.get(s.readerId) : undefined}>
                            <SwipeTime s={s} />{s.code !== 0 && <span className="text-xs text-info"> {codeName(s.code)}</span>}
                          </span>
                        ))}
                        {day && day.pairs.some(p => !p.fullDay && (p.from !== p.in.t || p.to !== p.out.t)) && (
                          <span className="block text-[11px] muted">
                            {t("attendance.rounded")}: {day.pairs.filter(p => !p.fullDay).map(p => `${hhmm(p.from)}–${hhmm(p.to)}`).join(", ")}
                          </span>
                        )}
                        {day && day.officialExitMin > 0 && (
                          <span className="block text-[11px] muted">{t("attendance.officialExit")}: {hours(day.officialExitMin)}</span>
                        )}
                      </td>
                      <td className="num fit font-semibold">{day?.workedMin ? hours(day.workedMin) : day?.fullDayMin ? <span className="text-info font-normal">{hours(day.fullDayMin)}</span> : ""}</td>
                      <td className="num fit">{day?.overtimeMin ? hours(day.overtimeMin) : ""}</td>
                      <td className="num fit">{day?.nightMin ? hours(day.nightMin) : ""}</td>
                      <td className="fit"><StatusBadges day={day} labels={status} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
