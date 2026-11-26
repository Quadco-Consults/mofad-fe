'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
  Receipt,
  AlertTriangle,
  Clock,
  CheckCircle,
  Search,
  RefreshCw,
  Download,
  Building,
  FileText,
  BarChart3,
  Phone,
  Mail,
  Loader2,
  Info,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { AR_BUCKET_STYLES } from '@/components/finance/AccountsReceivable'
import { financeApi, type ARDocument } from '@/lib/api/finance'
import { formatCurrency, formatDate } from '@/lib/utils'

const PAGE_SIZE = 20

const BUCKET_BADGE: Record<string, string> = {
  '0_30': 'bg-green-100 text-green-800 border-green-200',
  '31_60': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  '61_90': 'bg-orange-100 text-orange-800 border-orange-200',
  over_90: 'bg-red-100 text-red-800 border-red-200',
}

function downloadCsv(filename: string, rows: (string | number | null)[][]) {
  const csv = rows
    .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function ReceivablesPage() {
  const [activeTab, setActiveTab] = useState<'items' | 'aging' | 'customers'>('items')
  const [searchTerm, setSearchTerm] = useState('')
  const [bucketFilter, setBucketFilter] = useState('all')
  const [sortBy, setSortBy] = useState<'age' | 'amount' | 'customer'>('age')
  const [page, setPage] = useState(1)

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['finance', 'ar-aging'],
    queryFn: () => financeApi.arAging(),
  })

  const bucketLabels = useMemo(
    () => Object.fromEntries((data?.buckets ?? []).map((b) => [b.key, b.label])),
    [data],
  )

  const documents = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    const rows = (data?.documents ?? []).filter((d) => {
      const matchesSearch =
        !term ||
        (d.customer_name || '').toLowerCase().includes(term) ||
        (d.reference || '').toLowerCase().includes(term) ||
        (d.prf_number || '').toLowerCase().includes(term)
      return matchesSearch && (bucketFilter === 'all' || d.bucket === bucketFilter)
    })
    const sorters: Record<string, (a: ARDocument, b: ARDocument) => number> = {
      age: (a, b) => b.age_days - a.age_days,
      amount: (a, b) => b.outstanding - a.outstanding,
      customer: (a, b) => (a.customer_name || '').localeCompare(b.customer_name || ''),
    }
    return [...rows].sort(sorters[sortBy])
  }, [data, searchTerm, bucketFilter, sortBy])

  const customers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    return (data?.customers ?? []).filter((c) => !term || (c.name || '').toLowerCase().includes(term))
  }, [data, searchTerm])

  const pageCount = Math.max(1, Math.ceil(documents.length / PAGE_SIZE))
  const pageRows = documents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const exportCsv = () => {
    if (!data) return
    if (activeTab === 'items') {
      downloadCsv(`receivables-open-items-${data.as_of}.csv`, [
        ['Customer', 'Reference', 'Date', 'Age (days)', 'Bucket', 'Document total', 'Outstanding'],
        ...documents.map((d) => [d.customer_name, d.reference, d.date, d.age_days, bucketLabels[d.bucket], d.document_total, d.outstanding]),
      ])
    } else {
      downloadCsv(`receivables-aging-${data.as_of}.csv`, [
        ['Customer', 'Code', ...data.buckets.map((b) => b.label), 'Total outstanding', 'Credit limit', 'Payment terms'],
        ...customers.map((c) => [
          c.name, c.customer_code, ...data.buckets.map((b) => c.buckets[b.key] ?? 0), c.outstanding, c.credit_limit, c.payment_terms,
        ]),
      ])
    }
  }

  const tabs = [
    { id: 'items', label: 'Open Items', icon: BarChart3 },
    { id: 'aging', label: 'Aging Report', icon: FileText },
    { id: 'customers', label: 'By Customer', icon: Building },
  ] as const

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center">
              <Receipt className="h-6 w-6 mr-2 text-blue-600" />
              Accounts Receivable
            </h1>
            <p className="text-muted-foreground">Customer balances owed, aged from the sales PRFs they relate to</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data || data.customer_count === 0}>
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-24 text-gray-500">
            <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading receivables...
          </div>
        ) : error ? (
          <Card>
            <CardContent className="p-6 flex items-center gap-3 text-red-700">
              <AlertTriangle className="h-5 w-5" />
              <span>{(error as any)?.message || 'Failed to load receivables.'}</span>
              <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
            </CardContent>
          </Card>
        ) : data ? (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground flex items-center gap-1">Total Receivables <StatHint /></p>
                    <p className="text-2xl font-bold text-primary"><StatValue value={data.total_outstanding} /></p>
                    <p className="text-xs text-muted-foreground mt-1">{data.customer_count} customers · {data.document_count} open items</p>
                  </div>
                  <Receipt className="h-10 w-10 text-primary/60" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground flex items-center gap-1">Older than 30 days <StatHint /></p>
                    <p className="text-2xl font-bold text-red-600"><StatValue value={data.overdue_over_30} /></p>
                    <p className="text-xs text-red-600 mt-1">
                      {data.total_outstanding > 0 ? ((data.overdue_over_30 / data.total_outstanding) * 100).toFixed(1) : '0.0'}% of total
                    </p>
                  </div>
                  <AlertTriangle className="h-10 w-10 text-red-600/60" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Days Sales Outstanding</p>
                    <p className="text-2xl font-bold text-orange-600">
                      {data.dso_days != null ? `${data.dso_days.toFixed(0)} days` : '—'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      vs {formatCurrency(data.sales_last_90_days)} sales in last 90 days
                    </p>
                  </div>
                  <Clock className="h-10 w-10 text-orange-600/60" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground flex items-center gap-1">Collected (30 days) <StatHint /></p>
                    <p className="text-2xl font-bold text-green-600"><StatValue value={data.collected_last_30_days} /></p>
                    <p className="text-xs text-muted-foreground mt-1">Customer payments recorded</p>
                  </div>
                  <CheckCircle className="h-10 w-10 text-green-600/60" />
                </CardContent>
              </Card>
            </div>

            {/* Aging buckets */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {data.buckets.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => { setBucketFilter(bucketFilter === b.key ? 'all' : b.key); setActiveTab('items'); setPage(1) }}
                  className={`p-4 rounded-lg border text-left transition-shadow hover:shadow ${AR_BUCKET_STYLES[b.key] || ''} ${bucketFilter === b.key ? 'ring-2 ring-offset-1 ring-blue-400' : ''}`}
                >
                  <div className="text-xs font-medium flex items-center gap-1">{b.label} <StatHint /></div>
                  <div className="text-lg font-bold"><StatValue value={b.amount} /></div>
                  <div className="text-xs opacity-80">{b.count} item{b.count === 1 ? '' : 's'}</div>
                </button>
              ))}
            </div>

            <div className="flex items-start gap-2 text-xs text-gray-500">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                PRFs have no due date, so balances are aged by days since the PRF date. A customer&apos;s balance is matched
                to their newest sales PRFs first; anything left over (e.g. the opening balance) is shown as an
                &quot;Opening / unmatched balance&quot; line. Figures as of {formatDate(data.as_of)}.
              </span>
            </div>

            {/* Tabs and search */}
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="flex flex-wrap gap-2">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      activeTab === tab.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    <tab.icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex-1 relative md:max-w-sm md:ml-auto">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search customer or reference..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1) }}
                />
              </div>
            </div>

            {data.customer_count === 0 ? (
              <Card>
                <CardContent className="py-16 text-center text-gray-500">
                  <CheckCircle className="h-10 w-10 mx-auto mb-3 text-green-500" />
                  No customer currently owes a balance.
                </CardContent>
              </Card>
            ) : activeTab === 'items' ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <span>Open Items</span>
                    <div className="flex gap-2">
                      <select
                        className="px-3 py-2 border border-gray-300 rounded-md text-sm"
                        value={bucketFilter}
                        onChange={(e) => { setBucketFilter(e.target.value); setPage(1) }}
                      >
                        <option value="all">All ages</option>
                        {data.buckets.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                      </select>
                      <select
                        className="px-3 py-2 border border-gray-300 rounded-md text-sm"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      >
                        <option value="age">Oldest first</option>
                        <option value="amount">Largest first</option>
                        <option value="customer">Customer A-Z</option>
                      </select>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {documents.length === 0 ? (
                    <p className="py-10 text-center text-gray-500">No open items match your filters.</p>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b text-left text-gray-600">
                              <th className="py-3 px-3">Reference</th>
                              <th className="py-3 px-3">Customer</th>
                              <th className="py-3 px-3">Date</th>
                              <th className="py-3 px-3 text-right">Age</th>
                              <th className="py-3 px-3">Bucket</th>
                              <th className="py-3 px-3 text-right">PRF total</th>
                              <th className="py-3 px-3 text-right">Outstanding</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pageRows.map((d, i) => (
                              <tr key={`${d.type}-${d.id ?? d.customer_id}-${i}`} className="border-b hover:bg-gray-50">
                                <td className="py-3 px-3">
                                  {d.type === 'prf' && d.id ? (
                                    <Link href={`/orders/prf/${d.id}`} className="font-medium text-blue-600 hover:underline">
                                      {d.reference}
                                    </Link>
                                  ) : (
                                    <span className="font-medium text-gray-700">{d.reference}</span>
                                  )}
                                  {d.description && <div className="text-xs text-gray-500 truncate max-w-[220px]">{d.description}</div>}
                                </td>
                                <td className="py-3 px-3">
                                  <Link href={`/customers/${d.customer_id}`} className="hover:underline">{d.customer_name}</Link>
                                </td>
                                <td className="py-3 px-3 whitespace-nowrap">{d.date ? formatDate(d.date) : '-'}</td>
                                <td className="py-3 px-3 text-right whitespace-nowrap">
                                  {d.age_days}d
                                  {d.days_overdue ? <div className="text-xs text-red-600">{d.days_overdue}d past terms</div> : null}
                                </td>
                                <td className="py-3 px-3">
                                  <span className={`px-2 py-1 text-xs font-medium rounded-full border ${BUCKET_BADGE[d.bucket] || ''}`}>
                                    {bucketLabels[d.bucket] || d.bucket}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right">{formatCurrency(d.document_total)}</td>
                                <td className="py-3 px-3 text-right font-semibold">{formatCurrency(d.outstanding)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {pageCount > 1 && (
                        <Pagination
                          className="mt-4"
                          currentPage={page}
                          totalPages={pageCount}
                          totalCount={documents.length}
                          pageSize={PAGE_SIZE}
                          onPageChange={setPage}
                        />
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            ) : activeTab === 'aging' ? (
              <Card>
                <CardHeader>
                  <CardTitle>Receivables Aging by Customer</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-3 px-3 font-semibold">Customer</th>
                          <th className="text-right py-3 px-3 font-semibold">Items</th>
                          {data.buckets.map((b) => (
                            <th key={b.key} className="text-right py-3 px-3 font-semibold whitespace-nowrap">{b.label}</th>
                          ))}
                          <th className="text-right py-3 px-3 font-semibold bg-gray-50">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {customers.map((c) => (
                          <tr key={c.customer_id} className="border-b hover:bg-gray-50">
                            <td className="py-3 px-3 font-medium">
                              <Link href={`/customers/${c.customer_id}`} className="hover:underline">{c.name}</Link>
                            </td>
                            <td className="py-3 px-3 text-right text-gray-600">{c.document_count}</td>
                            {data.buckets.map((b) => (
                              <td key={b.key} className="py-3 px-3 text-right">
                                {c.buckets[b.key] ? formatCurrency(c.buckets[b.key]) : '-'}
                              </td>
                            ))}
                            <td className="py-3 px-3 text-right font-bold bg-gray-50">{formatCurrency(c.outstanding)}</td>
                          </tr>
                        ))}
                        <tr className="bg-blue-50 font-bold">
                          <td className="py-3 px-3">TOTAL</td>
                          <td className="py-3 px-3 text-right">{data.document_count}</td>
                          {data.buckets.map((b) => (
                            <td key={b.key} className="py-3 px-3 text-right">{formatCurrency(b.amount)}</td>
                          ))}
                          <td className="py-3 px-3 text-right">{formatCurrency(data.total_outstanding)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {customers.length === 0 && (
                  <p className="col-span-full py-10 text-center text-gray-500">No customers match your search.</p>
                )}
                {customers.map((c) => {
                  const over30 = c.outstanding - (c.buckets['0_30'] || 0)
                  const utilisation = c.credit_limit > 0 ? (c.outstanding / c.credit_limit) * 100 : null
                  return (
                    <Card key={c.customer_id} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-3 gap-2">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-gray-900 truncate">{c.name}</h3>
                            <p className="text-xs text-muted-foreground">
                              {c.customer_code} · {c.document_count} open item{c.document_count === 1 ? '' : 's'}
                            </p>
                          </div>
                          <Building className="h-5 w-5 text-gray-400 shrink-0" />
                        </div>
                        <div className="space-y-1.5 text-sm">
                          <div className="flex justify-between"><span className="text-gray-600">Outstanding</span><span className="font-bold">{formatCurrency(c.outstanding)}</span></div>
                          {over30 > 0 && (
                            <div className="flex justify-between"><span className="text-red-600">Older than 30 days</span><span className="font-semibold text-red-600">{formatCurrency(over30)}</span></div>
                          )}
                          <div className="flex justify-between"><span className="text-gray-600">Credit limit</span><span>{c.credit_limit ? formatCurrency(c.credit_limit) : 'None set'}</span></div>
                          {utilisation != null && (
                            <div className="flex justify-between"><span className="text-gray-600">Limit used</span><span className={utilisation > 100 ? 'text-red-600 font-semibold' : ''}>{utilisation.toFixed(0)}%</span></div>
                          )}
                          <div className="flex justify-between"><span className="text-gray-600">Terms</span><span>{c.payment_terms || '-'}</span></div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Link href={`/customers/${c.customer_id}`} className="flex-1">
                            <Button variant="outline" size="sm" className="w-full">Details</Button>
                          </Link>
                          {c.phone && (
                            <a href={`tel:${c.phone}`}><Button variant="outline" size="sm"><Phone className="h-4 w-4" /></Button></a>
                          )}
                          {c.email && (
                            <a href={`mailto:${c.email}`}><Button variant="outline" size="sm"><Mail className="h-4 w-4" /></Button></a>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </>
        ) : null}
      </div>
    </AppLayout>
  )
}
