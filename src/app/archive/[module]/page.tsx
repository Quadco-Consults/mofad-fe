'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Archive, ArrowLeft, Info, Lock, Search, X } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent } from '@/components/ui/Card'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState } from '@/components/ui/EmptyState'
import { TableSkeleton } from '@/components/ui/Skeleton'
import apiClient from '@/lib/apiClient'
import { archiveSection, type ArchiveColumn, type ArchiveTab } from '@/lib/archive'
import { cn, formatCurrency, formatDate, formatDateTime, formatNumber } from '@/lib/utils'

const PAGE_SIZE = 25

function readValue(row: Record<string, any>, col: ArchiveColumn) {
  for (const key of [col.key, ...(col.fallback || [])]) {
    const v = row?.[key]
    if (v !== null && v !== undefined && v !== '') return v
  }
  return null
}

function display(value: any, format?: ArchiveColumn['format']): React.ReactNode {
  if (value === null || value === undefined || value === '') return <span className="text-gray-400">-</span>
  if (typeof value === 'object') return value.name ?? value.code ?? value.id ?? JSON.stringify(value)
  switch (format) {
    case 'money':
      return formatCurrency(Number(value) || 0)
    case 'number':
      return formatNumber(Number(value) || 0)
    case 'date':
      return formatDate(value)
    case 'datetime':
      return formatDateTime(value)
    case 'status':
      return (
        <span className="inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium capitalize text-gray-700">
          {String(value).replace(/_/g, ' ').toLowerCase()}
        </span>
      )
    default:
      return String(value)
  }
}

const humanize = (key: string) => key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const HIDDEN_DETAIL_KEYS = new Set(['is_archived', 'archived_at', 'archive_batch'])

function DetailPanel({ tab, id, onClose }: { tab: ArchiveTab; id: number; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['archive-detail', tab.endpoint, id],
    queryFn: () => apiClient.get<Record<string, any>>(`${tab.endpoint}${id}/`, { archived: true }),
  })
  const scalars = Object.entries(data || {}).filter(
    ([k, v]) => !HIDDEN_DETAIL_KEYS.has(k) && (v === null || typeof v !== 'object')
  )
  const lists = Object.entries(data || {}).filter(
    ([, v]) => Array.isArray(v) && v.length && typeof v[0] === 'object'
  ) as [string, Record<string, any>[]][]

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <aside
        className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
        aria-label="Archived record"
      >
        <div className="sticky top-0 flex items-center justify-between border-b bg-white px-5 py-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
            <Lock className="h-4 w-4 text-gray-400" aria-hidden="true" /> Archived record (read-only)
          </div>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-6 p-5">
          {isLoading && <TableSkeleton rows={8} columns={2} />}
          {error && <p className="text-sm text-red-600">Could not load this record.</p>}
          {data && (
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {scalars.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs font-medium text-gray-500">{humanize(k)}</dt>
                  <dd className="break-words text-sm text-gray-900">
                    {display(v, /amount|total|price|cost|balance|value|debit|credit|paid/.test(k) && !isNaN(Number(v)) ? 'money' : undefined)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {lists.map(([k, rows]) => {
            const cols = Object.keys(rows[0]).filter((c) => typeof rows[0][c] !== 'object').slice(0, 6)
            return (
              <div key={k}>
                <h3 className="mb-2 text-sm font-semibold text-gray-900">{humanize(k)}</h3>
                <div className="overflow-x-auto rounded border">
                  <table className="min-w-full text-xs">
                    <thead className="bg-gray-50">
                      <tr>{cols.map((c) => <th key={c} className="px-2 py-1.5 text-left font-medium text-gray-600">{humanize(c)}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y">
                      {rows.map((r, i) => (
                        <tr key={r.id ?? i}>{cols.map((c) => <td key={c} className="px-2 py-1.5">{display(r[c])}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
        </div>
      </aside>
    </div>
  )
}

export default function ArchivePage() {
  const params = useParams<{ module: string }>()
  const section = archiveSection(params?.module || '')
  const [tabKey, setTabKey] = useState(section?.tabs[0]?.key || '')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])
  useEffect(() => setPage(1), [debounced, tabKey])

  const tab = section?.tabs.find((t) => t.key === tabKey) || section?.tabs[0]

  const { data, isLoading, error } = useQuery({
    queryKey: ['archive', tab?.endpoint, debounced, page],
    enabled: !!tab,
    queryFn: () =>
      apiClient.get<any>(tab!.endpoint, {
        archived: true,
        page,
        page_size: PAGE_SIZE,
        ...(debounced ? { search: debounced } : {}),
      }),
  })

  if (!section || !tab) {
    return (
      <AppLayout>
        <EmptyState icon={Archive} title="No such archive" description="This archive section does not exist." />
      </AppLayout>
    )
  }

  const rows: Record<string, any>[] = Array.isArray(data) ? data : data?.results || []
  const totalCount: number = data?.paginator?.count ?? data?.count ?? rows.length
  const totalPages: number = data?.paginator?.total_pages ?? Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
              <Archive className="h-6 w-6 text-gray-500" aria-hidden="true" /> {section.title}
            </h1>
            <p className="mt-1 text-sm text-gray-600">{section.description}</p>
          </div>
          <Link href={section.liveHref} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {section.liveLabel}
          </Link>
        </div>

        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <p>
            Records from before the 2026 system. They are read-only and are not counted in dashboards or reports.
            Records imported from the old system show their import day (14 Jan 2026) as the created date, not their
            original date - use the old-system ID or number to trace them.
          </p>
        </div>

        {section.tabs.length > 1 && (
          <div className="flex gap-1 border-b" role="tablist">
            {section.tabs.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={t.key === tab.key}
                onClick={() => setTabKey(t.key)}
                className={cn(
                  '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
                  t.key === tab.key ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tab.searchPlaceholder}
                aria-label={tab.searchPlaceholder}
                className="w-full rounded-md border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {isLoading ? (
              <TableSkeleton rows={8} columns={tab.columns.length} />
            ) : error ? (
              <p className="text-sm text-red-600">Could not load the archive. Please try again.</p>
            ) : rows.length === 0 ? (
              <EmptyState icon={Archive} title="Nothing archived here" description={debounced ? 'No archived records match your search.' : 'This section has no archived records.'} />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {tab.columns.map((c) => (
                        <th key={c.key} className={cn('px-3 py-2 font-medium text-gray-600', c.align === 'right' ? 'text-right' : 'text-left')}>
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rows.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => setSelected(row.id)}
                        onKeyDown={(e) => e.key === 'Enter' && setSelected(row.id)}
                        tabIndex={0}
                        className="cursor-pointer hover:bg-gray-50 focus:bg-gray-50 focus:outline-none"
                      >
                        {tab.columns.map((c) => (
                          <td key={c.key} className={cn('whitespace-nowrap px-3 py-2', c.align === 'right' && 'text-right tabular-nums')}>
                            {display(readValue(row, c), c.format)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {totalCount > PAGE_SIZE && (
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            )}
          </CardContent>
        </Card>
      </div>
      {selected !== null && <DetailPanel tab={tab} id={selected} onClose={() => setSelected(null)} />}
    </AppLayout>
  )
}
