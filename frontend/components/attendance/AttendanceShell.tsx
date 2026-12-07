"use client"

// Loads the reference tables every page needs (employees, departments, codes,
// holidays, when the data was taken) and hands them to the page. The header
// (components/AppHeader.tsx) carries the title, the menu and the day or month
// picker. Access is checked by app/(app)/layout.tsx and by the database on
// every read.

import { useReference, type Reference } from "@/lib/attendance-data"
import { useT } from "@/lib/i18n"

export default function AttendanceShell({ children }: { children: (ref: Reference) => React.ReactNode }) {
  const { t } = useT()
  const { ref, error } = useReference()
  return (
    <div className="page">
      {error && <p className="text-bad text-sm">{t("attendance.loadError", { error })}</p>}
      {!error && !ref && <p className="muted text-sm">{t("app.loading")}</p>}
      {ref && children(ref)}
    </div>
  )
}
