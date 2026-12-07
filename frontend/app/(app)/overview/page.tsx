"use client"

// Преглед: what the app opens on. One day at a glance (the last day of data,
// or the one picked in the header): who is in, by department, how the last two
// weeks went, when people arrived, and what needs a look. Laid out like the
// Structure app's overview. The figures come from lib/analytics.ts and are
// indicative, not for payroll; see directives/infogater-integration.md.

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import { count, formatDate, shortDate, useDateParam, useLabels } from "@/components/attendance/format"
import { BarRow, Columns, Legend, Panel, Tile, markPeaks, type Col } from "@/components/charts"
import { addDays, datesBetween, hhmm, hours } from "@/lib/attendance"
import { arrival, atWork, dailyStats, histogram, mondayOf, periodStats, weekRows, type PersonDays } from "@/lib/analytics"
import { loadPeopleDays, loadRecent, type Employee, type Reference } from "@/lib/attendance-data"

export default function OverviewPage() {
  return (
    <Suspense>
      <AttendanceShell>{ref => <Overview data={ref} />}</AttendanceShell>
    </Suspense>
  )
}

interface Loaded { date: string; people: PersonDays<Employee>[]; recent: Set<number> }

const TREND_DAYS = 14

function Overview({ data }: { data: Reference }) {
  const { t, weekdayShort, monthLabel } = useLabels()
  const date = useDateParam(data)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setError(null)
    // From the start of the month or two weeks back, whichever is earlier, and a day either side for night shifts.
    const monthFirst = `${date.slice(0, 7)}-01`, twoWeeks = addDays(date, -TREND_DAYS)
    const from = monthFirst < twoWeeks ? monthFirst : twoWeeks
    Promise.all([loadPeopleDays(data, addDays(from, -1), addDays(date, 1)), loadRecent(date, 30)])
      .then(([people, recent]) => { if (live) setLoaded({ date, people, recent }) })
      .catch(e => { if (live) setError(e?.message ?? String(e)) })
    return () => { live = false }
  }, [date, data])

  const o = useMemo(() => {
    if (!loaded) return null
    const { date: D, people, recent } = loaded
    const ctx = data.ctx
    const isLast = D === data.lastDate
    const judgeUntil = data.lastDate ? addDays(data.lastDate, -1) : null
    const deptName = (id: number | null) => (id !== null && data.departments.get(id)) || t("attendance.noDepartment")

    // The day, counted as on Ден: here = a swipe that day; expected = here, plus those who swiped in the 30 days before.
    const here = people.filter(p => p.days.has(D))
    const hereIds = new Set(here.map(p => p.emp.id))
    const absent: Employee[] = []
    for (const id of Array.from(recent)) {
      const emp = data.employeeById.get(id)
      if (emp && !hereIds.has(id) && !emp.removedAt) absent.push(emp)
    }
    const expected = here.length + absent.length
    const today = dailyStats(people, [D], ctx)[0]

    // By department, that day.
    const depts = new Map<number | null, { id: number | null; name: string; present: number; expected: number }>()
    const slot = (id: number | null) => {
      let g = depts.get(id)
      if (!g) { g = { id, name: deptName(id), present: 0, expected: 0 }; depts.set(id, g) }
      return g
    }
    for (const p of here) { const g = slot(p.emp.departmentId); g.present++; g.expected++ }
    for (const e of absent) slot(e.departmentId).expected++
    const byDept = Array.from(depts.values()).sort((a, b) => a.name.localeCompare(b.name, "mk"))

    // The last two weeks, day by day, and by department.
    const trendDates = datesBetween(addDays(D, -(TREND_DAYS - 1)), D)
    const trend = dailyStats(people, trendDates, ctx)
    const heat = byDept.map(g => {
      const members = people.filter(p => p.emp.departmentId === g.id)
      const cells = trendDates.map(d => members.reduce((n, p) => { const day = p.days.get(d); return n + (day && atWork(day, ctx) ? 1 : 0) }, 0))
      // The department's size, to shade by: everyone expected that day, or seen in the two weeks.
      const size = Math.max(g.expected, members.filter(p => trendDates.some(d => p.days.has(d))).length, 1)
      return { ...g, cells, size }
    }).filter(g => g.cells.some(n => n > 0))

    // When people arrived that day, in quarter hours from 04:00 to 10:00.
    const arrivals: number[] = []
    for (const p of here) { const a = arrival(p.days.get(D)!, ctx); if (a !== null) arrivals.push(a) }
    const arrived = histogram(arrivals, 4 * 60, 10 * 60, 15)

    // The month so far.
    const month = D.slice(0, 7)
    const monthDates = datesBetween(`${month}-01`, D)
    const monthStats = periodStats(people, monthDates, ctx, judgeUntil)
    const flagged = { all: 0, missing: 0, too_long: 0 }
    for (const p of people) for (const d of monthDates) {
      const day = p.days.get(d)
      if (!day?.flags.length) continue
      flagged.all++
      if (day.flags.includes("missing")) flagged.missing++
      if (day.flags.includes("too_long")) flagged.too_long++
    }

    // The last whole week against the norm.
    const monday = mondayOf(D)
    const lastWeek = { start: addDays(monday, -7), end: addDays(monday, -1) }
    const week = weekRows(people, lastWeek, ctx, judgeUntil)

    return {
      D, isLast, here: here.length, absent: absent.length, expected, today, byDept, trendDates, trend, heat, arrived,
      arrivals: arrivals.length, month, monthStats, flagged, lastWeek,
      short: week.filter(r => r.verdict === "short").length, gaps: week.filter(r => r.verdict === "gaps").length,
    }
  }, [loaded, data, t])

  if (error) return <p className="text-bad text-sm">{t("attendance.loadError", { error })}</p>
  if (!o) return <p className="muted text-sm">{t("attendance.loading")}</p>

  const { D } = o
  const dayLabel = `${weekdayShort(D)} ${formatDate(D)}`
  const pct = (a: number, b: number) => (b ? Math.round(a / b * 100) : 0)
  const until = data.dataUntil?.slice(11, 16) ?? ""

  const trendCols: Col[] = markPeaks(o.trend.map(s => ({
    key: s.date,
    name: `${weekdayShort(s.date)} ${formatDate(s.date)}`,
    label: `${weekdayShort(s.date)}\n${s.date.slice(8, 10)}`,
    value: s.present,
    muted: s.off,
    href: `/attendance?date=${s.date}`,
    tip: `${weekdayShort(s.date)} ${formatDate(s.date)}${s.holiday ? ` · ${s.holiday}` : ""}\n${t("overview.tipPresent", { n: s.present })}\n${t("overview.tipHours", { h: count(s.workedMin / 60), n: s.counted })}`,
  })))

  const arrivalCols: Col[] = markPeaks(o.arrived.bins.map(b => ({
    key: String(b.from),
    name: `${hhmm(b.from)}–${hhmm(b.from + 15)}`,
    label: b.from % 60 === 0 ? hhmm(b.from).slice(0, 2) : "",
    value: b.count,
    tip: `${hhmm(b.from)}–${hhmm(b.from + 15)}\n${t("overview.tipArrivals", { n: b.count })}`,
  })))

  return (
    <div className={loaded?.date !== date ? "opacity-60 transition-opacity" : "transition-opacity"}>
      <div className="tiles">
        <Tile value={o.here} label={t("attendance.present")} href={`/attendance?date=${D}`}
          sub={t("overview.presentSub", { pct: pct(o.here, o.expected), n: o.expected })} />
        {o.isLast
          ? <Tile value={o.today.open} label={t("overview.atWork")} href={`/attendance?date=${D}`} sub={t("overview.atWorkSub", { time: until })} />
          : <Tile value={o.today.noExit} label={t("attendance.noOut")} href={`/attendance?date=${D}`} sub={t("overview.noOutSub")} />}
        <Tile value={o.absent} label={t("attendance.absent")} href={`/attendance?date=${D}`} sub={t("overview.absentSub")} />
        <Tile value={count(o.today.workedMin / 60)} unit={t("overview.h")} label={t("overview.hoursDay")}
          sub={o.today.counted ? t("overview.hoursDaySub", { avg: hours(o.today.workedMin / o.today.counted), n: o.today.counted }) : t("overview.hoursDayNone")} />
        <Tile value={count(o.monthStats.workedMin / 60)} unit={t("overview.h")} label={monthLabel(o.month)} href={`/analytics?month=${o.month}`}
          sub={t("overview.monthSub", {
            pct: o.monthStats.attendance === null ? "—" : Math.round(o.monthStats.attendance * 100),
            avg: o.monthStats.avgDayMin === null ? "—" : hours(o.monthStats.avgDayMin),
          })} />
        <Tile value={o.short} label={t("overview.short")} href={`/analytics?month=${o.lastWeek.end.slice(0, 7)}#weeks`}
          sub={t("overview.shortSub", { from: shortDate(o.lastWeek.start), to: shortDate(o.lastWeek.end), n: o.gaps })} />
        <Tile value={o.flagged.all} label={t("attendance.tabs.flags")} href={`/attendance/flags?month=${o.month}`}
          sub={t("overview.flagsSub", { a: o.flagged.missing, b: o.flagged.too_long })} />
      </div>

      <div className="grid2">
        <Panel title={t("overview.byDept")} sub={dayLabel}>
          {o.byDept.length === 0 && <p className="muted text-sm">{t("attendance.empty")}</p>}
          {o.byDept.map(g => (
            <BarRow key={String(g.id)} name={g.name} share={g.expected ? g.present / g.expected : 0} value={`${g.present} / ${g.expected}`}
              href={`/attendance?date=${D}${g.id === null ? "" : `&dept=${g.id}`}`}
              tip={`${g.name}\n${t("overview.tipDept", { a: g.present, b: g.expected, pct: pct(g.present, g.expected) })}`} />
          ))}
        </Panel>

        <Panel title={t("overview.trend")} sub={t("overview.trendSub", { n: TREND_DAYS })}>
          <Legend items={[{ label: t("overview.workday"), color: "var(--s1)" }, { label: t("overview.offDay"), color: "var(--s-none)" }]} />
          <Columns data={trendCols} caption={t("overview.trend")} valueHead={t("attendance.present")} />
          <h2 style={{ marginTop: 16 }}>{t("overview.arrivals")}<small>{dayLabel} · {t("overview.arrivalsSub")}</small></h2>
          <Columns data={arrivalCols} caption={t("overview.arrivals")} valueHead={t("attendance.employees")} height={110} />
          {(o.arrived.before > 0 || o.arrived.after > 0) && (
            <p className="muted text-xs mt-2">{t("overview.arrivalsRest", { before: o.arrived.before, after: o.arrived.after })}</p>
          )}
        </Panel>
      </div>

      <Panel title={t("overview.heat")} sub={t("overview.trendSub", { n: TREND_DAYS })}
        right={<span className="ramp"><span>{t("overview.heatFew")}</span>{[0, 1, 2, 3, 4].map(k => <i key={k} style={{ background: `var(--q${k})` }} />)}<span>{t("overview.heatAll")}</span></span>}>
        <div className="scroll-x">
          <table className="heat">
            <thead>
              <tr>
                <th />
                {o.trendDates.map((d, k) => (
                  <th key={d} className={o.trend[k].off ? "off" : ""} title={o.trend[k].holiday ?? undefined}>{weekdayShort(d)}<br />{d.slice(8, 10)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {o.heat.map(g => (
                <tr key={String(g.id)}>
                  <th className="r" title={g.name} scope="row">{g.name}</th>
                  {g.cells.map((n, k) => {
                    const d = o.trendDates[k]
                    const step = n ? Math.min(4, Math.floor(4.999 * n / g.size)) : -1
                    const style = { background: step < 0 ? "var(--q-none)" : `var(--q${step})`, color: step >= 3 ? "var(--surface)" : "var(--text)" }
                    const tip = `${g.name} · ${weekdayShort(d)} ${formatDate(d)}\n${t("overview.tipHeat", { a: n, b: g.size })}`
                    return (
                      <td key={d}>
                        {n
                          ? <Link href={`/attendance?date=${d}${g.id === null ? "" : `&dept=${g.id}`}`} style={style} data-tip={tip}>{n}</Link>
                          : <span style={style} data-tip={tip} />}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

    </div>
  )
}
