"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { translate, translateList, type Lang } from "@/lib/strings"

const LangContext = createContext<Lang>("mk")

/** Set by the server layout from the language cookie. */
export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>
}

export function useT() {
  const lang = useContext(LangContext)
  return useMemo(() => ({
    lang,
    t: (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars),
    list: (key: string) => translateList(lang, key),
  }), [lang])
}
