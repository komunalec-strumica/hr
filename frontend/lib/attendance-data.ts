"use client"

// Data for the attendance pages, from the app's own /api/attendance routes,
// which read System's Supabase project (schema `infogater`) with the signed-in
// person's token. See directives/infogater-integration.md in the parent repo.

import { useEffect, useState } from "react"
import {
  addDays, buildContext, byEmployee, computeDays, datesBetween, monthBounds,
  type Context, type Day, type Holiday, type Person, type Setting, type Swipe, type SwipeFlag, type WorkCode,
} from "@/lib/attendance"
import type { PersonDays } from "@/lib/analytics"

export interface Employee extends Person {
  persNo: number | null
  firstName: string
  lastName: string
  name: string
  departmentId: number | null
  removedAt: string | null
}

export interface Reference {
  employees: Employee[]
  employeeById: Map<number, Employee>
  departments: Map<number, string>
  readers: Map<number, string>
  codes: WorkCode[]
  ctx: Context
  dataUntil: string | null      // "YYYY-MM-DD HH:MM:SS", local: when the readers were last read (or, before that, Infogater)
  lastDate: string | null       // the date of dataUntil
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init })
  if (res.status === 401) {
    // The session ended: start again at the login.
    window.location.href = "/login"
    throw new Error("unauthorized")
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error ?? `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

// ─── Reference tables ────────────────────────────────────────────────────────

interface RawReference {
  employees: {
    source_id: number; pers_no: number | null; first_name: string; last_name: string
    department_id: number | null; nationality_id: number | null; religion_id: number | null; removed_at: string | null
  }[]
  departments: { source_id: number; name: string }[]
  readers: { source_id: number; location: string }[]
  codes: WorkCode[]
  holidays: Holiday[]
  settings: Setting[]
  dataUntil: string | null
}

let reference: Promise<Reference> | null = null

async function fetchReference(): Promise<Reference> {
  const raw = await request<RawReference>("/api/attendance/reference")

  const employees: Employee[] = raw.employees.map(e => ({
    id: e.source_id,
    persNo: e.pers_no,
    firstName: e.first_name,
    lastName: e.last_name,
    name: `${e.first_name} ${e.last_name}`.trim(),
    departmentId: e.department_id,
    nationalityId: e.nationality_id,
    religionId: e.religion_id,
    removedAt: e.removed_at,
  }))
  employees.sort((a, b) => a.name.localeCompare(b.name, "mk"))

  const dataUntil = raw.dataUntil ? raw.dataUntil.replace("T", " ") : null
  return {
    employees,
    employeeById: new Map(employees.map(e => [e.id, e])),
    departments: new Map(raw.departments.map(d => [d.source_id, d.name])),
    readers: new Map(raw.readers.map(r => [r.source_id, r.location])),
    codes: raw.codes,
    ctx: buildContext(raw.settings, raw.codes, raw.holidays, dataUntil),
    dataUntil,
    lastDate: dataUntil ? dataUntil.slice(0, 10) : null,
  }
}

export function useReference(): { ref: Reference | null; error: string | null } {
  const [ref, setRef] = useState<Reference | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (!reference) reference = fetchReference().catch(e => { reference = null; throw e })
    reference.then(r => { if (live) setRef(r) }, e => { if (live) setError(e?.message ?? String(e)) })
    return () => { live = false }
  }, [])
  return { ref, error }
}

// ─── Swipes ──────────────────────────────────────────────────────────────────

/**
 * Counted swipes from `from` through `to` (dates, inclusive), for everyone or
 * one person: Infogater's, plus reader swipes Infogater hasn't downloaded yet
 * (flag "pending"). Swipes typed into Infogater carry flag "typed".
 */
export async function loadSwipes(from: string, to: string, employeeId?: number): Promise<Swipe[]> {
  const q = new URLSearchParams({ from, to })
  if (employeeId !== undefined) q.set("employee", String(employeeId))
  const rows = await request<[number, string, number | null, number | null, SwipeFlag | null | undefined][]>(`/api/attendance/swipes?${q}`)
  return rows.map(([e, at, code, readerId, flag]) => ({ employeeId: e, at, code, readerId, flag: flag ?? null }))
}

/** Employees who swiped on a day in the `days` days before `date`. */
export async function loadRecent(date: string, days = 30): Promise<Set<number>> {
  const ids = await request<number[]>(`/api/attendance/recent?${new URLSearchParams({ date, days: String(days) })}`)
  return new Set(ids)
}

// ─── Changes ─────────────────────────────────────────────────────────────────

export type ChangeKind = "changed" | "deleted" | "restored" | "added" | "missing"
export type ChangeField = "employee_id" | "swiped_at" | "code" | "reader_id" | "card_no" | "note" | "link_id"

/**
 * A swipe the sync found edited, deleted, restored or typed in Infogater
 * ("added"), or a reader swipe that never reached Infogater ("missing", no
 * sourceId).
 */
export interface SwipeChange {
  id: number
  foundAt: string                 // "YYYY-MM-DDTHH:MM:SS", local: when the sync found it
  kind: ChangeKind
  sourceId: number | null
  employeeId: number | null       // before the change
  swipedAt: string                // before the change, local
  old: Partial<Record<ChangeField, string | number | null>>
  new: Partial<Record<ChangeField, string | number | null>>
}

/** Changes found from `from` through `to` (dates, inclusive), newest first. */
export async function loadChanges(from: string, to: string): Promise<SwipeChange[]> {
  const rows = await request<{
    id: number; found_at: string; kind: ChangeKind; source_id: number | null; employee_id: number | null
    swiped_at: string; old: SwipeChange["old"]; new: SwipeChange["new"]
  }[]>(`/api/attendance/changes?${new URLSearchParams({ from, to })}`)
  return rows.map(r => ({
    id: r.id, foundAt: r.found_at, kind: r.kind, sourceId: r.source_id, employeeId: r.employee_id,
    swipedAt: r.swiped_at, old: r.old ?? {}, new: r.new ?? {},
  }))
}

export async function logExport(detail: Record<string, unknown>): Promise<void> {
  await request("/api/attendance/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(detail),
  })
}

// ─── Everyone over a range ───────────────────────────────────────────────────

/**
 * Each employee's computed days for swipes from `from` through `to` (dates,
 * inclusive, at most 62 days apart), for everyone with a swipe in the range.
 * Callers ask for a day either side of what they show, for night shifts across
 * the edges.
 */
export async function loadPeopleDays(data: Reference, from: string, to: string): Promise<PersonDays<Employee>[]> {
  const swipes = await loadSwipes(from, to)
  const out: PersonDays<Employee>[] = []
  for (const [id, list] of Array.from(byEmployee(swipes))) {
    const emp = data.employeeById.get(id)
    if (emp) out.push({ emp, days: computeDays(list, emp, data.ctx) })
  }
  return out
}

// ─── Who may use the app ─────────────────────────────────────────────────────

export interface AccessPerson {
  id: string
  email: string
  name: string | null
  viewer: boolean
  manager: boolean
  since: string | null            // when they were put on the list
  lastSeen: string | null         // when they last read anything in the app
}

export interface AccessEvent { at: string; action: "grant" | "revoke"; by: string | null; user: string | null }

/** Every System login with whether it may use the app, and the last changes to the list. Managers only. */
export async function loadAccess(): Promise<{ people: AccessPerson[]; history: AccessEvent[] }> {
  const raw = await request<{
    people: { id: string; email: string; name: string | null; viewer: boolean; manager: boolean; since: string | null; last_seen: string | null }[]
    history: { at: string; action: "grant" | "revoke"; by_email: string | null; user_email: string | null }[]
  }>("/api/access")
  return {
    people: raw.people.map(p => ({ id: p.id, email: p.email, name: p.name, viewer: p.viewer, manager: p.manager, since: p.since, lastSeen: p.last_seen })),
    history: raw.history.map(h => ({ at: h.at, action: h.action, by: h.by_email, user: h.user_email })),
  }
}

export async function setAccess(user: string, allowed: boolean): Promise<void> {
  await request("/api/access", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user, allowed }),
  })
}

// ─── A month for everyone ────────────────────────────────────────────────────

export interface PersonMonth { emp: Employee; dept: string; days: Map<string, Day> }

/** Each employee's computed days for the month, for everyone with a swipe in it. */
export function useMonthDays(data: Reference, month: string): { people: PersonMonth[] | null; error: string | null } {
  const [people, setPeople] = useState<PersonMonth[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setPeople(null)
    setError(null)
    const { first, last } = monthBounds(month)
    // A day either side, for night shifts across the month's edges.
    loadSwipes(addDays(first, -1), addDays(last, 1))
      .then(swipes => {
        if (!live) return
        const dates = datesBetween(first, last)
        const out: PersonMonth[] = []
        for (const [id, list] of Array.from(byEmployee(swipes))) {
          const emp = data.employeeById.get(id)
          if (!emp) continue
          const days = computeDays(list, emp, data.ctx)
          if (!dates.some(d => days.has(d))) continue
          const dept = (emp.departmentId !== null && data.departments.get(emp.departmentId)) || ""
          out.push({ emp, dept, days })
        }
        out.sort((a, b) => a.dept.localeCompare(b.dept, "mk") || a.emp.name.localeCompare(b.emp.name, "mk"))
        setPeople(out)
      })
      .catch(e => { if (live) setError(e?.message ?? String(e)) })
    return () => { live = false }
  }, [month, data])

  return { people, error }
}
