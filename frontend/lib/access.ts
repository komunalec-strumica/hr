import { NextResponse, type NextRequest } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"

// Who may use this app: the people on infogater.viewers, a named list the data
// owner keeps. A System login alone opens nothing.
//
// Every read goes out with the signed-in person's own token, and the database
// decides what it returns (RLS, and functions that check the list), so a bug in
// this app can't hand out more than the list allows.
export async function canView(system: SupabaseClient): Promise<boolean> {
  const { data, error } = await system.schema("infogater").rpc("can_view")
  if (error) throw new Error(`can_view: ${error.message}`)
  return data === true
}

// Whether this person keeps the list: they may add and remove viewers on
// /access. Set in SQL only (infogater.viewers.can_manage). A failure reads as
// "no", so it can hide the menu item but never open the page: the database
// checks again on every call.
export async function canManage(system: SupabaseClient): Promise<boolean> {
  const { data, error } = await system.schema("infogater").rpc("can_manage")
  if (error) {
    console.error(`can_manage: ${error.message}`)
    return false
  }
  return data === true
}

// Where to send someone who has just proved who they are. People not on the
// list are signed straight back out.
export async function admit(system: SupabaseClient, req: NextRequest, fail: (code: string) => NextResponse) {
  let allowed
  try {
    allowed = await canView(system)
  } catch (e) {
    console.error(e)
    await system.auth.signOut({ scope: "local" })
    return fail("failed")
  }
  if (!allowed) {
    await system.auth.signOut({ scope: "local" })
    return fail("no_access")
  }

  return NextResponse.redirect(new URL("/overview", req.url), 303)
}
