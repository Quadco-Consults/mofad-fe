'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  Search,
  Building,
  DollarSign,
  CheckCircle,
  AlertTriangle,
  Clock,
  FileText,
  CreditCard,
  Receipt,
  Eye,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { formatCurrency, formatDate } from '@/lib/utils'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import {
  getSupplierLedger,
  LEDGER_ENTRY_LABELS,
  type SupplierLedgerEntry,
  type SupplierLedgerEntryType,
} from '@/lib/api/suppliers'

const entryIcon = (type: SupplierLedgerEntryType) => {
  switch (type) {
    case 'purchase':
      return <FileText className="w-4 h-4 text-blue-600" />
    case 'payment':
      return <CreditCard className="w-4 h-4 text-green-600" />
    case 'payment_voucher':
      return <Receipt className="w-4 h-4 text-green-600" />
    default:
      return <CheckCircle className="w-4 h-4 text-gray-500" />
  }
}

const statusLabel = (status: string | null) =>
  status ? status.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '-'

const entryLink = (entry: SupplierLedgerEntry): string | null => {
  if (entry.entry_type === 'payment_voucher' && entry.memo_id) return `/admin/memo/${entry.memo_id}`
  if (entry.pro_id) return `/orders/pro/${entry.pro_id}`
  return null
}

