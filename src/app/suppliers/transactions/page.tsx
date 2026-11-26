'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Search, Eye, Building, DollarSign, TrendingUp, AlertTriangle, RefreshCw, Clock } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { formatCurrency, formatDate } from '@/lib/utils'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { getSupplierLedgerSummary } from '@/lib/api/suppliers'

const getStatusBadge = (status: string) => {
  const colors: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    inactive: 'bg-gray-100 text-gray-800',
    suspended: 'bg-yellow-100 text-yellow-800',
    blacklisted: 'bg-red-100 text-red-800'
  }

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-800'}`}>
      {status ? status.charAt(0).toUpperCase() + status.slice(1) : '-'}
    </span>
  )
}

const getSupplierTypeBadge = (type: string) => {
  const colors: Record<string, string> = {
    Primary: 'bg-blue-100 text-blue-800',
    Premium: 'bg-purple-100 text-purple-800',
    Standard: 'bg-green-100 text-green-800',
    Specialized: 'bg-orange-100 text-orange-800'
  }

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-medium ${colors[type] || 'bg-gray-100 text-gray-800'}`}>
      {type}
    </span>
  )
}

const SORT_OPTIONS = [
  { value: 'name', label: 'Name (A-Z)' },
  { value: '-outstanding', label: 'Highest outstanding' },
  { value: '-total_ordered', label: 'Highest purchases' },
  { value: '-ytd_ordered', label: 'Highest YTD purchases' },
  { value: '-last_transaction_date', label: 'Most recent activity' },
]

export default function SuppliersTransactionsPage() {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [ordering, setOrdering] = useState('name')
  const [activeOnly, setActiveOnly] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 20

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchTerm])

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch, statusFilter, ordering, activeOnly])

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['supplier-ledger-summary', debouncedSearch, statusFilter, ordering, activeOnly, currentPage],
    queryFn: () => getSupplierLedgerSummary({
      search: debouncedSearch,
      status: statusFilter,
      ordering,
      has_activity: activeOnly,
      page: currentPage,
      size: pageSize,
    }),
  })

  const suppliers = data?.results || []
  const totals = data?.totals
  const unmatched = data?.unmatched || []
  const totalCount = data?.paginator?.count || 0
  const totalPages = data?.paginator?.total_pages || 1

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Supplier Transactions</h1>
            <p className="text-muted-foreground">Purchases (approved PROs) and payments per supplier</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`w-4 h-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                  <Building className="h-6 w-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 flex items-center gap-1">Suppliers <StatHint /></p>
                  <p className="text-2xl font-bold text-blue-600">
                    <StatValue value={totals?.supplier_count || 0} format="number" />
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                  <DollarSign className="h-6 w-6 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 flex items-center gap-1">YTD Purchases <StatHint /></p>
                  <p className="text-2xl font-bold text-green-600">
                    <StatValue value={totals?.ytd_ordered || 0} />
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
                  <TrendingUp className="h-6 w-6 text-orange-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 flex items-center gap-1">Transactions <StatHint /></p>
                  <p className="text-2xl font-bold text-orange-600">
                    <StatValue value={totals?.transaction_count || 0} format="number" />
                  </p>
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
                  <p className="text-sm text-gray-600 flex items-center gap-1">Outstanding <StatHint /></p>
                  <p className="text-2xl font-bold text-red-600">
                    <StatValue value={totals?.outstanding || 0} />
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search suppliers..."
                className="w-full pl-10 pr-4 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <select
            className="px-3 py-2 border border-border rounded-md"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
            <option value="blacklisted">Blacklisted</option>
          </select>
          <select
            className="px-3 py-2 border border-border rounded-md"
            value={ordering}
            onChange={(e) => setOrdering(e.target.value)}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />
            With activity only
          </label>
        </div>

        {/* Suppliers Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6">
                <div className="animate-pulse space-y-3">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="flex items-center space-x-4 py-3">
                      <div className="w-8 h-8 bg-gray-200 rounded-full"></div>
                      <div className="flex-1">
                        <div className="h-4 bg-gray-200 rounded w-1/3"></div>
                        <div className="h-3 bg-gray-200 rounded w-1/4 mt-2"></div>
                      </div>
                      <div className="w-20 h-4 bg-gray-200 rounded"></div>
                      <div className="w-24 h-4 bg-gray-200 rounded"></div>
                    </div>
                  ))}
                </div>
              </div>
            ) : error ? (
              <div className="p-12 text-center">
                <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Could not load supplier transactions</h3>
                <p className="text-gray-500 mb-4">{(error as any)?.message || 'Please try again.'}</p>
                <Button variant="outline" onClick={() => refetch()}>Retry</Button>
              </div>
            ) : suppliers.length === 0 ? (
              <div className="p-12 text-center">
                <Building className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No suppliers found</h3>
                <p className="text-gray-500">
                  {debouncedSearch || statusFilter !== 'all' || activeOnly
                    ? 'Try adjusting your filters'
                    : 'No suppliers have been added yet'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Supplier</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Type</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Transactions</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">YTD Purchases</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Total Paid</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Outstanding</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Last Transaction</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Status</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {suppliers.map((supplier) => (
                      <tr key={supplier.id} className="hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                              <Building className="w-4 h-4 text-primary" />
                            </div>
                            <div>
                              <div className="font-medium text-gray-900">{supplier.name}</div>
                              <div className="text-sm text-gray-500">{supplier.contact_person}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {getSupplierTypeBadge(supplier.supplier_type)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="font-semibold text-gray-900">{supplier.transaction_count}</div>
                          {supplier.pending_order_count > 0 && (
                            <div className="text-xs text-yellow-700 flex items-center justify-end gap-1">
                              <Clock className="w-3 h-3" />
                              {supplier.pending_order_count} pending PRO{supplier.pending_order_count === 1 ? '' : 's'}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="font-semibold text-gray-900">{formatCurrency(supplier.ytd_ordered)}</div>
                          <div className="text-xs text-gray-500">this year</div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="font-semibold text-gray-900">{formatCurrency(supplier.total_paid)}</div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className={`font-semibold ${supplier.outstanding > 0 ? 'text-red-600' : 'text-green-600'}`}>
                            {formatCurrency(Math.abs(supplier.outstanding))}
                          </div>
                          <div className="text-xs text-gray-500">
                            {supplier.outstanding > 0 ? 'owed' : supplier.outstanding < 0 ? 'in credit' : 'settled'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-gray-900">
                            {supplier.last_transaction_date ? formatDate(supplier.last_transaction_date) : 'No transactions'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {getStatusBadge(supplier.status)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-3"
                            title="View Transactions"
                            onClick={() => router.push(`/suppliers/transactions/${supplier.id}`)}
                          >
                            <Eye className="w-4 h-4 mr-1" />
                            View Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pagination */}
        {!isLoading && !error && totalCount > 0 && (
          <Card>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />
          </Card>
        )}

        {/* Names on PROs / payments that match no supplier record */}
        {unmatched.length > 0 && (
          <Card className="border-yellow-200">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-gray-900">Unmatched supplier names</h3>
                  <p className="text-sm text-gray-600 mb-3">
                    These names appear on PROs, payments or vouchers but match no supplier record (names are compared
                    ignoring case, spaces and punctuation). Add the supplier or correct the name to include them above.
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-600">
                          <th className="py-1 pr-4 font-medium">Name(s) as recorded</th>
                          <th className="py-1 pr-4 font-medium text-right">Purchases</th>
                          <th className="py-1 pr-4 font-medium text-right">Paid</th>
                          <th className="py-1 font-medium text-right">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {unmatched.map((row, i) => (
                          <tr key={i} className="border-t">
                            <td className="py-1 pr-4">{row.names.join(' / ') || '-'}</td>
                            <td className="py-1 pr-4 text-right">{formatCurrency(row.total_ordered)}</td>
                            <td className="py-1 pr-4 text-right">{formatCurrency(row.total_paid)}</td>
                            <td className="py-1 text-right">{formatCurrency(row.outstanding)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  )
}
