"use client"

type Cell = string | number | null

/** Builds an .xlsx in the browser and downloads it. */
export async function downloadSheet(filename: string, sheetName: string, header: string[], rows: Cell[][]): Promise<void> {
  const XLSX = await import("xlsx")
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows])
  ws["!cols"] = header.map((h, i) => {
    const longest = rows.reduce((m, r) => Math.max(m, String(r[i] ?? "").length), h.length)
    return { wch: Math.min(Math.max(longest + 2, 8), 50) }
  })
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31)) // Excel's tab-name limit
  XLSX.writeFile(wb, filename)
}
