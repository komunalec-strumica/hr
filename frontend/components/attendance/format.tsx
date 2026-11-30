"use client"

// Small shared pieces for the attendance pages.

import { useT } from "@/lib/i18n"
import { ChevronLeft, ChevronRight, Search } from "lucide-react"
import { addDays, weekday, type Day, type Flag } from "@/lib/attendance"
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

/** Status text for one day: full-day code, flags, or "at work". */
export function dayStatus(day: Day, ref: Reference, flagLabel: (f: Flag, r: Reference) => string, stillIn: string): string[] {
  const out: string[] = []
  if (day.fullDayCode !== null) out.push(ref.ctx.codes.get(day.fullDayCode)?.description ?? String(day.fullDayCode))
  for (const f of day.flags) out.push(flagLabel(f, ref))
  if (day.open) out.push(stillIn)
  return out
}

const btn = "w-9 h-9 inline-flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-white"
const input = "h-9 px-3 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"

export function DayPicker({ date, max, onChange }: { date: string; max: string | null; onChange: (d: string) => void }) {
  const { t } = useT()
  return (
    <div className="flex items-center gap-1.5">
      <button className={btn} title={t("attendance.prevDay")} onClick={() => onChange(addDays(date, -1))}><ChevronLeft size={16} /></button>
      <input type="date" className={input} value={date} max={max ?? undefined} onChange={e => e.target.value && onChange(e.target.value)} />
      <button className={btn} title={t("attendance.nextDay")} disabled={!!max && date >= max} onClick={() => onChange(addDays(date, 1))}><ChevronRight size={16} /></button>
      {max && date !== max && (
        <button className="h-9 px-3 text-sm rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50" onClick={() => onChange(max)}>
          {t("attendance.lastDay")}
        </button>
      )}
    </div>
  )
}

export function MonthPicker({ month, max, onChange }: { month: string; max: string | null; onChange: (m: string) => void }) {
  const { t } = useT()
  return (
    <div className="flex items-center gap-1.5">
      <button className={btn} title={t("attendance.prevMonth")} onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
      <input type="month" className={input} value={month} max={max ?? undefined} onChange={e => e.target.value && onChange(e.target.value)} />
      <button className={btn} title={t("attendance.nextMonth")} disabled={!!max && month >= max} onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
    </div>
  )
}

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
