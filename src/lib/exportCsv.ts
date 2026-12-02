export type CsvValue = string | number | boolean | null | undefined

/** Download rows as a CSV file (values are quoted; the first row is the header). */
export function downloadCsv(filename: string, header: string[], rows: CsvValue[][]) {
  const quote = (v: CsvValue) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [header, ...rows].map((r) => r.map(quote).join(',')).join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** Today's date as YYYY-MM-DD, for export file names. */
export function csvDateStamp(): string {
  return new Date().toISOString().split('T')[0]
}
