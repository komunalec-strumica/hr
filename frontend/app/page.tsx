import { redirect } from "next/navigation"

// The only module so far.
export default function Home() {
  redirect("/attendance")
}
