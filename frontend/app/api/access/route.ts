import type { NextRequest } from "next/server"
import { fail, infogater, json } from "@/lib/api"

export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Who may use the app (infogater.viewers), for the Пристап page. Both calls
// go out with the signed-in person's own token; the database functions refuse
// anyone who doesn't keep the list, and log every grant and removal in
// infogater.access_log.

// Every System login, whether it is on the list, and the last changes.
export async function GET() {
  const db = await infogater()
  if (!db) return json({ error: "unauthorized" }, 401)

  const { data, error } = await db.rpc("access_list")
  if (error) return fail("access_list", error)
  return json(data ?? { people: [], history: [] })
}

// Puts one login on the list or takes it off.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body || typeof body.user !== "string" || !UUID.test(body.user) || typeof body.allowed !== "boolean") {
    return json({ error: "bad_request" }, 400)
  }

  const db = await infogater()
  if (!db) return json({ error: "unauthorized" }, 401)

  const { error } = await db.rpc("access_set", { p_user: body.user, p_allowed: body.allowed })
  if (error) return fail("access_set", error)
  return json({ ok: true })
}
