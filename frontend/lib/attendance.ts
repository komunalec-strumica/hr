// Attendance calculation for the Infogater pages (/attendance).
//
// Hours are indicative, not for payroll. The rules are in
// directives/infogater-integration.md, "Calculation rules", and must match it.
// Pure functions with no I/O, so they can be checked with plain node.
//
// Times are Infogater's local time with no offset. They are handled as naive
// wall-clock values (minutes since 1970-01-01, computed in UTC), never through
// the browser's timezone, so a page shows exactly what the reader recorded. A
// night shift across a daylight-saving change is off by one hour.

// ─── Source tables ───────────────────────────────────────────────────────────

export interface WorkCode {
  code: number
  description: string
  type_id: number
  spans_two_days: boolean | null
  start_time: string            // "HH:MM:SS"
  end_time: string
  start_round_before: number | null
  start_round_after: number | null
  end_round_before: number | null
  end_round_after: number | null
  is_shift: boolean | null
}

export interface Holiday {
  holiday_date: string          // "YYYY-MM-DD"
  community_id: number | null   // null = everyone
  description: string | null
}

export interface Setting { source_id: number; value: number }

/** typed: typed into Infogater, not from a reader. pending: on a reader, not yet downloaded by Infogater. */
export type SwipeFlag = "typed" | "pending"

export interface Swipe {
  employeeId: number
  at: string                    // "YYYY-MM-DDTHH:MM:SS", local
  code: number | null
  readerId: number | null
  flag?: SwipeFlag | null
}

export interface Person {
  id: number
  nationalityId: number | null
  religionId: number | null
}

// Infogater's built-in codes. Their times and tolerances come from the table;
// only their roles are fixed here.
export const FULL_DAY_FROM = 50   // 50 Одмор, 51 Боледување, 52 Платени денови, 53 Службен пат
export const OFFICIAL_EXIT = 5    // Службен излез: the time away counts as work
export const SICK_LEAVE = 51

export interface Rules {
  maxPairMin: number            // setting 1: a longer pair is flagged and not counted
  maxOvertimeMin: number        // setting 2: overtime per day is capped here
  nightFromMin: number          // setting 3: a swipe after this can open a night shift
  nightUntilMin: number         // setting 9 plus the night code's end tolerance: it closes by then
}

export interface Context {
  rules: Rules
  codes: Map<number, WorkCode>
  holidays: Map<string, Holiday[]>
  dataUntil: number | null      // when the data was taken; later single swipes are "still in"
}

// ─── Naive time ──────────────────────────────────────────────────────────────

const DAY = 1440

export function toMin(at: string): number {
  const ms = Date.UTC(+at.slice(0, 4), +at.slice(5, 7) - 1, +at.slice(8, 10),
    +at.slice(11, 13) || 0, +at.slice(14, 16) || 0, +at.slice(17, 19) || 0)
  return ms / 60000
}

export function dateOf(min: number): string {
  return new Date(Math.floor(min) * 60000).toISOString().slice(0, 10)
}

export function minuteOfDay(min: number): number {
  return ((min % DAY) + DAY) % DAY
}

export function dayStart(date: string): number {
  return toMin(date + "T00:00:00")
}

