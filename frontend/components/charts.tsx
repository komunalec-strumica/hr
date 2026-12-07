"use client"

// The pieces Преглед and Аналитика are built from, drawn as in the Structure
// app's overview: tiles, panels, bar rows, a column chart and a legend. Plain
// HTML and CSS (app/globals.css), no chart library.
//
// Every mark carries a data-tip (components/TipLayer.tsx shows it on hover and
// focus), and each chart has the same figures in a table for screen readers.

import Link from "next/link"
import type { ReactNode } from "react"

// ─── Tiles ───────────────────────────────────────────────────────────────────

export interface Delta { text: string; vs: string; tone?: "good" | "bad" }

/** One headline figure: the number, what it is, a line of context, and how it moved. */
export function Tile({ value, unit, label, sub, href, delta, title }: {
  value: ReactNode; unit?: string; label: string; sub?: ReactNode; href?: string; delta?: Delta | null; title?: string
}) {
  const body = (
    <>
      <b>{value}{unit && <small>{unit}</small>}</b>
      <span>{label}</span>
      {sub && <small>{sub}</small>}
      {delta && <em className={`delta ${delta.tone ?? ""}`}>{delta.text} <i>{delta.vs}</i></em>}
    </>
  )
  return href
    ? <Link href={href} className="tile" title={title}>{body}</Link>
    : <div className="tile" title={title}>{body}</div>
}

/** A signed change, coloured by whether that direction is good. Null when there's nothing to compare. */
export function delta(now: number | null, before: number | null, o: {
  vs: string; format: (diff: number) => string; upIsGood?: boolean; relative?: boolean
}): Delta | null {
  if (now === null || before === null || (o.relative && before === 0)) return null
  const diff = o.relative ? (now - before) / before * 100 : now - before
  const shown = o.format(Math.abs(diff))
  if (/^0([.,:]0+)?\D*$/.test(shown)) return { text: "=", vs: o.vs }
  const up = diff > 0
  const tone = o.upIsGood === undefined ? undefined : up === o.upIsGood ? "good" : "bad"
  return { text: `${up ? "▲" : "▼"} ${shown}`, vs: o.vs, tone }
}

// ─── Panels ──────────────────────────────────────────────────────────────────

export function Panel({ title, sub, note, right, children, id, className = "" }: {
  title: string; sub?: string; note?: ReactNode; right?: ReactNode; children: ReactNode; id?: string; className?: string
}) {
  const h2 = <h2>{title}{sub && <small>{sub}</small>}</h2>
  return (
    <section className={`panel ${className}`} id={id}>
      {right ? <div className="panel-head">{h2}<div className="flex flex-wrap items-center gap-2">{right}</div></div> : h2}
      {note && <p className="note">{note}</p>}
      {children}
    </section>
  )
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return <div className="legend">{items.map(x => <span key={x.label}><i style={{ background: x.color }} />{x.label}</span>)}</div>
}

/** A name, a bar for its share of a whole, and the figures. Links when given somewhere to go. */
export function BarRow({ name, sub, share, value, tip, href }: {
  name: string; sub?: string; share: number; value: string; tip: string; href?: string
}) {
  const body = (
    <>
      <div className="name" title={name}>{name}{sub && <small>{sub}</small>}</div>
      <div className="track"><i style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} /></div>
      <div className="val">{value}</div>
    </>
  )
  return href
    ? <Link href={href} className="bar-row" data-tip={tip}>{body}</Link>
    : <div className="bar-row" data-tip={tip}>{body}</div>
}

/** A thin bar for a share, for a table cell beside its figure. */
export function Meter({ share }: { share: number | null }) {
  return <div className="track thin"><i style={{ width: `${Math.max(0, Math.min(1, share ?? 0)) * 100}%`, visibility: share ? "visible" : "hidden" }} /></div>
}

// ─── Columns ─────────────────────────────────────────────────────────────────

export interface Col {
  key: string
  name: string                  // in full, for the table: "Пон 07.12.2026"
  label?: string                // under the column; "\n" breaks the line
  value: number
  muted?: boolean               // recedes: a weekend or holiday
  mark?: boolean                // print the value over the column
  tip: string
  href?: string
}

/** Round steps for a value axis that starts at zero. */
function axis(max: number, whole: boolean): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0, 1] }
  const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p
  let step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
  if (whole) step = Math.max(1, Math.round(step))
  const top = Math.ceil(max / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v)
  return { top, ticks }
}

/**
 * Columns from one baseline. The whole slot is the hover target, and a link
 * (so it takes keyboard focus) when the column leads somewhere. A few values
 * are printed (the caller marks which), the axis and the tooltip carry the
 * rest, and a table repeats every figure for screen readers.
 */
export function Columns({ data, caption, valueHead, height = 150, whole = true, format = String }: {
  data: Col[]; caption: string; valueHead: string; height?: number; whole?: boolean; format?: (n: number) => string
}) {
  const { top, ticks } = axis(Math.max(0, ...data.map(d => d.value)), whole)
  const pct = (v: number) => `${v / top * 100}%`
  return (
    <figure className="m-0">
      <div className="cols">
        <div className="yaxis" style={{ height }}>
          {ticks.map(v => <span key={v} style={{ bottom: pct(v) }}>{format(v)}</span>)}
        </div>
        <div className="plot" style={{ height }}>
          {ticks.slice(1).map(v => <span key={v} className="grid" style={{ bottom: pct(v) }} />)}
          <div className="slots">
            {data.map(d => {
              const cls = `slot ${d.muted ? "muted" : ""} ${d.value ? "" : "zero"}`
              const inner = (
                <>
                  {d.mark && d.value > 0 && <em style={{ bottom: pct(d.value) }}>{format(d.value)}</em>}
                  <i style={{ height: pct(d.value) }} />
                </>
              )
              return d.href
                ? <Link key={d.key} href={d.href} className={cls} data-tip={d.tip} aria-label={d.tip.split("\n").join(", ")}>{inner}</Link>
                : <div key={d.key} className={cls} data-tip={d.tip}>{inner}</div>
            })}
          </div>
        </div>
        <div className="xaxis">
          {data.map(d => <span key={d.key} className={d.muted ? "off" : ""}>{d.label ?? ""}</span>)}
        </div>
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead><tr><th scope="col">{caption}</th><th scope="col">{valueHead}</th></tr></thead>
        <tbody>{data.map(d => <tr key={d.key}><th scope="row">{d.name}</th><td>{format(d.value)}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

/** Marks the highest column and the last one, so two values are printed and the rest stay quiet. */
export function markPeaks(cols: Col[]): Col[] {
  let best = -1
  cols.forEach((c, i) => { if (c.value > 0 && (best < 0 || c.value > cols[best].value)) best = i })
  let last = cols.length - 1
  while (last >= 0 && !cols[last].value) last--
  return cols.map((c, i) => (i === best || i === last ? { ...c, mark: true } : c))
}
