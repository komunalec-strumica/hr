"use client"

// Аналитика: one month in figures. Headline numbers against the month before,
// each day's headcount and hours, when people arrive and leave, departments
// side by side, every week against the 40-hour norm, and who clocked the most
// hours. Everything is computed in lib/analytics.ts from the same days the
// other pages show, and is indicative, not for payroll; the rules are in
// directives/infogater-integration.md, "Analytics".

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Download } from "lucide-react"
import AttendanceShell from "@/components/attendance/AttendanceShell"
import {
  Chip, DepartmentSelect, NameSearch, Toolbar, count, formatDate, matchesName, shiftMonth, shortDate, useLabels, useMonthParam,
} from "@/components/attendance/format"
import { BarRow, Columns, Legend, Meter, Panel, Tile, delta, markPeaks, type Col } from "@/components/charts"
import { addDays, datesBetween, hhmm, hours, monthBounds } from "@/lib/attendance"
import {
  DAY_TARGET_MIN, arrival, atWork, byDepartment, dailyStats, departure, histogram, periodStats, weekRows, weeksIn,
  type DayStat, type PersonDays, type Week, type WeekRow, type WeekVerdict,
} from "@/lib/analytics"
import { loadPeopleDays, logExport, type Employee, type Reference } from "@/lib/attendance-data"
import { downloadSheet } from "@/lib/export"

export default function AnalyticsPage() {
  return (
    <Suspense>
      <AttendanceShell>{ref => <Analytics data={ref} />}</AttendanceShell>
    </Suspense>
  )
}

interface Loaded { month: string; people: PersonDays<Employee>[]; before: PersonDays<Employee>[] }
type Show = "all" | WeekVerdict

/** The worst week decides where a person is listed: short before gaps before ok. */
const RANK: Record<WeekVerdict, number> = { short: 0, gaps: 1, ok: 2 }

