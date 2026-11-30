import type { NextRequest } from "next/server"
import { DATE, fail, infogater, json } from "@/lib/api"

export const dynamic = "force-dynamic"

// Counted swipes for a date range, everyone or one person. The database
// function checks the list and logs the read in infogater.access_log.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const from = q.get("from") ?? "", to = q.get("to") ?? "", employee = q.get("employee")
  if (!DATE.test(from) || !DATE.test(to) || (employee !== null && !/^\d{1,9}$/.test(employee))) {
    return json({ error: "bad_request" }, 400)
  }

  const db = await infogater()
  if (!db) return json({ error: "unauthorized" }, 401)

  const { data, error } = await db.rpc("swipes_between", {
    p_from: from, p_to: to, p_employee: employee === null ? null : Number(employee),
  })
  if (error) return fail("swipes_between", error)
  return json(data ?? [])
}
