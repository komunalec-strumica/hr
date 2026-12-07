"use client"

// Shared pieces for the pages: formatting, the day and month pickers the header
// shows, the toolbar under it, counters, the grouping switch, the department
// heading row of the grouped tables, and how a swipe and a day are drawn.

import { useEffect, useState, type ReactNode } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useT } from "@/lib/i18n"
import { ChevronLeft, ChevronRight, Layers, List, Search } from "lucide-react"
import { addDays, dayStart, hhmm, hours, isWeekend, weekday, type Day, type DaySwipe, type Flag } from "@/lib/attendance"
import type { Reference } from "@/lib/attendance-data"

/** "2026-11-30" → "30.11.2026" */
export function formatDate(date: string): string {
  return `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`
}

/** "2026-11-30" → "30.11" */
export function shortDate(date: string): string {
  return `${date.slice(8, 10)}.${date.slice(5, 7)}`
}

export function useLabels() {
  const { t, list, lang } = useT()
  const weekdays = list("attendance.weekdays")
  const months = list("attendance.months")
  return {
    t,
    lang,
    weekdayShort: (date: string) => weekdays[weekday(date)] ?? "",
    monthLabel: (month: string) => `${months[+month.slice(5, 7) - 1] ?? ""} ${month.slice(0, 4)}`,
    monthName: (month: string) => months[+month.slice(5, 7) - 1] ?? "",
    flagLabel: (flag: Flag, ref: Reference) =>
      t(`attendance.flags.${flag}`, { h: Math.round(ref.ctx.rules.maxPairMin / 60) }),
  }
}

export function shiftMonth(month: string, n: number): string {
  const y = +month.slice(0, 4), m = +month.slice(5, 7) - 1 + n
  const d = new Date(Date.UTC(y, m, 1))
  return d.toISOString().slice(0, 7)
}

/** This month in the browser's time zone, as "YYYY-MM". */
export function thisMonth(): string {
  return new Date().toLocaleDateString("sv-SE").slice(0, 7)
}

const THIN_SPACE = String.fromCharCode(0x202f)

/** 1 234 567, with thin spaces between the thousands. */
export function count(n: number): string {
  return String(Math.round(n)).replace(/[0-9](?=([0-9]{3})+$)/g, m => m + THIN_SPACE)
}

// ─── Period: from the URL, picked in the header ──────────────────────────────

/** The page's day: ?date=, else the last day of data. */
export function useDateParam(data: Reference): string {
  const params = useSearchParams()
  return params.get("date") ?? data.lastDate ?? new Date().toISOString().slice(0, 10)
}

/** The page's month: ?month=, else `max`, else this month. */
export function useMonthParam(max: string | null): string {
  const params = useSearchParams()
  return params.get("month") ?? max ?? new Date().toISOString().slice(0, 7)
}

/** Sets one query parameter and keeps the others. */
function useSetParam(path: string, name: string) {
  const router = useRouter()
  const params = useSearchParams()
  return (value: string) => {
    const q = new URLSearchParams(params)
    q.set(name, value)
    router.replace(`${path}?${q}`)
  }
}

/** Previous, the field, next, as one control, with a line under it. Drawn for the header's blue. */
function Period({ children, caption }: { children: ReactNode; caption?: ReactNode }) {
  return (
    <div className="period">
      <div className="period-box">{children}</div>
      {caption && <div className="period-caption">{caption}</div>}
    </div>
  )
}

/** The day picker for the header: the weekday, a holiday or weekend, and a way back to the last day. */
export function DayNav({ data, path }: { data: Reference; path: string }) {
  const { t, weekdayShort } = useLabels()
  const date = useDateParam(data)
  const go = useSetParam(path, "date")
  const general = data.ctx.holidays.get(date)?.find(h => h.community_id === null)
  const max = data.lastDate
  return (
    <Period caption={
      <>
        <span>{weekdayShort(date)}</span>
        {general && <span> · {general.description}</span>}
        {!general && isWeekend(date) && <span> · {t("attendance.weekend")}</span>}
        {max && date !== max && <> · <button type="button" onClick={() => go(max)}>{t("attendance.lastDay")} →</button></>}
      </>
    }>
      <button type="button" title={t("attendance.prevDay")} aria-label={t("attendance.prevDay")} onClick={() => go(addDays(date, -1))}><ChevronLeft size={16} /></button>
      <input type="date" value={date} max={max ?? undefined} aria-label={t("attendance.date")} onChange={e => e.target.value && go(e.target.value)} />
      <button type="button" title={t("attendance.nextDay")} aria-label={t("attendance.nextDay")} disabled={!!max && date >= max} onClick={() => go(addDays(date, 1))}><ChevronRight size={16} /></button>
    </Period>
  )
}

