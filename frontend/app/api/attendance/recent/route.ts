import type { NextRequest } from "next/server"
import { DATE, fail, infogater, json } from "@/lib/api"

export const dynamic = "force-dynamic"

// Employee IDs with a swipe in the days before a date: who the day view expects.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const date = q.get("date") ?? "", days = Number(q.get("days") ?? "30")
  if (!DATE.test(date) || !Number.isInteger(days)) return json({ error: "bad_request" }, 400)

  const db = await infogater()
  if (!db) return json({ error: "unauthorized" }, 401)

  const { data, error } = await db.rpc("recent_employees", { p_date: date, p_days: days })
  if (error) return fail("recent_employees", error)
  return json(data ?? [])
}
