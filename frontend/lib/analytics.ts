// Figures for Преглед and Аналитика, over the days lib/attendance.ts computes.
// Pure functions with no I/O, so they can be checked with plain node.
//
// Indicative, like the hours themselves, and never for payroll. The rules are
// in directives/infogater-integration.md, "Analytics", and must match it:
//  - Hours come only from in–out pairs, so a day with an arrival and no
//    departure has none. Anything that judges hours says how many such days
//    it rests on.
//  - Infogater holds no schedules and hardly any leave, so a working day
//    without a swipe can't say why. "Expected" is Monday to Friday, less the
//    person's holidays.

import {
  addDays, holidayFor, isFullDay, isWeekend, minuteOfDay, weekday,
  type Context, type Day, type Person,
} from "@/lib/attendance"

/** A working day, for the weekly norm of 40 hours. */
export const DAY_TARGET_MIN = 8 * 60

/**
 * How far under the norm still counts as meeting it: 1 hour in a 40-hour week,
 * less in a shorter one. Most people land within minutes of 40:00, and a late
 * arrival or early departure inside the shift's 20-minute tolerance is already
 * rounded away, so without this the "under the norm" list is mostly noise.
 */
export const NORM_TOLERANCE = 1 / 40

export interface Member extends Person { departmentId: number | null; name: string }

/** One person's computed days over a range. */
export interface PersonDays<E extends Member = Member> { emp: E; days: Map<string, Day> }

// ─── One day ─────────────────────────────────────────────────────────────────

/** At work that day: a swipe that isn't a full-day code such as leave. */
export function atWork(day: Day, ctx: Context): boolean {
  return day.swipes.some(s => !isFullDay(s.code, ctx))
}

/** The day's first work swipe, as a minute of the day. */
export function arrival(day: Day, ctx: Context): number | null {
  const s = day.swipes.find(x => !isFullDay(x.code, ctx))
  return s ? minuteOfDay(s.t) : null
}

/** The departure that closes the day: the last swipe, when it ends a work pair. Minute of the day. */
export function departure(day: Day): number | null {
  const last = day.pairs[day.pairs.length - 1]
  if (!last || last.fullDay || last.out !== day.swipes[day.swipes.length - 1]) return null
  return minuteOfDay(last.out.t)
}

/** Monday to Friday and not a holiday for this person. */
export function isWorkday(date: string, person: Person, ctx: Context): boolean {
  return !isWeekend(date) && !holidayFor(date, person, ctx)
}

/** The name of a holiday that applies to everyone, if the date is one. */
export function generalHoliday(date: string, ctx: Context): string | null {
  const h = ctx.holidays.get(date)?.find(x => x.community_id === null)
  return h ? h.description ?? "" : null
}

