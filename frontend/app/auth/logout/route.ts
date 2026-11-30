import { NextResponse, type NextRequest } from "next/server"
import { createSystemClient } from "@/lib/supabase/system-server"

export async function POST(req: NextRequest) {
  const system = await createSystemClient()
  // Local scope: global would also end this person's sessions on Map.
  await system.auth.signOut({ scope: "local" })
  return NextResponse.redirect(new URL("/login", req.url), 303)
}
