import { NextResponse } from "next/server"
import type { PostgrestError } from "@supabase/supabase-js"
import { createSystemClient } from "@/lib/supabase/system-server"

// Shared by the /api/attendance routes. They read with the signed-in person's
// own token; the database refuses anyone not on infogater.viewers.

export const DATE = /^\d{4}-\d{2}-\d{2}$/

const NO_STORE = { "Cache-Control": "no-store" }

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE })
}

/** Maps a database error to a response without passing its details on. */
export function fail(where: string, error: PostgrestError) {
  if (error.code === "42501") return json({ error: "forbidden" }, 403)
  if (error.code === "22023" || error.code === "22007" || error.code === "22008") return json({ error: "bad_request" }, 400)
  console.error(`${where}: ${error.code} ${error.message}`)
  return json({ error: "failed" }, 500)
}

/** The person's client for the `infogater` schema, or null without a session. */
export async function infogater() {
  const system = await createSystemClient()
  const { data: { session } } = await system.auth.getSession()
  return session ? system.schema("infogater") : null
}
