'use client'

import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './Button'

/**
 * The one table for lists (MOFAD redesign kit): search, filter chips, sortable columns, CSV export,
 * and proper loading / empty / error states - so pages stop building their own.
 */
export interface Column<T> {
  key: string
  header: string
  /** Cell content; defaults to row[key]. */
  render?: (row: T) => React.ReactNode
  /** Value used to sort and export; defaults to row[key]. */
  value?: (row: T) => string | number | null | undefined
  align?: 'left' | 'right' | 'center'
  sortable?: boolean
  className?: string
}

export interface FilterChip<T> {
  value: string
  label: string
  test: (row: T) => boolean
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  error,
  emptyTitle = 'Nothing here yet',
  emptyText,
  searchPlaceholder = 'Search…',
  searchText,
  filters,
  defaultFilter,
  exportName,
  onRowClick,
  toolbar,
  caption,
}: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  loading?: boolean
  error?: string | null
  emptyTitle?: string
  emptyText?: string
  searchPlaceholder?: string
  /** Text a row is searched by; omit to hide the search box. */
  searchText?: (row: T) => string
  filters?: FilterChip<T>[]
  defaultFilter?: string
  /** File name for CSV export; omit to hide the button. */
  exportName?: string
  onRowClick?: (row: T) => void
  toolbar?: React.ReactNode
  caption?: string
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(defaultFilter ?? '')
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)

  const valueOf = (col: Column<T>, row: T) => (col.value ? col.value(row) : (row as any)[col.key])

  const shown = useMemo(() => {
    let out = rows
    const chip = filters?.find((f) => f.value === filter)
    if (chip) out = out.filter(chip.test)
    const q = query.trim().toLowerCase()
    if (q && searchText) out = out.filter((r) => searchText(r).toLowerCase().includes(q))
    if (sort) {
      const col = columns.find((c) => c.key === sort.key)
      if (col) {
        out = [...out].sort((a, b) => {
          const va = valueOf(col, a) ?? ''
          const vb = valueOf(col, b) ?? ''
          const na = Number(va), nb = Number(vb)
          const cmp = !isNaN(na) && !isNaN(nb) && va !== '' && vb !== '' ? na - nb : String(va).localeCompare(String(vb))
          return cmp * sort.dir
        })
      }
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, filter, query, sort, columns, filters, searchText])

  const exportCsv = () => {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [columns.map((c) => esc(c.header)).join(',')]
    for (const row of shown) lines.push(columns.map((c) => esc(valueOf(c, row))).join(','))
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${exportName}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  const toggleSort = (key: string) =>
    setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }))

  const align = (a?: string) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left')
  const hasToolbar = searchText || filters?.length || exportName || toolbar

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      {hasToolbar && (
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-gray-50/60 px-4 py-3">
          {searchText && (
            <label className="relative flex-1 min-w-[200px] max-w-sm">
              <span className="sr-only">{searchPlaceholder}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-10 w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </label>
          )}
          {filters?.length ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
              {[{ value: '', label: 'All' } as { value: string; label: string }, ...filters].map((f) => (
                <button
                  key={f.value || 'all'}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    'h-10 rounded-lg border px-3 text-sm',
                    filter === f.value
                      ? 'border-primary-600 bg-primary-50 font-semibold text-primary-700'
                      : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                  )}
                >
                  {f.label}
                  {f.value && <span className="ml-1.5 text-xs text-gray-500">{rows.filter((filters.find((x) => x.value === f.value) as FilterChip<T>).test).length}</span>}
                </button>
              ))}
            </div>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {toolbar}
            {exportName && (
              <Button variant="outline" size="sm" onClick={exportCsv} disabled={!shown.length}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" /> Export CSV
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-gray-50 text-gray-700">
            <tr>
              {columns.map((col) => (
                <th key={col.key} scope="col" className={cn('px-4 py-3 text-xs font-semibold', align(col.align), col.className)}
                  aria-sort={sort?.key === col.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                  {col.sortable ? (
                    <button type="button" onClick={() => toggleSort(col.key)} className="inline-flex items-center gap-1 font-semibold hover:text-gray-900">
                      {col.header}
                      {sort?.key === col.key && (sort.dir === 1 ? <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />)}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={`s${i}`}>
                  {columns.map((c) => (
                    <td key={c.key} className="px-4 py-3"><div className="h-4 w-full max-w-[160px] animate-pulse rounded bg-gray-100" /></td>
                  ))}
                </tr>
              ))
            ) : error ? (
              <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-red-700">{error}</td></tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center">
                  <p className="font-semibold text-gray-800">{query || filter ? 'No matches' : emptyTitle}</p>
                  {(query || filter) ? <p className="mt-1 text-sm text-gray-600">Try another search or filter.</p> : emptyText && <p className="mt-1 text-sm text-gray-600">{emptyText}</p>}
                </td>
              </tr>
            ) : (
              shown.map((row) => (
                <tr key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && 'cursor-pointer hover:bg-gray-50')}>
                  {columns.map((col) => (
                    <td key={col.key} className={cn('px-4 py-3', align(col.align), col.className)}>
                      {col.render ? col.render(row) : String(valueOf(col, row) ?? '')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