/** The month picker for the header, with the month's name under it. */
export function MonthNav({ path, max }: { path: string; max: string | null }) {
  const { t, monthLabel } = useLabels()
  const month = useMonthParam(max)
  const go = useSetParam(path, "month")
  return (
    <Period caption={monthLabel(month)}>
      <button type="button" title={t("attendance.prevMonth")} aria-label={t("attendance.prevMonth")} onClick={() => go(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
      <input type="month" value={month} max={max ?? undefined} aria-label={t("attendance.tabs.month")} onChange={e => e.target.value && go(e.target.value)} />
      <button type="button" title={t("attendance.nextMonth")} aria-label={t("attendance.nextMonth")} disabled={!!max && month >= max} onClick={() => go(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
    </Period>
  )
}

// ─── Toolbar, counters, grouping ─────────────────────────────────────────────

/**
 * The row under the header: search and filters on the left, counters on the
 * right. When both don't fit, the counters move to a line of their own, still
 * on the right.
 */
export function Toolbar({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="toolbar">
      <div>{left}</div>
      {right && <div>{right}</div>}
    </div>
  )
}

export type Tone = "ok" | "warn" | "bad" | "info" | "note" | "hot"
const TONE_DOT: Record<Tone, string> = {
  ok: "var(--ok)", warn: "var(--warn-line)", bad: "var(--bad)", info: "var(--s1)", note: "var(--note)", hot: "var(--s2)",
}

/** A label and a number, with a dot for its kind. With onClick it filters, and shows when it's on. */
export function Chip({ label, value, tone, title, active, onClick }: {
  label: string; value: ReactNode; tone?: Tone; title?: string; active?: boolean; onClick?: () => void
}) {
  const inner = (
    <>
      {tone && <span className="dot" style={{ background: TONE_DOT[tone] }} />}
      <span>{label}</span>
      <b>{value}</b>
    </>
  )
  if (!onClick) return <div className="chip" title={title}>{inner}</div>
  return <button type="button" className="chip" title={title} aria-pressed={!!active} onClick={onClick}>{inner}</button>
}

export type Grouping = "department" | "all"
const GROUPING_KEY = "hr-attendance-grouping"

/** By department or all together: one choice for Ден and Месец, kept in this browser. */
export function useGrouping(): [Grouping, (g: Grouping) => void] {
  const [grouping, setGrouping] = useState<Grouping>("department")
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(GROUPING_KEY)
      if (v === "department" || v === "all") setGrouping(v)
    } catch { /* storage blocked: keep the default */ }
  }, [])
  const set = (g: Grouping) => {
    setGrouping(g)
    try { window.localStorage.setItem(GROUPING_KEY, g) } catch { /* not kept */ }
  }
  return [grouping, set]
}

export function GroupToggle({ value, onChange }: { value: Grouping; onChange: (g: Grouping) => void }) {
  const { t } = useT()
  return (
    <div className="seg" role="group">
      <button type="button" aria-pressed={value === "department"} onClick={() => onChange("department")}><Layers size={14} />{t("attendance.byDepartment")}</button>
      <button type="button" aria-pressed={value === "all"} onClick={() => onChange("all")}><List size={14} />{t("attendance.allTogether")}</button>
    </div>
  )
}

/** The heading row of one group in a grouped table, across every column. */
export function GroupRow({ span, name, detail }: { span: number; name: string; detail?: ReactNode }) {
  return (
    <tr>
      <th colSpan={span} scope="colgroup" className="group">
        <div><b>{name}</b>{detail && <span>{detail}</span>}</div>
      </th>
    </tr>
  )
}

// ─── Swipes ──────────────────────────────────────────────────────────────────

const DOT: Record<"typed" | "pending", string> = { typed: "var(--warn-line)", pending: "var(--s1)" }

/**
 * A swipe's time. One typed into Infogater is underlined with an amber dot;
 * one that is still only on the reader gets a blue dot. The title says which.
 * In a column of times, `align` keeps room for the dot on every row, so the
 * digits line up.
 */
export function SwipeTime({ s, align }: { s: DaySwipe; align?: boolean }) {
  const { t } = useT()
  if (!s.flag) return align ? <span className="inline-flex items-center gap-1">{hhmm(s.t)}<span className="inline-block w-1.5" aria-hidden /></span> : <>{hhmm(s.t)}</>
  return (
    <span className="inline-flex items-center gap-1" title={t(`attendance.origin.${s.flag}`)}>
      <span className={s.flag === "typed" ? "text-warn underline decoration-dotted underline-offset-2" : ""}>{hhmm(s.t)}</span>
      <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: DOT[s.flag] }} aria-hidden />
    </span>
  )
}

/** The key to SwipeTime's dots, for the ones that appear. */
export function OriginLegend({ typed, pending }: { typed: boolean; pending: boolean }) {
  const { t } = useT()
  if (!typed && !pending) return null
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3 mb-2.5">
      {typed && <span className="inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full" style={{ background: DOT.typed }} />{t("attendance.origin.typed")}</span>}
      {pending && <span className="inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full" style={{ background: DOT.pending }} />{t("attendance.origin.pending")}</span>}
    </p>
  )
}

