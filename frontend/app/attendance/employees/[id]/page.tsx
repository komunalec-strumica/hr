"use client"

// Работно време → one employee's month: every day with its swipes, the pairs
// as counted, and indicative hours. Data: Infogater, see
// directives/infogater-integration.md. Not for payroll.

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import { MonthPicker, OriginLegend, SwipeTime, dayStatus, flagsIn, formatDate, useLabels } from "@/components/attendance/format"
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
  const { t, weekdayShort, monthLabel, flagLabel } = useLabels()
  const router = useRouter()
  const params = useSearchParams()
  const { id } = useParams<{ id: string }>()
  const emp = data.employeeById.get(Number(id))
  const maxMonth = data.lastDate?.slice(0, 7) ?? null
  const month = params.get("month") ?? maxMonth ?? new Date().toISOString().slice(0, 7)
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

  if (!emp) return <p className="text-gray-500 text-sm">{t("attendance.notFound")}</p>

  const dept = (emp.departmentId !== null && data.departments.get(emp.departmentId)) || t("attendance.noDepartment")
  const fullDayCodes = data.codes.filter(c => c.code >= FULL_DAY_FROM)
  const codeName = (code: number) => data.ctx.codes.get(code)?.description ?? String(code)

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <Link href={`/attendance/month?month=${month}`} className="text-xs text-gray-500 hover:text-brand-500 inline-flex items-center gap-1 mb-1">
            <ArrowLeft size={12} /> {t("attendance.back")}
          </Link>
          <h2 className="text-lg font-semibold text-gray-900">{emp.name}</h2>
          <p className="text-xs text-gray-500">
            {dept}{emp.persNo !== null && <> · {t("attendance.persNo")} {emp.persNo}</>}
            {emp.removedAt && <span className="ml-2 text-red-600">{t("attendance.removed")}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <MonthPicker month={month} max={maxMonth} onChange={m => router.replace(`/attendance/employees/${emp.id}?month=${m}`)} />
          <span className="text-sm text-gray-600 px-1">{monthLabel(month)}</span>
        </div>
      </div>

      {error && <p className="text-red-600 text-sm">{t("attendance.loadError", { error })}</p>}
      {!days && !error && <p className="text-gray-500 text-sm">{t("attendance.loading")}</p>}

      {days && tot && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 mb-2">
            <Card label={t("attendance.days")} value={String(tot.daysPresent)} title={t("attendance.daysHint")} />
            <Card label={t("attendance.worked")} value={hours(tot.workedMin)} strong />
            <Card label={t("attendance.overtime")} value={hours(tot.overtimeMin)} />
            <Card label={t("attendance.night")} value={hours(tot.nightMin)} />
            <Card label={t("attendance.weekend")} value={hours(tot.weekendMin)} />
            <Card label={t("attendance.holiday")} value={hours(tot.holidayMin)} />
            <Card label={t("attendance.missingDays")} value={String(tot.missingDays)} warn={tot.missingDays > 0} />
            <Card label={t("attendance.noSwipeDays")} value={String(tot.noSwipeWorkdays)} title={t("attendance.noSwipeHint")} />
          </div>
          {fullDayCodes.some(c => tot.fullDays[c.code]) && (
            <p className="text-xs text-gray-600 mb-2">
              {fullDayCodes.filter(c => tot.fullDays[c.code]).map(c => `${c.description}: ${tot.fullDays[c.code]}`).join(" · ")}
            </p>
          )}
          <p className={`text-xs text-gray-500 ${marks?.typed || marks?.pending ? "mb-1" : "mb-4"}`}>{t("attendance.monthHint")}</p>
          {marks && <OriginLegend {...marks} />}

          <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                  <th className="px-4 py-2 font-medium">{t("attendance.date")}</th>
                  <th className="px-2 py-2 font-medium">{t("attendance.swipes")}</th>
                  <th className="px-2 py-2 font-medium text-right">{t("attendance.hours")}</th>
                  <th className="px-2 py-2 font-medium text-right">{t("attendance.overtime")}</th>
                  <th className="px-2 py-2 font-medium text-right">{t("attendance.night")}</th>
                  <th className="px-4 py-2 font-medium">{t("attendance.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {dates.map(date => {
                  const day = days.get(date)
                  const holiday = day?.holiday ?? holidayFor(date, emp, data.ctx)
                  const weekend = isWeekend(date)
                  const status = day ? dayStatus(day, data, flagLabel, t("attendance.stillIn")) : []
                  if (!day && !weekend && !holiday && countUntil && date <= countUntil) status.push(t("attendance.noSwipeDays"))
                  return (
                    <tr key={date} className={weekend || holiday ? "bg-gray-50" : ""}>
                      <td className="px-4 py-2 whitespace-nowrap tabular-nums">
                        <span className={weekend || holiday ? "text-gray-400" : "text-gray-700"}>{weekdayShort(date)}</span> {formatDate(date)}
                        {holiday && <span className="block text-[11px] text-purple-700">{holiday.description}</span>}
                      </td>
                      <td className="px-2 py-2 tabular-nums text-gray-700">
                        {day?.swipes.map((s, k) => (
                          <span key={k} className="inline-block mr-2" title={s.readerId !== null ? data.readers.get(s.readerId) : undefined}>
                            <SwipeTime s={s} />{s.code !== 0 && <span className="text-xs text-blue-700"> {codeName(s.code)}</span>}
                          </span>
                        ))}
                        {day && day.pairs.some(p => !p.fullDay && (p.from !== p.in.t || p.to !== p.out.t)) && (
                          <span className="block text-[11px] text-gray-400">
                            {t("attendance.rounded")}: {day.pairs.filter(p => !p.fullDay).map(p => `${hhmm(p.from)}–${hhmm(p.to)}`).join(", ")}
                          </span>
                        )}
                        {day && day.officialExitMin > 0 && (
                          <span className="block text-[11px] text-gray-400">{t("attendance.officialExit")}: {hours(day.officialExitMin)}</span>
                        )}
                      </td>
                      <td className="px-2 py-2 tabular-nums text-right font-medium">{day?.workedMin ? hours(day.workedMin) : day?.fullDayMin ? <span className="text-blue-700 font-normal">{hours(day.fullDayMin)}</span> : ""}</td>
                      <td className="px-2 py-2 tabular-nums text-right">{day?.overtimeMin ? hours(day.overtimeMin) : ""}</td>
                      <td className="px-2 py-2 tabular-nums text-right">{day?.nightMin ? hours(day.nightMin) : ""}</td>
                      <td className="px-4 py-2 text-xs">
                        {status.map(s => (
                          <span key={s} className={`inline-block mr-1 mb-0.5 px-1.5 py-0.5 rounded ${
                            day?.flags.length ? "bg-amber-50 text-amber-700" : day?.open ? "bg-green-50 text-green-700" : day ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-600"
                          }`}>{s}</span>
                        ))}
                      </td>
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

function Card({ label, value, strong, warn, title }: { label: string; value: string; strong?: boolean; warn?: boolean; title?: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-3 py-2" title={title}>
      <p className="text-[11px] text-gray-500">{label}</p>
      <p className={`tabular-nums ${strong ? "text-lg font-semibold text-brand-500" : "text-base font-medium text-gray-900"} ${warn ? "!text-amber-700" : ""}`}>{value}</p>
    </div>
  )
}
