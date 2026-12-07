import { redirect } from "next/navigation"

// The app opens on Преглед.
export default function Home() {
  redirect("/overview")
}
