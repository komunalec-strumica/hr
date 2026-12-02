import type { NextRequest } from "next/server"
import { DATE, fail, infogater, json } from "@/lib/api"

export const dynamic = "force-dynamic"

// Swipe changes the sync found from one date to another: edits, deletions and
// restores made in Infogater, with the values before and after. The database
// function checks the list and logs the read in infogater.access_log.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const from = q.get("from") ?? "", to = q.get("to") ?? ""
  if (!DATE.test(from) || !DATE.test(to)) return json({ error: "bad_request" }, 400)

  const db = await infogater()
  if (!db) return json({ error: "unauthorized" }, 401)

  const { data, error } = await db.rpc("swipe_changes_between", { p_from: from, p_to: to })
  if (error) return fail("swipe_changes_between", error)
  return json(data ?? [])
}