export function addDays(date: string, n: number): string {
  return dateOf(dayStart(date) + n * DAY)
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(date: string): number {
  return new Date(dayStart(date) * 60000).getUTCDay()
}

export function isWeekend(date: string): boolean {
  const d = weekday(date)
  return d === 0 || d === 6
}

export function clockToMin(time: string): number {
  return +time.slice(0, 2) * 60 + +time.slice(3, 5)
}

/** "HH:MM" of a naive minute value. */
export function hhmm(min: number): string {
  const m = Math.floor(minuteOfDay(min))
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
}

/** Minutes as "7:45". */
export function hours(min: number): string {
  const m = Math.round(min)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`
}

export function datesBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

export function monthBounds(month: string): { first: string; last: string } {
  const first = `${month}-01`
  const y = +month.slice(0, 4), m = +month.slice(5, 7)
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
  return { first, last }
}

// ─── Setup ───────────────────────────────────────────────────────────────────

export function buildRules(settings: Setting[], codes: WorkCode[]): Rules {
  const v = (id: number, fallback: number) => settings.find(s => s.source_id === id)?.value ?? fallback
  const night = codes.find(c => c.spans_two_days && c.is_shift)
  return {
    maxPairMin: v(1, 15) * 60,
    maxOvertimeMin: v(2, 2) * 60,
    nightFromMin: v(3, 18) * 60,
    nightUntilMin: v(9, 6) * 60 + (night?.end_round_after ?? 20),
  }
}

export function buildContext(settings: Setting[], codes: WorkCode[], holidays: Holiday[], dataUntil: string | null): Context {
  const byDate = new Map<string, Holiday[]>()
  for (const h of holidays) {
    const list = byDate.get(h.holiday_date) ?? []
    list.push(h)
    byDate.set(h.holiday_date, list)
  }
  return {
    rules: buildRules(settings, codes),
    codes: new Map(codes.map(c => [c.code, c])),
    holidays: byDate,
    dataUntil: dataUntil ? toMin(dataUntil) : null,
  }
}

/** The holiday that applies to this person on this date: general ones, or their community's. */
export function holidayFor(date: string, person: Person, ctx: Context): Holiday | null {
  const list = ctx.holidays.get(date)
  if (!list) return null
  return list.find(h => h.community_id === null)
    ?? list.find(h => h.community_id === person.nationalityId || h.community_id === person.religionId)
    ?? null
}

/** A full-day code such as leave or sick leave: the day counts as that code's length, not as work. */
export function isFullDay(code: number, ctx: Context): boolean {
  return code >= FULL_DAY_FROM && ctx.codes.has(code)
}

function codeLength(c: WorkCode): number {
  const s = clockToMin(c.start_time), e = clockToMin(c.end_time)
  return e > s ? e - s : e + DAY - s
}

/** The shift a day follows: an explicit shift code, else the one whose start is nearest the first swipe. */
function pickShift(first: { t: number; code: number }, ctx: Context): WorkCode | null {
  const explicit = ctx.codes.get(first.code)
  if (explicit && explicit.is_shift && explicit.code < FULL_DAY_FROM && first.code !== 0) return explicit
  let best: WorkCode | null = null, bestGap = Infinity
  for (const c of Array.from(ctx.codes.values())) {
    if (!c.is_shift || c.code >= FULL_DAY_FROM) continue
    const raw = Math.abs(minuteOfDay(first.t) - clockToMin(c.start_time))
    const gap = Math.min(raw, DAY - raw)
    if (gap < bestGap) { best = c; bestGap = gap }
  }
  return best
}

// ─── One person's days ───────────────────────────────────────────────────────

export type Flag = "missing" | "too_long" | "unknown_code"

export interface DaySwipe { t: number; code: number; readerId: number | null; flag?: SwipeFlag | null }

export interface DayPair {
  in: DaySwipe
  out: DaySwipe
  from: number                  // after rounding
  to: number
  fullDay: boolean
}

export interface Day {
  date: string
  swipes: DaySwipe[]            // every counted swipe of this workday, in time order
  pairs: DayPair[]
  singles: DaySwipe[]           // swipes with no partner
  open: boolean                 // a single swipe from the last day of data: maybe still at work
  shift: WorkCode | null
  workedMin: number
  officialExitMin: number       // included in workedMin
  overtimeMin: number
  nightMin: number
  fullDayCode: number | null
  fullDayMin: number
  holiday: Holiday | null
  weekend: boolean
  flags: Flag[]
}

type Item =
  | { kind: "pair"; a: DaySwipe; b: DaySwipe }
  | { kind: "single"; a: DaySwipe; reason: "missing" | "too_long" }

/**
 * Pair one person's swipes (time order, counted swipes only) and sum each
 * workday. Pairs are in → out in time order. A pair stays within one calendar
 * day, except a night shift: a swipe after nightFrom pairs with one the next
 * morning up to nightUntil, and the night belongs to the day it started. A pair
 * longer than maxPair is not counted; the first swipe stays alone and the next
 * one may start a new pair.
 */
export function computeDays(swipes: Swipe[], person: Person, ctx: Context): Map<string, Day> {
  const pts: DaySwipe[] = swipes
    .map(s => ({ t: toMin(s.at), code: s.code ?? 0, readerId: s.readerId, flag: s.flag ?? null }))
    .sort((x, y) => x.t - y.t)

  const items: Item[] = []
  let i = 0
  while (i < pts.length) {
    const a = pts[i], b = pts[i + 1]
    if (b) {
      const da = dateOf(a.t), db = dateOf(b.t)
      const sameDay = da === db
      const night = !sameDay
        && minuteOfDay(a.t) >= ctx.rules.nightFromMin
        && db === addDays(da, 1)
        && minuteOfDay(b.t) <= ctx.rules.nightUntilMin
      if (sameDay || night) {
        if (b.t - a.t <= ctx.rules.maxPairMin) {
          items.push({ kind: "pair", a, b })
          i += 2
          continue
        }
        items.push({ kind: "single", a, reason: "too_long" })
        i += 1
        continue
      }
    }
    items.push({ kind: "single", a, reason: "missing" })
    i += 1
  }

  const byDay = new Map<string, Item[]>()
  for (const it of items) {
    const d = dateOf(it.a.t)
    const list = byDay.get(d) ?? []
    list.push(it)
    byDay.set(d, list)
  }

  const lastDay = ctx.dataUntil !== null ? dateOf(ctx.dataUntil) : null
  const days = new Map<string, Day>()

  for (const [date, list] of Array.from(byDay)) {
    const flags = new Set<Flag>()
    const swipesOfDay: DaySwipe[] = []
    const pairs: DayPair[] = []
    const singles: DaySwipe[] = []
    let fullDayCode: number | null = null
    let open = false

    for (const it of list) {
      for (const s of it.kind === "pair" ? [it.a, it.b] : [it.a]) {
        swipesOfDay.push(s)
        if (!ctx.codes.has(s.code)) flags.add("unknown_code")
      }
      if (it.kind === "pair") {
        const fd = isFullDay(it.a.code, ctx) ? it.a.code : isFullDay(it.b.code, ctx) ? it.b.code : null
        if (fd !== null && fullDayCode === null) fullDayCode = fd
        pairs.push({ in: it.a, out: it.b, from: it.a.t, to: it.b.t, fullDay: fd !== null })
      } else {
        singles.push(it.a)
        if (isFullDay(it.a.code, ctx)) {
          if (fullDayCode === null) fullDayCode = it.a.code
        } else if (it.reason === "too_long") {
          flags.add("too_long")
        } else if (lastDay !== null && date >= lastDay) {
          open = true
        } else {
          flags.add("missing")
        }
      }
    }

    // Round the day's first arrival and last departure to the shift, within its tolerances.
    const work = pairs.filter(p => !p.fullDay)
    const firstWork = swipesOfDay.find(s => !isFullDay(s.code, ctx))
    const shift = firstWork ? pickShift(firstWork, ctx) : null
    let shiftLen = 8 * 60, overtimeGrace = 0
    if (shift && work.length) {
      overtimeGrace = shift.end_round_after ?? 0
      shiftLen = codeLength(shift)
      const start = dayStart(date) + clockToMin(shift.start_time)
      const end = start + shiftLen
      const p0 = work[0], pn = work[work.length - 1]
      if (p0.in.t >= start - (shift.start_round_before ?? 0) && p0.in.t <= start + (shift.start_round_after ?? 0)) p0.from = start
      if (pn.out.t >= end - (shift.end_round_before ?? 0) && pn.out.t <= end + (shift.end_round_after ?? 0)) pn.to = end
      for (const p of work) if (p.to < p.from) p.to = p.from
    }

    let workedMin = 0, officialExitMin = 0, nightMin = 0
    for (let k = 0; k < work.length; k++) {
      const p = work[k]
      workedMin += p.to - p.from
      nightMin += nightOverlap(p.from, p.to, ctx)
      const next = work[k + 1]
      if (next && p.out.code === OFFICIAL_EXIT) officialExitMin += Math.max(0, next.from - p.to)
    }
    workedMin += officialExitMin

    const fullDay = fullDayCode !== null ? ctx.codes.get(fullDayCode) ?? null : null

    days.set(date, {
      date,
      swipes: swipesOfDay,
      pairs,
      singles,
      open,
      shift: work.length ? shift : null,
      workedMin,
      officialExitMin,
      overtimeMin: overtime(workedMin - shiftLen, overtimeGrace, ctx.rules.maxOvertimeMin),
      nightMin,
      fullDayCode,
      fullDayMin: fullDay ? codeLength(fullDay) : 0,
      holiday: holidayFor(date, person, ctx),
      weekend: isWeekend(date),
      flags: Array.from(flags),
    })
  }

  return days
}

/**
 * Time beyond the shift counts as overtime only past the shift's end tolerance
 * (staying that long rounds to the shift's end anyway), and up to the cap.
 */
function overtime(excess: number, grace: number, cap: number): number {
  return excess > grace ? Math.min(excess, cap) : 0
}

/** Minutes of [from, to] inside the night shift's hours (the code that spans two days, else 22–06). */
function nightOverlap(from: number, to: number, ctx: Context): number {
  let startClock = 22 * 60, len = 8 * 60
  for (const c of Array.from(ctx.codes.values())) {
    if (c.spans_two_days && c.is_shift) { startClock = clockToMin(c.start_time); len = codeLength(c); break }
  }
  let total = 0
  const base = dayStart(dateOf(from))
  for (let k = -1; k <= 1; k++) {
    const ws = base + k * DAY + startClock, we = ws + len
    total += Math.max(0, Math.min(to, we) - Math.max(from, ws))
  }
  return total
}

// ─── Month totals ────────────────────────────────────────────────────────────

export interface Totals {
  daysPresent: number           // days with a work swipe
  workedMin: number
  overtimeMin: number
  nightMin: number
  weekendMin: number
  holidayMin: number
  fullDays: Record<number, number>   // code → days
  missingDays: number
  tooLongDays: number
  flaggedDays: number
  noSwipeWorkdays: number       // Mon–Fri, not a holiday for them, before the last day of data, no swipe
}

/**
 * Sum one person's days over the given dates. `countUntil` is the last date
 * whose absence can be judged (the day before the data was taken).
 */
export function totals(days: Map<string, Day>, dates: string[], person: Person, ctx: Context, countUntil: string | null): Totals {
  const t: Totals = {
    daysPresent: 0, workedMin: 0, overtimeMin: 0, nightMin: 0, weekendMin: 0, holidayMin: 0,
    fullDays: {}, missingDays: 0, tooLongDays: 0, flaggedDays: 0, noSwipeWorkdays: 0,
  }
  for (const date of dates) {
    const d = days.get(date)
    if (!d) {
      if (countUntil !== null && date <= countUntil && !isWeekend(date) && !holidayFor(date, person, ctx)) t.noSwipeWorkdays++
      continue
    }
    if (d.swipes.some(s => !isFullDay(s.code, ctx))) t.daysPresent++
    t.workedMin += d.workedMin
    t.overtimeMin += d.overtimeMin
    t.nightMin += d.nightMin
    if (d.weekend) t.weekendMin += d.workedMin
    if (d.holiday) t.holidayMin += d.workedMin
    if (d.fullDayCode !== null) t.fullDays[d.fullDayCode] = (t.fullDays[d.fullDayCode] ?? 0) + 1
    if (d.flags.includes("missing")) t.missingDays++
    if (d.flags.includes("too_long")) t.tooLongDays++
    if (d.flags.length) t.flaggedDays++
  }
  return t
}

/** Group swipes (any order) by employee. */
export function byEmployee(swipes: Swipe[]): Map<number, Swipe[]> {
  const out = new Map<number, Swipe[]>()
  for (const s of swipes) {
    const list = out.get(s.employeeId) ?? []
    list.push(s)
    out.set(s.employeeId, list)
  }
  return out
}