function Analytics({ data }: { data: Reference }) {
  const { t, weekdayShort, monthLabel, monthName } = useLabels()
  const month = useMonthParam(data.lastDate?.slice(0, 7) ?? null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dept, setDept] = useState("")
  const [show, setShow] = useState<Show>("all")
  const [query, setQuery] = useState("")
  const [exportError, setExportError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setError(null)
    const { first, last } = monthBounds(month)
    const weeks = weeksIn(first, last)
    const prev = monthBounds(shiftMonth(month, -1))
    // The month's whole weeks, and the month before for the comparison; a day either side for night shifts.
    Promise.all([
      loadPeopleDays(data, addDays(weeks[0].start, -1), addDays(weeks[weeks.length - 1].end, 1)),
      loadPeopleDays(data, addDays(prev.first, -1), addDays(prev.last, 1)),
    ])
      .then(([people, before]) => { if (live) setLoaded({ month, people, before }) })
      .catch(e => { if (live) setError(e?.message ?? String(e)) })
    return () => { live = false }
  }, [month, data])

  const a = useMemo(() => {
    if (!loaded) return null
    const ctx = data.ctx
    const M = loaded.month
    const judgeUntil = data.lastDate ? addDays(data.lastDate, -1) : null
    const { first, last } = monthBounds(M)
    const inDept = (p: PersonDays<Employee>) => !dept || String(p.emp.departmentId) === dept
    const people = loaded.people.filter(inDept), before = loaded.before.filter(inDept)
    const deptName = (id: number | null) => (id !== null && data.departments.get(id)) || t("attendance.noDepartment")

    // The month as far as the data goes, against the same stretch of the month before.
    const end = data.lastDate && data.lastDate < last ? data.lastDate : last
    const dates = first <= end ? datesBetween(first, end) : []
    const whole = end === last
    const prev = monthBounds(shiftMonth(M, -1))
    const prevEnd = whole ? prev.last : addDays(prev.first, dates.length - 1) < prev.last ? addDays(prev.first, dates.length - 1) : prev.last
    const prevDates = dates.length ? datesBetween(prev.first, prevEnd) : []
    const now = periodStats(people, dates, ctx, judgeUntil)
    const was = periodStats(before, prevDates, ctx, judgeUntil)

    const daily = dailyStats(people, datesBetween(first, last), ctx)

    const arrivals: number[] = [], departures: number[] = []
    for (const p of people) for (const d of dates) {
      const day = p.days.get(d)
      if (!day || !atWork(day, ctx)) continue
      const x = arrival(day, ctx), y = departure(day)
      if (x !== null) arrivals.push(x)
      if (y !== null) departures.push(y)
    }

    const depts = Array.from(byDepartment(people, dates, ctx, judgeUntil))
      .map(([id, s]) => ({ id, name: deptName(id), s }))
      .sort((x, y) => x.name.localeCompare(y.name, "mk"))

    // Each person's month, for the rankings and the last column of the weeks.
    const persons = people.map(p => {
      let workedMin = 0, days = 0, noExit = 0, typed = 0
      for (const d of dates) {
        const day = p.days.get(d)
        if (!day) continue
        if (atWork(day, ctx)) days++
        workedMin += day.workedMin
        if (day.flags.includes("missing")) noExit++
        for (const s of day.swipes) if (s.flag === "typed") typed++
      }
      return { emp: p.emp, dept: deptName(p.emp.departmentId), workedMin, days, noExit, typed }
    }).filter(x => x.days > 0)
    const monthOf = new Map(persons.map(x => [x.emp.id, x]))

    // Every week that touches the month and has days that can be judged.
    const weeks: { week: Week; rows: Map<number, WeekRow<Employee>> }[] = []
    for (const week of weeksIn(first, last)) {
      const rows = weekRows(people, week, ctx, judgeUntil)
      if (rows.length) weeks.push({ week, rows: new Map(rows.map(r => [r.emp.id, r])) })
    }
    const matrix = people
      .map(p => {
        const cells = weeks.map(w => w.rows.get(p.emp.id) ?? null)
        const seen = cells.filter((c): c is WeekRow<Employee> => c !== null)
        if (!seen.length) return null
        const worst = seen.reduce<WeekVerdict>((v, c) => (RANK[c.verdict] < RANK[v] ? c.verdict : v), "ok")
        return {
          emp: p.emp, dept: deptName(p.emp.departmentId), cells, worst,
          shortWeeks: seen.filter(c => c.verdict === "short").length,
          shortfall: seen.reduce((n, c) => n + (c.verdict === "ok" ? 0 : Math.max(0, c.targetMin - c.creditedMin)), 0),
          workedMin: monthOf.get(p.emp.id)?.workedMin ?? 0,
        }
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((x, y) => RANK[x.worst] - RANK[y.worst] || y.shortWeeks - x.shortWeeks || y.shortfall - x.shortfall || x.emp.name.localeCompare(y.emp.name, "mk"))

    return {
      M, first, last, dates, whole, prevDates, prevMonth: shiftMonth(M, -1), now, was, daily, depts, persons, weeks, matrix,
      arrived: histogram(arrivals, 4 * 60, 10 * 60, 15), left: histogram(departures, 12 * 60, 18 * 60, 15),
      top: persons.slice().sort((x, y) => y.workedMin - x.workedMin).filter(x => x.workedMin > 0).slice(0, 10),
      noExitTop: persons.filter(x => x.noExit > 0).sort((x, y) => y.noExit - x.noExit || y.noExit / y.days - x.noExit / x.days).slice(0, 10),
    }
  }, [loaded, data, dept, t])

  const seen = useMemo(() => new Set<number | null>((loaded?.people ?? []).map(p => p.emp.departmentId)), [loaded])

  if (error) return <p className="text-bad text-sm">{t("attendance.loadError", { error })}</p>
  if (!a) return <p className="muted text-sm">{t("attendance.loading")}</p>

  const { now, was } = a
  const vs = t("analytics.vs", { month: monthName(a.prevMonth) })
  const pctOf = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`)
  const pp = (d: number) => `${(Math.round(d * 1000) / 10).toFixed(1)} ${t("analytics.pp")}`
  const rel = (d: number) => `${d.toFixed(1)}%`
  const range = (w: Week) => `${shortDate(w.start)}–${shortDate(w.end)}`
  const dayName = (d: string) => `${weekdayShort(d)} ${formatDate(d)}`

  const dayCols = (value: (s: DayStat) => number, tip: (s: DayStat) => string): Col[] =>
    markPeaks(a.daily.map(s => ({
      key: s.date, name: dayName(s.date), label: +s.date.slice(8, 10) % 2 ? String(+s.date.slice(8, 10)) : "",
      value: value(s), muted: s.off, href: `/attendance?date=${s.date}`,
      tip: `${dayName(s.date)}${s.holiday ? ` · ${s.holiday}` : ""}\n${tip(s)}`,
    })))
  const binCols = (h: ReturnType<typeof histogram>, unit: string): Col[] => markPeaks(h.bins.map(b => ({
    key: String(b.from), name: `${hhmm(b.from)}–${hhmm(b.from + 15)}`, label: b.from % 60 === 0 ? hhmm(b.from).slice(0, 2) : "",
    value: b.count, tip: `${hhmm(b.from)}–${hhmm(b.from + 15)}\n${b.count} ${unit}`,
  })))
  const offLegend = [{ label: t("overview.workday"), color: "var(--s1)" }, { label: t("overview.offDay"), color: "var(--s-none)" }]

  const counts = { all: a.matrix.length, short: 0, gaps: 0, ok: 0 }
  for (const r of a.matrix) counts[r.worst]++
  const rows = a.matrix.filter(r => (show === "all" || r.worst === show) && matchesName(r.emp.name, query))

  const cellTip = (c: WeekRow<Employee>, w: Week) => [
    `${c.emp.name} · ${range(w)}`,
    t("analytics.tipWeek", { a: hours(c.creditedMin), b: hours(c.targetMin) }),
    c.daysPresent || c.noExitDays || c.noSwipeDays
      ? [t("analytics.tipDays", { n: c.daysPresent }), c.noExitDays && t("analytics.tipNoExit", { n: c.noExitDays }), c.noSwipeDays && t("analytics.tipNoSwipe", { n: c.noSwipeDays })].filter(Boolean).join(" · ")
      : "",
    c.typedSwipes ? t("analytics.tipTyped", { n: c.typedSwipes }) : "",
  ].filter(Boolean).join("\n")

  async function exportWeeks() {
    const header = [t("attendance.department"), t("attendance.persNo"), t("attendance.employee"),
      ...a!.weeks.flatMap(w => [`${range(w.week)} ${t("attendance.worked")}`, `${range(w.week)} ${t("analytics.norm")}`]),
      `${monthLabel(a!.M)} ${t("attendance.worked")}`, t("analytics.verdictHead")]
    const h = (m: number) => Math.round(m / 60 * 100) / 100
    const body = rows.map(r => [r.dept, r.emp.persNo ?? "", r.emp.name,
      ...r.cells.flatMap(c => (c ? [h(c.creditedMin), h(c.targetMin)] : [null, null])),
      h(r.workedMin), t(`analytics.verdict.${r.worst}`)])
    setExportError(null)
    try {
      await logExport({ page: "analytics-weeks", month: a!.M, department: dept || null, rows: body.length })
      await downloadSheet(`${t("analytics.weeks")} ${a!.M}.xlsx`, a!.M, header, body)
    } catch (e: any) {
      setExportError(t("attendance.exportFailed", { error: e?.message ?? String(e) }))
    }
  }

  return (
    <div className={loaded?.month !== month ? "opacity-60 transition-opacity" : "transition-opacity"}>
      <Toolbar
        left={<DepartmentSelect data={data} value={dept} onChange={setDept} only={seen} />}
        right={a.dates.length > 0 && (
          <span className="muted text-xs">
            {t("analytics.scope", {
              now: `${shortDate(a.dates[0])}–${formatDate(a.dates[a.dates.length - 1])}`,
              was: a.prevDates.length ? `${shortDate(a.prevDates[0])}–${formatDate(a.prevDates[a.prevDates.length - 1])}` : "—",
            })}
          </span>
        )}
      />

      <div className="tiles">
        <Tile value={count(now.workedMin / 60)} unit={t("overview.h")} label={t("attendance.worked")}
          sub={t("analytics.hoursSub", { n: count(now.countedDays) })}
          delta={delta(now.workedMin, was.workedMin, { vs, format: rel, relative: true })} />
        <Tile value={now.avgDayMin === null ? "—" : hours(now.avgDayMin)} label={t("analytics.avgDay")} sub={t("analytics.avgDaySub")}
          delta={delta(now.avgDayMin, was.avgDayMin, { vs, format: d => `${Math.round(d)} ${t("analytics.min")}` })} />
        <Tile value={pctOf(now.attendance)} label={t("analytics.attendance")} sub={t("analytics.attendanceSub", { n: count(now.noSwipeDays) })}
          delta={delta(now.attendance, was.attendance, { vs, format: pp, upIsGood: true })} />
        <Tile value={count(now.overtimeMin / 60)} unit={t("overview.h")} label={t("attendance.overtime")} sub={t("analytics.overtimeSub")}
          delta={delta(now.overtimeMin, was.overtimeMin, { vs, format: rel, relative: true })} />
        <Tile value={pctOf(now.noExitShare)} label={t("attendance.noOut")} href={`/attendance/flags?month=${a.M}`}
          sub={t("analytics.noExitSub", { a: count(now.noExitDays), b: count(now.presentDays) })}
          delta={delta(now.noExitShare, was.noExitShare, { vs, format: pp, upIsGood: false })} />
        <Tile value={now.people} label={t("attendance.employees")} href={`/attendance/month?month=${a.M}`} sub={t("analytics.peopleSub")}
          delta={delta(now.people, was.people, { vs, format: d => String(Math.round(d)) })} />
      </div>

      <div className="grid2">
        <Panel title={t("analytics.presentByDay")} sub={monthLabel(a.M)}>
          <Legend items={offLegend} />
          <Columns data={dayCols(s => s.present, s => `${t("overview.tipPresent", { n: s.present })}\n${t("analytics.tipNoExit", { n: s.noExit })}`)}
            caption={t("analytics.presentByDay")} valueHead={t("attendance.present")} />
        </Panel>
        <Panel title={t("analytics.hoursByDay")} sub={monthLabel(a.M)}>
          <Legend items={offLegend} />
          <Columns data={dayCols(s => Math.round(s.workedMin / 60), s => t("overview.tipHours", { h: count(s.workedMin / 60), n: s.counted }))}
            caption={t("analytics.hoursByDay")} valueHead={t("attendance.worked")} format={count} />
        </Panel>
      </div>

      <div className="grid2">
        <Panel title={t("analytics.arrivals")} sub={t("overview.arrivalsSub")}>
          <Columns data={binCols(a.arrived, t("analytics.unitArrivals"))} caption={t("analytics.arrivals")} valueHead={t("attendance.days")} height={130} format={count} />
          <p className="muted text-xs mt-2">
            {now.medianArrival !== null && <>{t("analytics.median", { time: hhmm(now.medianArrival) })} · </>}
            {t("overview.arrivalsRest", { before: a.arrived.before, after: a.arrived.after })}
          </p>
        </Panel>
        <Panel title={t("analytics.departures")} sub={t("overview.arrivalsSub")}>
          <Columns data={binCols(a.left, t("analytics.unitDepartures"))} caption={t("analytics.departures")} valueHead={t("attendance.days")} height={130} format={count} />
          <p className="muted text-xs mt-2">{t("analytics.departuresRest", { before: a.left.before, after: a.left.after })}</p>
        </Panel>
      </div>

      <Panel title={t("analytics.byDept")} sub={monthLabel(a.M)}>
        <div className="table-wrap free">
          <table className="data">
            <thead>
              <tr>
                <th>{t("attendance.department")}</th>
                <th className="num">{t("attendance.employees")}</th>
                <th className="num">{t("attendance.worked")}</th>
                <th colSpan={2}>{t("analytics.avgDay")}</th>
                <th colSpan={2}>{t("analytics.attendance")}</th>
                <th colSpan={2}>{t("attendance.noOut")}</th>
              </tr>
            </thead>
            <tbody>
              {a.depts.map(({ id, name, s }) => (
                <tr key={String(id)}>
                  <td className="whitespace-nowrap">{name}</td>
                  <td className="num fit">{s.people}</td>
                  <td className="num fit">{count(s.workedMin / 60)}</td>
                  <td className="num fit font-semibold">{s.avgDayMin === null ? <span className="muted font-normal">—</span> : hours(s.avgDayMin)}</td>
                  <td className="w-[14%] min-w-[70px]"><Meter share={s.avgDayMin === null ? null : s.avgDayMin / DAY_TARGET_MIN} /></td>
                  <td className="num fit">{pctOf(s.attendance)}</td>
                  <td className="w-[14%] min-w-[70px]"><Meter share={s.attendance} /></td>
                  <td className="num fit">{pctOf(s.noExitShare)}</td>
                  <td className="w-[14%] min-w-[70px]"><Meter share={s.noExitShare} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel id="weeks" title={t("analytics.weeks")} sub={monthLabel(a.M)} note={t("analytics.weeksNote")}
        right={<>
          <NameSearch value={query} onChange={setQuery} />
          <button type="button" className="btn" onClick={exportWeeks} disabled={!rows.length}><Download size={14} /> {t("attendance.export")}</button>
        </>}>
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          <Chip label={t("analytics.verdict.all")} value={counts.all} active={show === "all"} onClick={() => setShow("all")} />
          <Chip label={t("analytics.verdict.short")} value={counts.short} tone="warn" active={show === "short"} onClick={() => setShow(show === "short" ? "all" : "short")} title={t("analytics.shortHint")} />
          <Chip label={t("analytics.verdict.gaps")} value={counts.gaps} active={show === "gaps"} onClick={() => setShow(show === "gaps" ? "all" : "gaps")} title={t("analytics.gapsHint")} />
          <Chip label={t("analytics.verdict.ok")} value={counts.ok} tone="ok" active={show === "ok"} onClick={() => setShow(show === "ok" ? "all" : "ok")} />
        </div>
        {exportError && <p className="text-bad text-sm mb-2">{exportError}</p>}
        {a.weeks.length === 0 && <p className="muted text-sm">{t("analytics.noWeeks")}</p>}
        {a.weeks.length > 0 && (
          <div className="table-wrap" style={{ maxHeight: 520 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>{t("attendance.employee")}</th>
                  <th>{t("attendance.department")}</th>
                  {a.weeks.map(w => <th key={w.week.start} className="num">{range(w.week)}</th>)}
                  <th className="num">{monthName(a.M)}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.emp.id}>
                    <td className="fit"><Link href={`/attendance/employees/${r.emp.id}?month=${a.M}`} className="name-link">{r.emp.name}</Link></td>
                    <td className="fit text-ink-2">{r.dept}</td>
                    {r.cells.map((c, k) => (
                      <td key={a.weeks[k].week.start} className="num min-w-[84px]" data-tip={c ? cellTip(c, a.weeks[k].week) : undefined}>
                        {c === null ? <span className="muted">—</span> : (
                          <div>
                            {c.verdict === "short" ? <span className="badge warn">{hours(c.creditedMin)}</span>
                              : c.verdict === "gaps" ? <span className="muted">{hours(c.creditedMin)}</span>
                              : <span>{hours(c.creditedMin)}</span>}
                            <div className="mt-1"><Meter share={c.targetMin ? c.creditedMin / c.targetMin : null} /></div>
                          </div>
                        )}
                      </td>
                    ))}
                    <td className="num fit font-semibold">{hours(r.workedMin)}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={3 + a.weeks.length} className="muted">{t("analytics.noRows")}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid2">
        <Panel title={t("analytics.top")} sub={monthLabel(a.M)}>
          {a.top.length === 0 && <p className="muted text-sm">{t("attendance.emptyMonth")}</p>}
          {a.top.map((x, k) => (
            <BarRow key={x.emp.id} name={`${k + 1}. ${x.emp.name}`} sub={x.typed ? `${x.dept} · ${t("analytics.tipTyped", { n: x.typed })}` : x.dept}
              share={x.workedMin / a.top[0].workedMin} value={hours(x.workedMin)} href={`/attendance/employees/${x.emp.id}?month=${a.M}`}
              tip={[`${x.emp.name} · ${x.dept}`, `${hours(x.workedMin)} · ${t("analytics.tipDays", { n: x.days })}`,
                x.noExit ? t("analytics.tipNoExit", { n: x.noExit }) : "", x.typed ? t("analytics.tipTyped", { n: x.typed }) : ""].filter(Boolean).join("\n")} />
          ))}
        </Panel>
        <Panel title={t("analytics.noExitTop")} sub={monthLabel(a.M)} note={t("analytics.noExitTopNote")}>
          {a.noExitTop.length === 0 && <p className="muted text-sm">{t("analytics.noRows")}</p>}
          {a.noExitTop.map(x => (
            <BarRow key={x.emp.id} name={x.emp.name} sub={x.dept} share={x.noExit / x.days} value={`${x.noExit} / ${x.days}`}
              href={`/attendance/employees/${x.emp.id}?month=${a.M}`}
              tip={`${x.emp.name} · ${x.dept}\n${t("analytics.tipNoExitOf", { a: x.noExit, b: x.days })}`} />
          ))}
        </Panel>
      </div>
    </div>
  )
}
