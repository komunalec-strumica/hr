"use client"

// Shared pieces for the attendance pages: formatting, the period pickers that
// sit in the header, the toolbar under it, counters, the grouping switch and
// the department heading row of the grouped tables.

import { useEffect, useState, type ReactNode } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useT } from "@/lib/i18n"
import { ChevronLeft, ChevronRight, Layers, List, Search } from "lucide-react"
import { addDays, hhmm, isWeekend, weekday, type Day, type DaySwipe, type Flag } from "@/lib/attendance"
import type { Reference } from "@/lib/attendance-data"

/** "2026-11-30" → "30.11.2026" */
export function formatDate(date: string): string {
  return `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`
}

export function useLabels() {
  const { t, list } = useT()
  const weekdays = list("attendance.weekdays")
  const months = list("attendance.months")
  return {
    t,
    weekdayShort: (date: string) => weekdays[weekday(date)] ?? "",
    monthLabel: (month: string) => `${months[+month.slice(5, 7) - 1] ?? ""} ${month.slice(0, 4)}`,
    flagLabel: (flag: Flag, ref: Reference) =>
      t(`attendance.flags.${flag}`, { h: Math.round(ref.ctx.rules.maxPairMin / 60) }),
  }
}

export function shiftMonth(month: string, n: number): string {
  const y = +month.slice(0, 4), m = +month.slice(5, 7) - 1 + n
  const d = new Date(Date.UTC(y, m, 1))
  return d.toISOString().slice(0, 7)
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

const stepBtn = "h-9 w-9 inline-flex items-center justify-center text-gray-500 transition-colors hover:bg-gray-50 hover:text-brand-500 " +
  "disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-500"
const periodField = "h-9 px-3 border-x border-gray-200 bg-white text-sm font-medium text-gray-800 tabular-nums " +
  "focus:outline-none focus:bg-brand-50/60"

/** Previous, the field, next, as one control, with a line under it. */
function Period({ children, caption }: { children: ReactNode; caption?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white shadow-sm overflow-hidden">{children}</div>
      {caption && <div className="text-xs text-gray-500 leading-tight text-center">{caption}</div>}
    </div>
  )
}

export function DayPicker({ date, max, onChange, caption }: {
  date: string; max: string | null; onChange: (d: string) => void; caption?: ReactNode
}) {
  const { t } = useT()
  return (
    <Period caption={caption}>
      <button className={stepBtn} title={t("attendance.prevDay")} onClick={() => onChange(addDays(date, -1))}><ChevronLeft size={16} /></button>
      <input type="date" className={periodField} value={date} max={max ?? undefined} onChange={e => e.target.value && onChange(e.target.value)} />
      <button className={stepBtn} title={t("attendance.nextDay")} disabled={!!max && date >= max} onClick={() => onChange(addDays(date, 1))}><ChevronRight size={16} /></button>
    </Period>
  )
}

export function MonthPicker({ month, max, onChange, caption }: {
  month: string; max: string | null; onChange: (m: string) => void; caption?: ReactNode
}) {
  const { t } = useT()
  return (
    <Period caption={caption}>
      <button className={stepBtn} title={t("attendance.prevMonth")} onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
      <input type="month" className={periodField} value={month} max={max ?? undefined} onChange={e => e.target.value && onChange(e.target.value)} />
      <button className={stepBtn} title={t("attendance.nextMonth")} disabled={!!max && month >= max} onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
    </Period>
  )
}

/** The day picker for the header: the weekday, a holiday or weekend, and a way back to the last day. */
export function DayNav({ data, path }: { data: Reference; path: string }) {
  const { t, weekdayShort } = useLabels()
  const router = useRouter()
  const date = useDateParam(data)
  const go = (d: string) => router.replace(`${path}?date=${d}`)
  const general = data.ctx.holidays.get(date)?.find(h => h.community_id === null)
  const max = data.lastDate
  return (
    <DayPicker date={date} max={max} onChange={go} caption={
      <>
        <span>{weekdayShort(date)}</span>
        {general && <span className="text-purple-700"> · {general.description}</span>}
        {!general && isWeekend(date) && <span className="text-gray-400"> · {t("attendance.weekend")}</span>}
        {max && date !== max && (
          <> · <button className="text-brand-400 hover:text-brand-500 hover:underline" onClick={() => go(max)}>{t("attendance.lastDay")} →</button></>
        )}
      </>
    } />
  )
}

/** The month picker for the header, with the month's name under it. */
export function MonthNav({ path, max }: { path: string; max: string | null }) {
  const { monthLabel } = useLabels()
  const router = useRouter()
  const month = useMonthParam(max)
  return <MonthPicker month={month} max={max} onChange={m => router.replace(`${path}?month=${m}`)} caption={monthLabel(month)} />
}

// ─── Toolbar, counters, grouping ─────────────────────────────────────────────

/**
 * The row under the header: search and filters on the left, counters on the
 * right. The left keeps its natural width, so when both don't fit the counters
 * move to a line of their own, still on the right; on a phone each side wraps
 * within the screen.
 */
export function Toolbar({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4">
      <div className="flex flex-wrap items-center gap-2 grow shrink-0 basis-auto max-w-full">{left}</div>
      {right && <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2 max-w-full ml-auto">{right}</div>}
    </div>
  )
}

/** A label and a number. With onClick it filters, and shows when it's on. */
export function Chip({ label, value, tone = "text-gray-900", title, active, onClick }: {
  label: string; value: ReactNode; tone?: string; title?: string; active?: boolean; onClick?: () => void
}) {
  const look = `inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-sm whitespace-nowrap transition-colors ${
    active ? "border-brand-400 bg-brand-50" : "border-gray-200 bg-white"}`
  const inner = (
    <>
      <span className={active ? "text-brand-500" : "text-gray-500"}>{label}</span>
      <span className={`font-semibold tabular-nums ${tone}`}>{value}</span>
    </>
  )
  if (!onClick) return <div className={look} title={title}>{inner}</div>
  return (
    <button type="button" className={`${look} ${active ? "" : "hover:border-gray-300 hover:bg-gray-50"}`} title={title}
      aria-pressed={!!active} onClick={onClick}>{inner}</button>
  )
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
  const option = (g: Grouping, icon: ReactNode, label: string) => (
    <button type="button" aria-pressed={value === g} onClick={() => onChange(g)}
      className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md text-sm whitespace-nowrap transition-colors ${
        value === g ? "bg-white text-brand-500 font-medium shadow-sm" : "text-gray-600 hover:text-gray-900"}`}>
      {icon}{label}
    </button>
  )
  return (
    <div className="inline-flex items-center gap-0.5 rounded-lg bg-gray-100 p-1" role="group">
      {option("department", <Layers size={14} />, t("attendance.byDepartment"))}
      {option("all", <List size={14} />, t("attendance.allTogether"))}
    </div>
  )
}

/** The heading row of one group in a grouped table, across every column. */
export function GroupRow({ span, name, detail }: { span: number; name: string; detail?: ReactNode }) {
  return (
    <tr className="bg-gray-50 border-t border-gray-200">
      <th colSpan={span} scope="colgroup" className="px-4 py-2 text-left font-normal">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-brand-500">{name}</span>
          {detail && <span className="text-xs text-gray-500 tabular-nums">{detail}</span>}
        </div>
      </th>
    </tr>
  )
}

// ─── Swipes ──────────────────────────────────────────────────────────────────

const DOT: Record<"typed" | "pending", string> = { typed: "bg-amber-500", pending: "bg-sky-500" }

/**
 * A swipe's time. One typed into Infogater is underlined in amber with an
 * amber dot; one that is still only on the reader gets a sky-blue dot. The
 * title says which.
 */
export function SwipeTime({ s }: { s: DaySwipe }) {
  const { t } = useT()
  if (!s.flag) return <>{hhmm(s.t)}</>
  return (
    <span className="inline-flex items-center gap-1" title={t(`attendance.origin.${s.flag}`)}>
      <span className={s.flag === "typed" ? "text-amber-800 underline decoration-amber-400 decoration-dotted underline-offset-2" : ""}>
        {hhmm(s.t)}
      </span>
      <span className={`inline-block w-1.5 h-1.5 rounded-full ${DOT[s.flag]}`} aria-hidden />
    </span>
  )
}

/** The key to SwipeTime's dots, for the ones that appear. */
export function OriginLegend({ typed, pending }: { typed: boolean; pending: boolean }) {
  const { t } = useT()
  if (!typed && !pending) return null
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 mb-3">
      {typed && <span className="inline-flex items-center gap-1.5"><span className={`w-1.5 h-1.5 rounded-full ${DOT.typed}`} />{t("attendance.origin.typed")}</span>}
      {pending && <span className="inline-flex items-center gap-1.5"><span className={`w-1.5 h-1.5 rounded-full ${DOT.pending}`} />{t("attendance.origin.pending")}</span>}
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

// ─── Filters ─────────────────────────────────────────────────────────────────

const input = "h-9 px-3 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"

export function DepartmentSelect({ data, value, onChange, only }: {
  data: Reference; value: string; onChange: (v: string) => void; only?: Set<number | null>
}) {
  const { t } = useT()
  const list = Array.from(data.departments.entries())
    .filter(([id]) => !only || only.has(id))
    .sort((a, b) => a[1].localeCompare(b[1], "mk"))
  return (
    <select className={input} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{t("attendance.allDepartments")}</option>
      {list.map(([id, name]) => <option key={id} value={String(id)}>{name}</option>)}
    </select>
  )
}

export function NameSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useT()
  return (
    <div className="relative flex-1 min-w-[180px] max-w-xs">
      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={t("attendance.searchName")}
        className={`${input} w-full pl-8`} />
    </div>
  )
}

/** Case- and script-insensitive enough for names: lower case, trimmed. */
export function matchesName(name: string, query: string): boolean {
  const q = query.trim().toLocaleLowerCase("mk")
  return !q || name.toLocaleLowerCase("mk").includes(q)
}
