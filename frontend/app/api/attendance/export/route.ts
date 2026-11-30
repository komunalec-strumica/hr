import type { NextRequest } from "next/server"
import { fail, infogater, json } from "@/lib/api"

export const dynamic = "force-dynamic"

// Logs a download in infogater.access_log before the page builds the file.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== "object" || Array.isArray(body) || JSON.stringify(body).length > 2000) {
    return json({ error: "bad_request" }, 400)
  }

  const db = await infogater()
  if (!db) return json({ error: "unauthorized" }, 401)

  const { error } = await db.rpc("log_export", { p_detail: body })
  if (error) return fail("log_export", error)
  return json({ ok: true })
}
