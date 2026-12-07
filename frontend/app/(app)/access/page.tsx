"use client"

// Пристап: which Komunalec logins may use this app. The list is
// infogater.viewers; a switch puts a login on it or takes it off, at once.
// Only people marked can_manage there see this page, and the database checks
// that again on every call (migration 134). It can't create logins, and it
// can't remove or appoint a manager: that stays in SQL with the data owner.

import { useCallback, useEffect, useMemo, useState } from "react"
import { Chip, NameSearch, Toolbar, matchesName } from "@/components/attendance/format"
import { Panel } from "@/components/charts"
import { loadAccess, setAccess, type AccessEvent, type AccessPerson } from "@/lib/attendance-data"
import { useT } from "@/lib/i18n"

/** An ISO timestamp as "07.12.2026 15:40", in the browser's time zone. */
function stamp(iso: string | null): string {
  if (!iso) return "—"
  const s = new Date(iso).toLocaleString("sv-SE")     // "2026-12-07 15:40:12"
  return `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)} ${s.slice(11, 16)}`
}

export default function AccessPage() {
  const { t } = useT()
  const [people, setPeople] = useState<AccessPerson[] | null>(null)
  const [history, setHistory] = useState<AccessEvent[]>([])
  const [error, setError] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [only, setOnly] = useState(false)

  const load = useCallback(() => loadAccess().then(r => { setPeople(r.people); setHistory(r.history) }), [])
  useEffect(() => { load().catch(e => setError(e?.message ?? String(e))) }, [load])

  async function toggle(p: AccessPerson) {
    setBusy(p.id)
    setFailed(null)
    try {
      await setAccess(p.id, !p.viewer)
      await load()
    } catch (e: any) {
      setFailed(t("access.failed", { error: e?.message ?? String(e) }))
    } finally {
      setBusy(null)
    }
  }

  const shown = useMemo(() => (people ?? [])
    .filter(p => (!only || p.viewer) && (matchesName(p.name ?? "", query) || matchesName(p.email, query)))
    .sort((a, b) => Number(b.manager) - Number(a.manager) || Number(b.viewer) - Number(a.viewer) || (a.name ?? a.email).localeCompare(b.name ?? b.email, "mk")),
  [people, only, query])

  if (error) {
    return <div className="page"><p className="panel text-sm text-ink-2">{error === "forbidden" ? t("access.forbidden") : t("attendance.loadError", { error })}</p></div>
  }

  return (
    <div className="page" style={{ maxWidth: 1040 }}>
      <h2 className="page-title">{t("access.title")}</h2>
      <p className="page-note">{t("access.note")}</p>

      <Toolbar
        left={<NameSearch value={query} onChange={setQuery} placeholder={t("access.search")} />}
        right={people && <>
          <Chip label={t("access.all")} value={people.length} active={!only} onClick={() => setOnly(false)} />
          <Chip label={t("access.allowed")} value={people.filter(p => p.viewer).length} tone="ok" active={only} onClick={() => setOnly(!only)} />
        </>}
      />

      {failed && <p className="text-bad text-sm mb-3">{failed}</p>}
      {!people && <p className="muted text-sm">{t("app.loading")}</p>}

      {people && (
        <div className="table-wrap free mb-3">
          <table className="data">
            <thead>
              <tr>
                <th>{t("access.user")}</th>
                <th>{t("access.access")}</th>
                <th className="hidden sm:table-cell">{t("access.lastSeen")}</th>
                <th className="hidden sm:table-cell">{t("access.since")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(p => (
                <tr key={p.id}>
                  <td>
                    <div className="font-semibold">{p.name ?? p.email}</div>
                    {p.name && <div className="text-xs muted">{p.email}</div>}
                  </td>
                  <td className="fit">
                    <div className="flex items-center gap-2.5">
                      <button type="button" role="switch" className="switch" aria-checked={p.viewer} aria-label={`${t("access.access")}: ${p.name ?? p.email}`}
                        disabled={p.manager || busy !== null} title={p.manager ? t("access.managerHint") : undefined} onClick={() => toggle(p)} />
                      {p.manager
                        ? <span className="badge info" title={t("access.managerHint")}>{t("access.manager")}</span>
                        : <span className={p.viewer ? "text-ink" : "muted"}>{p.viewer ? t("access.has") : t("access.none")}</span>}
                    </div>
                  </td>
                  <td className="fit tabular-nums text-ink-2 hidden sm:table-cell">{stamp(p.lastSeen)}</td>
                  <td className="fit tabular-nums text-ink-2 hidden sm:table-cell">{p.viewer ? stamp(p.since) : "—"}</td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={4} className="muted">{t("access.empty")}</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {people && (
        <Panel title={t("access.history")}>
          {history.length === 0 && <p className="muted text-sm">{t("access.noHistory")}</p>}
          <ul className="text-[13px]">
            {history.map((h, k) => (
              <li key={k} className="py-1 border-b border-line last:border-0">
                <span className="tabular-nums text-ink-2 mr-2">{stamp(h.at)}</span>
                {t(h.action === "grant" ? "access.granted" : "access.revoked", { by: h.by ?? "—", user: h.user ?? "—" })}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}
