"use client"

// One tooltip for the whole app. Anything with a data-tip attribute shows it
// on hover and on keyboard focus; the first line is set in bold and "\n"
// starts a new line. The text goes in with textContent, never as HTML. What a
// tooltip says is always on the page some other way too: a label, a table
// column, or the page a mark links to.

import { useEffect, useRef } from "react"

export default function TipLayer() {
  const el = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const tip = el.current
    if (!tip) return
    const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tip]") : null)
    const place = (x: number, y: number) => {
      const w = tip.offsetWidth, h = tip.offsetHeight
      tip.style.left = `${Math.max(6, Math.min(x + 12, window.innerWidth - w - 6))}px`
      tip.style.top = `${y + 16 + h > window.innerHeight ? Math.max(6, y - h - 10) : y + 16}px`
    }
    const show = (node: HTMLElement) => {
      tip.textContent = node.dataset.tip ?? ""
      tip.style.display = tip.textContent ? "block" : "none"
    }
    const hide = () => { tip.style.display = "none" }

    const move = (e: PointerEvent) => {
      const node = target(e)
      if (!node) return hide()
      show(node)
      place(e.clientX, e.clientY)
    }
    const focus = (e: FocusEvent) => {
      const node = target(e)
      if (!node) return
      show(node)
      const r = node.getBoundingClientRect()
      place(r.left + r.width / 2, r.bottom - 8)
    }
    document.addEventListener("pointermove", move)
    document.addEventListener("pointerdown", hide)
    document.addEventListener("focusin", focus)
    document.addEventListener("focusout", hide)
    document.addEventListener("scroll", hide, true)
    return () => {
      document.removeEventListener("pointermove", move)
      document.removeEventListener("pointerdown", hide)
      document.removeEventListener("focusin", focus)
      document.removeEventListener("focusout", hide)
      document.removeEventListener("scroll", hide, true)
    }
  }, [])

  return <div id="tip" ref={el} role="tooltip" />
}