/** Which flags occur among these days' swipes. */
export function flagsIn(days: Iterable<Day>): { typed: boolean; pending: boolean } {
  let typed = false, pending = false
  for (const d of Array.from(days)) for (const s of d.swipes) {
    if (s.flag === "typed") typed = true
    else if (s.flag === "pending") pending = true
  }
  return { typed, pending }
}

/** Status text for one day: full-day code, flags, or "at work". */
export function dayStatus(day: Day, ref: Reference, flagLabel: (f: Flag, r: Reference) => string, stillIn: string): string[] {
  const out: string[] = []
  if (day.fullDayCode !== null) out.push(ref.ctx.codes.get(day.fullDayCode)?.description ?? String(day.fullDayCode))
  for (const f of day.flags) out.push(flagLabel(f, ref))
  if (day.open) out.push(stillIn)
  return out
}

/** A day's status as badges: amber for a flag, green for still at work, blue for a full-day code. */
export function StatusBadges({ day, labels }: { day: Day | undefined; labels: string[] }) {
  const kind = day?.flags.length ? "warn" : day?.open ? "ok" : day ? "info" : ""
  return <>{labels.map(s => <span key={s} className={`badge ${kind} mr-1`}>{s}</span>)}</>
}

// ─── A day as a strip ────────────────────────────────────────────────────────

const LINE_FROM = 4 * 60, LINE_SPAN = 20 * 60          // 04:00 to 24:00
const LINE_TICKS = [6, 10, 14, 18, 22]
const linePos = (min: number) => Math.max(0, Math.min(100, (min - LINE_FROM) / LINE_SPAN * 100))

/** The hours over the DayLine column. */
export function DayLineHead() {
  return (
    <div className="dayline-head" aria-hidden>
      {LINE_TICKS.map(h => <span key={h} style={{ left: `${linePos(h * 60)}%` }}>{String(h).padStart(2, "0")}</span>)}
    </div>
  )
}

/**
 * One person's day from 04:00 to midnight: each in–out pair is a segment, a
 * full-day code a gray one, a swipe without a partner a dot, and an arrival
 * that may still be at work fades out at the time the data was taken.
 */
export function DayLine({ day, until, labels }: { day: Day; until: number | null; labels: { noOut: string; stillIn: string } }) {
  const base = dayStart(day.date)
  const at = (t: number) => linePos(t - base)
  return (
    <div className="dayline">
      <span className="rail" />
      {LINE_TICKS.map(h => <span key={h} className="tick" style={{ left: `${linePos(h * 60)}%` }} />)}
      {day.pairs.map((p, k) => (
        <span key={`p${k}`} className={`seg-in ${p.fullDay ? "leave" : ""}`}
          style={{ left: `${at(p.in.t)}%`, width: `${Math.max(0, at(p.out.t) - at(p.in.t))}%` }}
          data-tip={`${hhmm(p.in.t)}–${hhmm(p.out.t)}\n${hours(p.out.t - p.in.t)}`} />
      ))}
      {day.singles.map((s, k) => {
        const last = s === day.swipes[day.swipes.length - 1]
        if (day.open && last && until !== null && until > s.t) {
          return <span key={`s${k}`} className="seg-in open" style={{ left: `${at(s.t)}%`, width: `${Math.max(0, at(until) - at(s.t))}%` }}
            data-tip={`${hhmm(s.t)}\n${labels.stillIn}`} />
        }
        return <span key={`s${k}`} className="dot" style={{ left: `${at(s.t)}%` }} data-tip={`${hhmm(s.t)}\n${labels.noOut}`} />
      })}
    </div>
  )
}

// ─── Filters ─────────────────────────────────────────────────────────────────

export function DepartmentSelect({ data, value, onChange, only }: {
  data: Reference; value: string; onChange: (v: string) => void; only?: Set<number | null>
}) {
  const { t } = useT()
  const list = Array.from(data.departments.entries())
    .filter(([id]) => !only || only.has(id))
    .sort((a, b) => a[1].localeCompare(b[1], "mk"))
  return (
    <select className="field" value={value} aria-label={t("attendance.department")} onChange={e => onChange(e.target.value)}>
      <option value="">{t("attendance.allDepartments")}</option>
      {list.map(([id, name]) => <option key={id} value={String(id)}>{name}</option>)}
    </select>
  )
}

export function NameSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { t } = useT()
  return (
    <div className="relative w-[260px] max-w-full">
      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder ?? t("attendance.searchName")}
        className="field w-full !pl-8" />
    </div>
  )
}

/** Case- and script-insensitive enough for names: lower case, trimmed. */
export function matchesName(name: string, query: string): boolean {
  const q = query.trim().toLocaleLowerCase("mk")
  return !q || name.toLocaleLowerCase("mk").includes(q)
}
