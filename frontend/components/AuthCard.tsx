import type { ReactNode } from "react"
import "@/app/login/login.css"

export type Lang = "mk" | "en"

const BRAND = {
  mk: { title: "Човечки ресурси", company: "ЈПКД Комуналец Струмица" },
  en: { title: "Human resources", company: "Komunalec Strumica" },
}

export function AuthCard({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <main className="login" lang={lang}>
      <div className="login-card">
        <div className="login-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.webp" alt="" width={48} height={48} />
          <div>
            <h1>{BRAND[lang].title}</h1>
            <p>{BRAND[lang].company}</p>
          </div>
        </div>
        {children}
      </div>
    </main>
  )
}
