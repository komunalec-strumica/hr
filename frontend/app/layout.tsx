import type { Metadata } from "next"
import type { ReactNode } from "react"
import "@/app/globals.css"

export const metadata: Metadata = {
  title: "Човечки ресурси · Комуналец",
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="mk">
      <body>{children}</body>
    </html>
  )
}