export default function SupplierTransactionsDetailPage() {
  const params = useParams()
  const router = useRouter()
  const supplierId = params?.id as string

  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [entryType, setEntryType] = useState<SupplierLedgerEntryType | ''>('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 25

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchTerm])

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch, entryType, startDate, endDate])

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['supplier-ledger', supplierId, debouncedSearch, entryType, startDate, endDate, currentPage],
    queryFn: () => getSupplierLedger(supplierId, {
      search: debouncedSearch,
      entry_type: entryType,
      start_date: startDate,
      end_date: endDate,
      page: currentPage,
      size: pageSize,
    }),
    enabled: !!supplierId,
  })

  if (isLoading) {
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            <p className="mt-2 text-gray-500">Loading supplier transactions...</p>
          </div>
        </div>
      </AppLayout>
    )
  }

  if (error || !data) {
    const notFound = (error as any)?.status === 404
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            {notFound ? (
              <Building className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            ) : (
              <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
            )}
            <p className={notFound ? 'text-gray-500' : 'text-red-500'}>
              {notFound ? 'Supplier not found.' : (error as any)?.message || 'Error loading supplier transactions.'}
            </p>
            <div className="mt-4 flex gap-2 justify-center">
              {!notFound && <Button onClick={() => refetch()}>Retry</Button>}
              <Button variant="outline" onClick={() => router.push('/suppliers/transactions')}>
                Back to Suppliers
              </Button>
            </div>
          </div>
        </div>
      </AppLayout>
    )
  }

  const { supplier, summary, results: entries, paginator } = data
  const hasFilters = !!(debouncedSearch || entryType || startDate || endDate)

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              onClick={() => router.push('/suppliers/transactions')}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Transactions with {supplier.name}</h1>
              <p className="text-gray-600">Purchases (approved PROs) and payments, with running balance</p>
            </div>
          </div>
        </div>

        {/* Supplier Info Card */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                <Building className="w-6 h-6 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">{supplier.name}</h3>
                <p className="text-sm text-gray-600">{supplier.contact_person}</p>
                <p className="text-sm text-gray-500">
                  {[supplier.email, supplier.phone].filter(Boolean).join(' • ')}
                </p>
              </div>
              <div className="sm:text-right">
                <div className="text-sm text-gray-500">Payment terms</div>
                <div className="font-medium text-gray-900">{supplier.payment_terms}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary Cards (whole ledger, not just the filtered rows) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                  <DollarSign className="h-6 w-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 flex items-center gap-1">Total Purchases <StatHint /></p>
                  <p className="text-xl font-bold text-blue-600"><StatValue value={summary.total_ordered} /></p>
                  <p className="text-xs text-gray-500">{summary.purchase_count} approved PRO{summary.purchase_count === 1 ? '' : 's'}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                  <CheckCircle className="h-6 w-6 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 flex items-center gap-1">Total Paid <StatHint /></p>
                  <p className="text-xl font-bold text-green-600"><StatValue value={summary.total_paid} /></p>
                  <p className="text-xs text-gray-500">{summary.payment_count} payment{summary.payment_count === 1 ? '' : 's'}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center">
                  <Clock className="h-6 w-6 text-yellow-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 flex items-center gap-1">Pending PROs <StatHint /></p>
                  <p className="text-xl font-bold text-yellow-600"><StatValue value={summary.pending_order_value} /></p>
                  <p className="text-xs text-gray-500">{summary.pending_order_count} awaiting approval</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
                  <AlertTriangle className="h-6 w-6 text-red-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 flex items-center gap-1">
                    {summary.outstanding < 0 ? 'Supplier Credit' : 'Outstanding'} <StatHint />
                  </p>
                  <p className={`text-xl font-bold ${summary.outstanding > 0 ? 'text-red-600' : 'text-green-600'}`}>
                    <StatValue value={Math.abs(summary.outstanding)} />
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <div className="flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search reference, PRO or description..."
                className="w-full pl-10 pr-4 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <select
            className="px-3 py-2 border border-border rounded-md"
            value={entryType}
            onChange={(e) => setEntryType(e.target.value as SupplierLedgerEntryType | '')}
          >
            <option value="">All entries</option>
            {(Object.keys(LEDGER_ENTRY_LABELS) as SupplierLedgerEntryType[]).map((t) => (
              <option key={t} value={t}>{LEDGER_ENTRY_LABELS[t]}</option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">From</label>
            <input
              type="date"
              className="px-3 py-2 border border-border rounded-md"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <label className="text-sm text-gray-600">To</label>
            <input
              type="date"
              className="px-3 py-2 border border-border rounded-md"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          {hasFilters && (
            <Button
              variant="ghost"
              onClick={() => { setSearchTerm(''); setEntryType(''); setStartDate(''); setEndDate('') }}
            >
              Clear
            </Button>
          )}
        </div>

        {startDate && (
          <div className="text-sm text-gray-600">
            Opening balance on {formatDate(startDate)}: <strong>{formatCurrency(data.opening_balance)}</strong>
            {' '}• Closing balance: <strong>{formatCurrency(data.closing_balance)}</strong>
          </div>
        )}

        {/* Ledger Table */}
        <Card>
          <CardContent className="p-0">
            {entries.length === 0 ? (
              <div className="p-12 text-center">
                <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No transactions found</h3>
                <p className="text-gray-500">
                  {hasFilters ? 'Try adjusting your filters' : `No purchases or payments recorded for ${supplier.name} yet`}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Date</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Reference</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Type</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Description</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Purchase</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Payment</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Balance</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Status</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {entries.map((entry) => {
                      const link = entryLink(entry)
                      return (
                        <tr key={entry.id} className="hover:bg-gray-50">
                          <td className="py-3 px-4 text-sm text-gray-900 whitespace-nowrap">
                            {entry.date ? formatDate(entry.date) : '-'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              {entryIcon(entry.entry_type)}
                              <div>
                                <div className="font-medium text-gray-900">{entry.reference || '-'}</div>
                                {entry.entry_type !== 'purchase' && entry.pro_number && (
                                  <div className="text-xs text-gray-500">PRO {entry.pro_number}</div>
                                )}
                                {entry.memo_number && (
                                  <div className="text-xs text-gray-500">Memo {entry.memo_number}</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-700 whitespace-nowrap">
                            {LEDGER_ENTRY_LABELS[entry.entry_type] || entry.entry_type}
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-700">
                            <div>{entry.description}</div>
                            {entry.recorded_name && entry.recorded_name.trim() !== supplier.name && (
                              <div className="text-xs text-gray-400">Recorded as “{entry.recorded_name.trim()}”</div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-gray-900 whitespace-nowrap">
                            {entry.debit > 0 ? formatCurrency(entry.debit) : ''}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-green-700 whitespace-nowrap">
                            {entry.credit > 0 ? formatCurrency(entry.credit) : ''}
                          </td>
                          <td className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${entry.balance > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                            {formatCurrency(entry.balance)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                              {statusLabel(entry.status)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {link && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                title="Open source document"
                                onClick={() => router.push(link)}
                              >
                                <Eye className="w-4 h-4" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {paginator && paginator.count > 0 && (
          <Card>
            <Pagination
              currentPage={currentPage}
              totalPages={paginator.total_pages || 1}
              totalCount={paginator.count}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />
          </Card>
        )}
      </div>
    </AppLayout>
  )
}