export function median(values: number[]): number | null {
  if (!values.length) return null
  const v = values.slice().sort((a, b) => a - b)
  const mid = v.length >> 1
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

// ─── Weeks ───────────────────────────────────────────────────────────────────

/** Monday to Sunday. */
export interface Week { start: string; end: string }

export function mondayOf(date: string): string {
  const wd = weekday(date)
  return addDays(date, wd === 0 ? -6 : 1 - wd)
}

/** Every week that touches the range, oldest first. */
export function weeksIn(first: string, last: string): Week[] {
  const out: Week[] = []
  for (let start = mondayOf(first); start <= last; start = addDays(start, 7)) out.push({ start, end: addDays(start, 6) })
  return out
}

// ─── Day by day ──────────────────────────────────────────────────────────────

export interface DayStat {
  date: string
  off: boolean                  // weekend, or a holiday for everyone
  holiday: string | null
  present: number               // people with a work swipe
  leave: number                 // people on a full-day code
  counted: number               // people whose hours could be counted
  workedMin: number
  noExit: number                // an arrival without a departure
  open: number                  // maybe still at work: the last day of data only
}

export function dailyStats(people: PersonDays[], dates: string[], ctx: Context): DayStat[] {
  return dates.map(date => {
    const holiday = generalHoliday(date, ctx)
    const s: DayStat = { date, off: isWeekend(date) || holiday !== null, holiday, present: 0, leave: 0, counted: 0, workedMin: 0, noExit: 0, open: 0 }
    for (const p of people) {
      const d = p.days.get(date)
      if (!d) continue
      if (atWork(d, ctx)) s.present++
      if (d.fullDayCode !== null) s.leave++
      if (d.workedMin > 0) { s.counted++; s.workedMin += d.workedMin }
      if (d.flags.includes("missing")) s.noExit++
      if (d.open) s.open++
    }
    return s
  })
}

// ─── A period ────────────────────────────────────────────────────────────────

export interface PeriodStats {
  people: number                // with a swipe in the period
  presentDays: number           // days at work
  countedDays: number           // of them, days whose hours could be counted
  workedMin: number
  overtimeMin: number
  noExitDays: number
  leaveDays: number
  noSwipeDays: number           // working days up to judgeUntil with no swipe at all
  recordedWorkdays: number      // working days up to judgeUntil with a swipe
  avgDayMin: number | null      // hours per counted day
  attendance: number | null     // 0–1: working days with a swipe, of all working days up to judgeUntil
  noExitShare: number | null    // 0–1: of days at work
  medianArrival: number | null  // minute of the day, arrivals before noon
}

/**
 * Sums the given dates for the given people. Someone with no swipe on any of
 * the dates is left out, as on the Месец page. `judgeUntil` is the last date
 * whose absence can be judged: the day before the data was taken.
 */
export function periodStats(people: PersonDays[], dates: string[], ctx: Context, judgeUntil: string | null): PeriodStats {
  const s: PeriodStats = {
    people: 0, presentDays: 0, countedDays: 0, workedMin: 0, overtimeMin: 0, noExitDays: 0, leaveDays: 0,
    noSwipeDays: 0, recordedWorkdays: 0, avgDayMin: null, attendance: null, noExitShare: null, medianArrival: null,
  }
  const arrivals: number[] = []
  for (const p of people) {
    if (!dates.some(d => p.days.has(d))) continue
    s.people++
    for (const date of dates) {
      const d = p.days.get(date)
      const judged = judgeUntil !== null && date <= judgeUntil && isWorkday(date, p.emp, ctx)
      if (!d) {
        if (judged) s.noSwipeDays++
        continue
      }
      if (judged) s.recordedWorkdays++
      if (atWork(d, ctx)) {
        s.presentDays++
        const a = arrival(d, ctx)
        if (a !== null && a < 12 * 60) arrivals.push(a)
      }
      if (d.workedMin > 0) { s.countedDays++; s.workedMin += d.workedMin }
      s.overtimeMin += d.overtimeMin
      if (d.flags.includes("missing")) s.noExitDays++
      if (d.fullDayCode !== null) s.leaveDays++
    }
  }
  const expected = s.recordedWorkdays + s.noSwipeDays
  s.avgDayMin = s.countedDays ? s.workedMin / s.countedDays : null
  s.attendance = expected ? s.recordedWorkdays / expected : null
  s.noExitShare = s.presentDays ? s.noExitDays / s.presentDays : null
  s.medianArrival = median(arrivals)
  return s
}

/** periodStats for each department, keyed by department ID (null = none). */
export function byDepartment(people: PersonDays[], dates: string[], ctx: Context, judgeUntil: string | null): Map<number | null, PeriodStats> {
  const groups = new Map<number | null, PersonDays[]>()
  for (const p of people) {
    const list = groups.get(p.emp.departmentId) ?? []
    list.push(p)
    groups.set(p.emp.departmentId, list)
  }
  const out = new Map<number | null, PeriodStats>()
  for (const [id, list] of Array.from(groups)) {
    const s = periodStats(list, dates, ctx, judgeUntil)
    if (s.people) out.set(id, s)
  }
  return out
}

// ─── A week against the norm ─────────────────────────────────────────────────

/**
 * ok: at the norm, over it, or under it by no more than NORM_TOLERANCE.
 * short: under the norm although every working day has a swipe and no day
 * lacks a departure. gaps: under the norm, but a day has no departure or no
 * swipe, so the hours may simply be missing.
 */
export type WeekVerdict = "ok" | "short" | "gaps"

export interface WeekRow<E extends Member = Member> {
  emp: E
  daysPresent: number
  workedMin: number
  leaveMin: number              // full-day codes, at their own length
  creditedMin: number           // worked + leave: what is held against the norm
  targetMin: number             // 8 h for each of the person's working days in the judged part of the week
  overtimeMin: number
  noExitDays: number
  noSwipeDays: number
  typedSwipes: number           // typed into Infogater, not from a reader
  verdict: WeekVerdict
}

/**
 * Each person's week up to `judgeUntil` (the day before the data was taken):
 * hours against 8 hours for every working day that has passed. Lists everyone
 * with a swipe in that part of the week. Empty when none of the week has
 * passed yet.
 */
export function weekRows<E extends Member>(people: PersonDays<E>[], week: Week, ctx: Context, judgeUntil: string | null): WeekRow<E>[] {
  const out: WeekRow<E>[] = []
  if (judgeUntil === null || week.start > judgeUntil) return out
  const end = week.end < judgeUntil ? week.end : judgeUntil
  const dates: string[] = []
  for (let d = week.start; d <= end; d = addDays(d, 1)) dates.push(d)

  for (const p of people) {
    const r: WeekRow<E> = {
      emp: p.emp, daysPresent: 0, workedMin: 0, leaveMin: 0, creditedMin: 0, targetMin: 0, overtimeMin: 0,
      noExitDays: 0, noSwipeDays: 0, typedSwipes: 0, verdict: "ok",
    }
    let any = false
    for (const date of dates) {
      const workday = isWorkday(date, p.emp, ctx)
      if (workday) r.targetMin += DAY_TARGET_MIN
      const d = p.days.get(date)
      if (!d) {
        if (workday) r.noSwipeDays++
        continue
      }
      any = true
      if (atWork(d, ctx)) r.daysPresent++
      r.workedMin += d.workedMin
      r.overtimeMin += d.overtimeMin
      if (d.fullDayCode !== null) r.leaveMin += d.fullDayMin
      if (d.flags.includes("missing")) r.noExitDays++
      for (const s of d.swipes) if (s.flag === "typed") r.typedSwipes++
    }
    if (!any) continue
    r.creditedMin = r.workedMin + r.leaveMin
    r.verdict = r.creditedMin >= r.targetMin * (1 - NORM_TOLERANCE) ? "ok" : r.noExitDays || r.noSwipeDays ? "gaps" : "short"
    out.push(r)
  }
  return out
}

// ─── Distributions ───────────────────────────────────────────────────────────

export interface Bin { from: number; count: number }   // from: minute of the day

/**
 * Counts values into bins of `step` minutes from `from` up to `to`. Values
 * before the first bin or after the last are counted in `before` and `after`,
 * not dropped and not pushed into the edge bins.
 */
export function histogram(values: number[], from: number, to: number, step: number): { bins: Bin[]; before: number; after: number } {
  const bins: Bin[] = []
  for (let m = from; m < to; m += step) bins.push({ from: m, count: 0 })
  let before = 0, after = 0
  for (const v of values) {
    if (v < from) before++
    else if (v >= to) after++
    else bins[Math.floor((v - from) / step)].count++
  }
  return { bins, before, after }
}
