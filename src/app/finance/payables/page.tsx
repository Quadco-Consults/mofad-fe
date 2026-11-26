'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
  CreditCard,
  AlertTriangle,
  Clock,
  CheckCircle,
  Search,
  RefreshCw,
  Download,
  Building,
  FileText,
  BarChart3,
  Calendar,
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
import { AP_BUCKET_STYLES } from '@/components/finance/AccountsPayable'
import { financeApi, type APDocument } from '@/lib/api/finance'
import { formatCurrency, formatDate } from '@/lib/utils'

const PAGE_SIZE = 20

const BUCKET_BADGE: Record<string, string> = {
  current: 'bg-green-100 text-green-800 border-green-200',
  '1_30': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  '31_60': 'bg-orange-100 text-orange-800 border-orange-200',
  '61_90': 'bg-red-100 text-red-800 border-red-200',
  over_90: 'bg-red-200 text-red-900 border-red-300',
}

const STATUS_LABEL: Record<string, string> = {
  approved: 'Approved',
  sent: 'Sent to supplier',
  confirmed: 'Confirmed',
  partially_delivered: 'Partially delivered',
  delivered: 'Delivered',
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

export default function PayablesPage() {
  const [activeTab, setActiveTab] = useState<'items' | 'aging' | 'suppliers' | 'schedule'>('items')
  const [searchTerm, setSearchTerm] = useState('')
  const [bucketFilter, setBucketFilter] = useState('all')
  const [sortBy, setSortBy] = useState<'due' | 'amount' | 'supplier'>('due')
  const [page, setPage] = useState(1)

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['finance', 'ap-aging'],
    queryFn: () => financeApi.apAging(),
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
        d.supplier_name.toLowerCase().includes(term) ||
        d.pro_number.toLowerCase().includes(term) ||
        (d.title || '').toLowerCase().includes(term)
      return matchesSearch && (bucketFilter === 'all' || d.bucket === bucketFilter)
    })
    const sorters: Record<string, (a: APDocument, b: APDocument) => number> = {
      due: (a, b) => a.due_date.localeCompare(b.due_date),
      amount: (a, b) => b.outstanding - a.outstanding,
      supplier: (a, b) => a.supplier_name.localeCompare(b.supplier_name),
    }
    return [...rows].sort(sorters[sortBy])
  }, [data, searchTerm, bucketFilter, sortBy])

  const suppliers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    return (data?.suppliers ?? []).filter((s) => !term || s.supplier_name.toLowerCase().includes(term))
  }, [data, searchTerm])

  // Payment schedule: group open PROs by when they fall due.
  const schedule = useMemo(() => {
    const groups = [
      { key: 'overdue', label: 'Overdue', items: [] as APDocument[] },
      { key: 'week', label: 'Due within 7 days', items: [] as APDocument[] },
      { key: 'month', label: 'Due in 8-30 days', items: [] as APDocument[] },
      { key: 'later', label: 'Due later', items: [] as APDocument[] },
    ]
    for (const d of data?.documents ?? []) {
      if (d.days_overdue > 0) groups[0].items.push(d)
      else if (d.days_until_due <= 7) groups[1].items.push(d)
      else if (d.days_until_due <= 30) groups[2].items.push(d)
      else groups[3].items.push(d)
    }
    return groups
  }, [data])

  const pageCount = Math.max(1, Math.ceil(documents.length / PAGE_SIZE))
  const pageRows = documents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const exportCsv = () => {
    if (!data) return
    if (activeTab === 'aging' || activeTab === 'suppliers') {
      downloadCsv(`payables-aging-${data.as_of}.csv`, [
        ['Supplier', ...data.buckets.map((b) => b.label), 'Total outstanding', 'Vouchers in progress'],
        ...suppliers.map((s) => [s.supplier_name, ...data.buckets.map((b) => s.buckets[b.key] ?? 0), s.outstanding, s.in_payment]),
      ])
    } else {
      downloadCsv(`payables-open-items-${data.as_of}.csv`, [
        ['PRO', 'Supplier', 'PRO date', 'Terms', 'Due date', 'Days overdue', 'Total', 'Paid', 'Outstanding'],
        ...documents.map((d) => [d.pro_number, d.supplier_name, d.date, d.payment_terms, d.due_date, d.days_overdue, d.total_amount, d.paid_amount, d.outstanding]),
      ])
    }
  }

  const tabs = [
    { id: 'items', label: 'Open PROs', icon: BarChart3 },
    { id: 'aging', label: 'Aging Report', icon: FileText },
    { id: 'suppliers', label: 'By Supplier', icon: Building },
    { id: 'schedule', label: 'Payment Schedule', icon: Calendar },
  ] as const

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center">
              <CreditCard className="h-6 w-6 mr-2 text-orange-600" />
              Accounts Payable
            </h1>
            <p className="text-muted-foreground">Unpaid balances on approved supplier orders (PROs)</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data || data.document_count === 0}>
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-24 text-gray-500">
            <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading payables...
          </div>
        ) : error ? (
          <Card>
            <CardContent className="p-6 flex items-center gap-3 text-red-700">
              <AlertTriangle className="h-5 w-5" />
              <span>{(error as any)?.message || 'Failed to load payables.'}</span>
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
                    <p className="text-sm text-muted-foreground flex items-center gap-1">Total Payables <StatHint /></p>
                    <p className="text-2xl font-bold text-orange-600"><StatValue value={data.total_outstanding} /></p>
                    <p className="text-xs text-muted-foreground mt-1">{data.document_count} PROs · {data.supplier_count} suppliers</p>
                  </div>
                  <CreditCard className="h-10 w-10 text-orange-600/60" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground flex items-center gap-1">Overdue <StatHint /></p>
                    <p className="text-2xl font-bold text-red-600"><StatValue value={data.overdue} /></p>
                    <p className="text-xs text-muted-foreground mt-1">
                      <StatValue value={data.in_payment} /> in vouchers awaiting payment
                    </p>
                  </div>
                  <AlertTriangle className="h-10 w-10 text-red-600/60" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Days Payable Outstanding</p>
                    <p className="text-2xl font-bold text-blue-600">
                      {data.dpo_days != null ? `${data.dpo_days.toFixed(0)} days` : '—'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      vs {formatCurrency(data.purchases_last_90_days)} ordered in last 90 days
                    </p>
                  </div>
                  <Clock className="h-10 w-10 text-blue-600/60" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground flex items-center gap-1">Paid This Month <StatHint /></p>
                    <p className="text-2xl font-bold text-green-600"><StatValue value={data.paid_this_month} /></p>
                    <p className="text-xs text-muted-foreground mt-1">PRO payments and paid vouchers</p>
                  </div>
                  <CheckCircle className="h-10 w-10 text-green-600/60" />
                </CardContent>
              </Card>
            </div>

            {/* Buckets */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {data.buckets.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => { setBucketFilter(bucketFilter === b.key ? 'all' : b.key); setActiveTab('items'); setPage(1) }}
                  className={`p-4 rounded-lg border text-left transition-shadow hover:shadow ${AP_BUCKET_STYLES[b.key] || ''} ${bucketFilter === b.key ? 'ring-2 ring-offset-1 ring-orange-400' : ''}`}
                >
                  <div className="text-xs font-medium flex items-center gap-1">{b.label} <StatHint /></div>
                  <div className="text-lg font-bold"><StatValue value={b.amount} /></div>
                  <div className="text-xs opacity-80">{b.count} PRO{b.count === 1 ? '' : 's'}</div>
                </button>
              ))}
            </div>

            <div className="flex items-start gap-2 text-xs text-gray-500">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Due date = PRO approval date plus the days in its payment terms (e.g. &quot;30 days net&quot;); terms without a
                number are treated as due on the PRO date. Outstanding = PRO total less amounts paid. Figures as of {formatDate(data.as_of)}.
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
                  placeholder="Search supplier or PRO..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-orange-500"
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1) }}
                />
              </div>
            </div>

            {data.document_count === 0 ? (
              <Card>
                <CardContent className="py-16 text-center text-gray-500">
                  <CheckCircle className="h-10 w-10 mx-auto mb-3 text-green-500" />
                  No unpaid supplier orders.
                </CardContent>
              </Card>
            ) : activeTab === 'items' ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <span>Open PROs</span>
                    <div className="flex gap-2">
                      <select
                        className="px-3 py-2 border border-gray-300 rounded-md text-sm"
                        value={bucketFilter}
                        onChange={(e) => { setBucketFilter(e.target.value); setPage(1) }}
                      >
                        <option value="all">All</option>
                        {data.buckets.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                      </select>
                      <select
                        className="px-3 py-2 border border-gray-300 rounded-md text-sm"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      >
                        <option value="due">Due date</option>
                        <option value="amount">Largest first</option>
                        <option value="supplier">Supplier A-Z</option>
                      </select>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {documents.length === 0 ? (
                    <p className="py-10 text-center text-gray-500">No PROs match your filters.</p>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b text-left text-gray-600">
                              <th className="py-3 px-3">PRO</th>
                              <th className="py-3 px-3">Supplier</th>
                              <th className="py-3 px-3">Status</th>
                              <th className="py-3 px-3">Due</th>
                              <th className="py-3 px-3">Bucket</th>
                              <th className="py-3 px-3 text-right">Total</th>
                              <th className="py-3 px-3 text-right">Paid</th>
                              <th className="py-3 px-3 text-right">Outstanding</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pageRows.map((d) => (
                              <tr key={d.id} className="border-b hover:bg-gray-50">
                                <td className="py-3 px-3">
                                  <Link href={`/orders/pro/${d.id}`} className="font-medium text-blue-600 hover:underline">{d.pro_number}</Link>
                                  {d.title && <div className="text-xs text-gray-500 truncate max-w-[200px]">{d.title}</div>}
                                </td>
                                <td className="py-3 px-3">{d.supplier_name}</td>
                                <td className="py-3 px-3 whitespace-nowrap">{STATUS_LABEL[d.status] || d.status}</td>
                                <td className="py-3 px-3 whitespace-nowrap">
                                  {formatDate(d.due_date)}
                                  <div className={`text-xs ${d.days_overdue > 0 ? 'text-red-600' : 'text-gray-500'}`}>
                                    {d.days_overdue > 0 ? `${d.days_overdue}d overdue` : `in ${d.days_until_due}d`} · {d.payment_terms}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <span className={`px-2 py-1 text-xs font-medium rounded-full border whitespace-nowrap ${BUCKET_BADGE[d.bucket] || ''}`}>
                                    {bucketLabels[d.bucket] || d.bucket}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right">{formatCurrency(d.total_amount)}</td>
                                <td className="py-3 px-3 text-right">{formatCurrency(d.paid_amount)}</td>
                                <td className="py-3 px-3 text-right font-semibold">
                                  {formatCurrency(d.outstanding)}
                                  {d.in_payment > 0 && <div className="text-xs font-normal text-blue-600">{formatCurrency(d.in_payment)} in voucher</div>}
                                </td>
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
                <CardHeader><CardTitle>Payables Aging by Supplier</CardTitle></CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-3 px-3 font-semibold">Supplier</th>
                          <th className="text-right py-3 px-3 font-semibold">PROs</th>
                          {data.buckets.map((b) => (
                            <th key={b.key} className="text-right py-3 px-3 font-semibold whitespace-nowrap">{b.label}</th>
                          ))}
                          <th className="text-right py-3 px-3 font-semibold bg-gray-50">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {suppliers.map((s) => (
                          <tr key={s.supplier_name} className="border-b hover:bg-gray-50">
                            <td className="py-3 px-3 font-medium">{s.supplier_name}</td>
                            <td className="py-3 px-3 text-right text-gray-600">{s.document_count}</td>
                            {data.buckets.map((b) => (
                              <td key={b.key} className="py-3 px-3 text-right">
                                {s.buckets[b.key] ? formatCurrency(s.buckets[b.key]) : '-'}
                              </td>
                            ))}
                            <td className="py-3 px-3 text-right font-bold bg-gray-50">{formatCurrency(s.outstanding)}</td>
                          </tr>
                        ))}
                        <tr className="bg-orange-50 font-bold">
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
            ) : activeTab === 'suppliers' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {suppliers.length === 0 && (
                  <p className="col-span-full py-10 text-center text-gray-500">No suppliers match your search.</p>
                )}
                {suppliers.map((s) => {
                  const overdue = s.outstanding - (s.buckets.current || 0)
                  return (
                    <Card key={s.supplier_name} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-3 gap-2">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-gray-900 truncate">{s.supplier_name}</h3>
                            <p className="text-xs text-muted-foreground">
                              {s.document_count} open PRO{s.document_count === 1 ? '' : 's'}
                              {s.contact_person ? ` · ${s.contact_person}` : ''}
                            </p>
                          </div>
                          <Building className="h-5 w-5 text-gray-400 shrink-0" />
                        </div>
                        <div className="space-y-1.5 text-sm">
                          <div className="flex justify-between"><span className="text-gray-600">Outstanding</span><span className="font-bold">{formatCurrency(s.outstanding)}</span></div>
                          {overdue > 0 && (
                            <div className="flex justify-between"><span className="text-red-600">Overdue</span><span className="font-semibold text-red-600">{formatCurrency(overdue)}</span></div>
                          )}
                          {s.in_payment > 0 && (
                            <div className="flex justify-between"><span className="text-blue-600">In vouchers</span><span className="text-blue-600">{formatCurrency(s.in_payment)}</span></div>
                          )}
                          <div className="flex justify-between"><span className="text-gray-600">Next due</span><span>{s.next_due_date ? formatDate(s.next_due_date) : '-'}</span></div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                          {s.supplier_id && (
                            <Link href={`/suppliers/${s.supplier_id}`} className="flex-1">
                              <Button variant="outline" size="sm" className="w-full">Supplier</Button>
                            </Link>
                          )}
                          {s.phone && <a href={`tel:${s.phone}`}><Button variant="outline" size="sm"><Phone className="h-4 w-4" /></Button></a>}
                          {s.email && <a href={`mailto:${s.email}`}><Button variant="outline" size="sm"><Mail className="h-4 w-4" /></Button></a>}
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-4">
                  {schedule.map((group) => (
                    <Card key={group.key}>
                      <CardHeader>
                        <CardTitle className="flex items-center justify-between text-base">
                          <span>{group.label}</span>
                          <span className="text-sm font-semibold">
                            {formatCurrency(group.items.reduce((sum, d) => sum + d.outstanding, 0))}
                          </span>
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {group.items.length === 0 ? (
                          <p className="text-sm text-gray-500">Nothing in this window.</p>
                        ) : (
                          <ul className="divide-y divide-gray-100">
                            {group.items.map((d) => (
                              <li key={d.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                                <span className="min-w-0">
                                  <Link href={`/orders/pro/${d.id}`} className="font-medium text-blue-600 hover:underline">{d.pro_number}</Link>
                                  <span className="block text-xs text-gray-500 truncate">{d.supplier_name} · due {formatDate(d.due_date)}</span>
                                </span>
                                <span className="font-semibold shrink-0">{formatCurrency(d.outstanding)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
                <Card>
                  <CardHeader><CardTitle className="text-base">Recent Supplier Payments</CardTitle></CardHeader>
                  <CardContent>
                    {data.recent_payments.length === 0 ? (
                      <p className="text-sm text-gray-500">No supplier payments recorded yet.</p>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {data.recent_payments.map((p) => (
                          <li key={p.id} className="py-2 text-sm">
                            <div className="flex justify-between gap-2">
                              <span className="font-medium truncate">{p.supplier_name || '-'}</span>
                              <span className="font-semibold shrink-0">{formatCurrency(p.amount)}</span>
                            </div>
                            <div className="text-xs text-gray-500">
                              {p.payment_number}{p.pro_number ? ` · ${p.pro_number}` : ''} · {p.payment_date ? formatDate(p.payment_date) : '-'} · {p.status}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </>
        ) : null}
      </div>
    </AppLayout>
  )
}
