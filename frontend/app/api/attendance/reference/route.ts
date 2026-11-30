import { fail, infogater, json } from "@/lib/api"

export const dynamic = "force-dynamic"

// The tables the pages need besides swipes. No ЕМБГ: the pages don't show it.
// Nationality and religion IDs come along only to match community holidays.
export async function GET() {
  const db = await infogater()
  if (!db) return json({ error: "unauthorized" }, 401)

  const allowed = await db.rpc("can_view")
  if (allowed.error) return fail("can_view", allowed.error)
  if (allowed.data !== true) return json({ error: "forbidden" }, 403)

  const [employees, departments, readers, codes, holidays, settings, imports] = await Promise.all([
    db.from("employees").select("source_id, pers_no, first_name, last_name, department_id, nationality_id, religion_id, removed_at"),
    db.from("departments").select("source_id, name"),
    db.from("readers").select("source_id, location"),
    db.from("work_codes").select("code, description, type_id, spans_two_days, start_time, end_time, start_round_before, start_round_after, end_round_before, end_round_after, is_shift").order("code"),
    db.from("holidays").select("holiday_date, community_id, description").gte("holiday_date", "2020-01-01").order("holiday_date"),
    db.from("settings").select("source_id, value"),
    db.from("imports").select("exported_at").not("finished_at", "is", null).order("exported_at", { ascending: false }).limit(1),
  ])
  for (const [name, r] of Object.entries({ employees, departments, readers, codes, holidays, settings, imports })) {
    if (r.error) return fail(name, r.error)
  }

  return json({
    employees: employees.data,
    departments: departments.data,
    readers: readers.data,
    codes: codes.data,
    holidays: holidays.data,
    settings: settings.data,
    dataUntil: imports.data?.[0]?.exported_at ?? null,
  })
}
