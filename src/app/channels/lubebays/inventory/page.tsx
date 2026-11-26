'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Droplets, Eye, Loader2, Package, Search, Warehouse, X, XCircle } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent } from '@/components/ui/Card'
import { Pagination } from '@/components/ui/Pagination'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDateTime, formatNumber } from '@/lib/utils'

/** One WarehouseInventory row, as /warehouse-inventory/ and /lubebays/{id}/inventory/ return it. */
interface StockRow {
  id: number
  warehouse: number | null
  warehouse_name?: string | null
  warehouse_code?: string | null
  product: number | null
  product_name?: string | null
  product_code?: string | null
  product_category?: string | null
  product_brand?: string | null
  product_unit_of_measure?: string | null
  product_retail_selling_price?: string | number | null
  quantity_on_hand: string | number
  quantity_reserved: string | number
  quantity_available: string | number
  average_cost: string | number
  minimum_level?: string | number | null
  reorder_point?: string | number | null
  bin_location?: string | null
  zone?: string | null
  last_received?: string | null
  last_issued?: string | null
  last_counted?: string | null
  updated_at?: string | null
}

interface BayStock {
  warehouse: { id: number; name: string; code: string } | null
  warehouse_linked: boolean
  inventory: StockRow[]
}

type StockStatus = 'in-stock' | 'low-stock' | 'out-of-stock'

const PAGE_SIZE = 20

const num = (value: unknown) => Number(value) || 0

function stockStatus(row: StockRow): StockStatus {
  const available = num(row.quantity_available ?? row.quantity_on_hand)
  if (available <= 0) return 'out-of-stock'
  const threshold = row.minimum_level ?? row.reorder_point
  if (threshold !== null && threshold !== undefined && available <= num(threshold)) return 'low-stock'
  return 'in-stock'
}

const STATUS_BADGE: Record<StockStatus, { label: string; className: string }> = {
  'in-stock': { label: 'In Stock', className: 'bg-green-100 text-green-800' },
  'low-stock': { label: 'Low Stock', className: 'bg-yellow-100 text-yellow-800' },
  'out-of-stock': { label: 'Out of Stock', className: 'bg-red-100 text-red-800' },
}

export default function LubebayInventoryPage() {
  const [bayFilter, setBayFilter] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | StockStatus>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [selected, setSelected] = useState<StockRow | null>(null)

  const { data: baysData } = useQuery({
    queryKey: ['lubebays', 'inventory-filter'],
    queryFn: () => apiClient.get('/lubebays/', { size: 200, ordering: 'name' }),
  })
  const bays: any[] = baysData?.results ?? []

  // All bays: every 'lubebay' warehouse's stock in one call. One bay: that bay's own store,
  // which the backend resolves even when the bay record was never linked to its warehouse.
  const {
    data: stockData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['lubebay-inventory', bayFilter],
    queryFn: async (): Promise<BayStock> => {
      if (bayFilter === 'all') {
        const res = await apiClient.get('/warehouse-inventory/', {
          warehouse__warehouse_type: 'lubebay',
          size: 2000,
        })
        return { warehouse: null, warehouse_linked: true, inventory: res?.results ?? [] }
      }
      return apiClient.get(`/lubebays/${bayFilter}/inventory/`)
    },
  })

  const rows: StockRow[] = stockData?.inventory ?? []
  const singleBay = bayFilter !== 'all'
  const selectedBay = bays.find((b) => String(b.id) === bayFilter)

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    return rows.filter((row) => {
      if (statusFilter !== 'all' && stockStatus(row) !== statusFilter) return false
      if (!term) return true
      return [row.product_name, row.product_code, row.product_category, row.product_brand, row.warehouse_name]
        .some((v) => (v || '').toLowerCase().includes(term))
    })
  }, [rows, searchTerm, statusFilter])

  const totals = useMemo(() => {
    let value = 0
    let low = 0
    let out = 0
    for (const row of rows) {
      value += num(row.quantity_on_hand) * num(row.average_cost)
      const status = stockStatus(row)
      if (status === 'low-stock') low += 1
      if (status === 'out-of-stock') out += 1
    }
    return { products: rows.length, value, low, out }
  }, [rows])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const page = Math.min(currentPage, totalPages)
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v)
    setCurrentPage(1)
  }

  const cards = [
    { label: 'Stock Lines', value: formatNumber(totals.products), icon: Droplets, color: 'text-blue-600' },
    { label: 'Stock Value (at cost)', value: <StatValue value={totals.value} />, hint: true, icon: Package, color: 'text-green-600' },
    { label: 'Low Stock', value: formatNumber(totals.low), icon: AlertTriangle, color: 'text-yellow-600' },
    { label: 'Out of Stock', value: formatNumber(totals.out), icon: XCircle, color: 'text-red-600' },
  ]

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Lubebay Store Inventory</h1>
            <p className="text-gray-600">
              Stock held in the lube bay stores. Stock comes in through stock transfers and goes out with bay sales.
            </p>
          </div>
          <Link
            href="/inventory/transfers"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Warehouse className="h-4 w-4" />
            Stock Transfers
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((card) => {
            const Icon = card.icon
            return (
              <Card key={card.label}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-sm text-gray-600 flex items-center gap-1">
                      {card.label}
                      {card.hint && <StatHint />}
                    </p>
                    <p className="text-2xl font-bold text-gray-900 truncate">{card.value}</p>
                  </div>
                  <Icon className={`h-8 w-8 flex-shrink-0 ${card.color}`} />
                </CardContent>
              </Card>
            )
          })}
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search product, code, category or store..."
                  value={searchTerm}
                  onChange={(e) => resetPage(setSearchTerm)(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <select
                value={bayFilter}
                onChange={(e) => resetPage(setBayFilter)(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="all">All lube bays</option>
                {bays.map((bay) => (
                  <option key={bay.id} value={bay.id}>
                    {bay.name}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => resetPage(setStatusFilter)(e.target.value as 'all' | StockStatus)}
                className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="all">All stock levels</option>
                <option value="in-stock">In stock</option>
                <option value="low-stock">Low stock</option>
                <option value="out-of-stock">Out of stock</option>
              </select>
            </div>
            {singleBay && stockData && (
              <p className="mt-3 text-sm text-gray-500">
                {stockData.warehouse
                  ? `Store: ${stockData.warehouse.name} (${stockData.warehouse.code})${
                      stockData.warehouse_linked ? '' : ' - matched by bay code; the bay record has no warehouse linked'
                    }`
                  : `${selectedBay?.name ?? 'This bay'} has no stock warehouse linked.`}
              </p>
            )}
          </CardContent>
        </Card>

        <div className="bg-white rounded-lg shadow overflow-hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-gray-500">
              <Loader2 className="h-6 w-6 animate-spin mr-2" />
              Loading stock...
            </div>
          ) : error ? (
            <div className="py-16 text-center">
              <AlertTriangle className="h-10 w-10 text-red-500 mx-auto mb-3" />
              <p className="font-medium text-gray-900">Could not load lube bay stock</p>
              <p className="text-sm text-gray-500">{(error as any)?.message || 'Please try again.'}</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <Package className="h-10 w-10 text-gray-300 mx-auto mb-3" />
              <p className="font-medium text-gray-900">No stock found</p>
              <p className="text-sm text-gray-500">
                {rows.length === 0
                  ? 'No products are held in the selected lube bay store(s) yet.'
                  : 'No products match your filters.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px]">
                <thead>
                  <tr className="bg-gradient-to-r from-orange-500 to-amber-500">
                    <th className="px-4 py-3 text-left text-sm font-semibold text-white">Code</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-white">Product</th>
                    {!singleBay && <th className="px-4 py-3 text-left text-sm font-semibold text-white">Store</th>}
                    <th className="px-4 py-3 text-left text-sm font-semibold text-white">Category</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-white">On Hand</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-white">Avg Cost</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-white">Value</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-white">Status</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-white">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {pageRows.map((row, index) => {
                    const badge = STATUS_BADGE[stockStatus(row)]
                    return (
                      <tr key={row.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="px-4 py-3 text-sm text-gray-900 font-medium">{row.product_code || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-900">{row.product_name || 'Unnamed product'}</td>
                        {!singleBay && (
                          <td className="px-4 py-3 text-sm text-gray-700">
                            {row.warehouse_name || '-'}
                            {row.warehouse_code ? <span className="text-gray-400"> ({row.warehouse_code})</span> : null}
                          </td>
                        )}
                        <td className="px-4 py-3 text-sm text-gray-700 capitalize">{row.product_category || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-900 text-right">
                          {formatNumber(num(row.quantity_on_hand))}
                          {row.product_unit_of_measure ? (
                            <span className="text-gray-400 text-xs ml-1">{row.product_unit_of_measure}</span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900 text-right">{formatCurrency(num(row.average_cost))}</td>
                        <td className="px-4 py-3 text-sm text-gray-900 text-right font-medium">
                          {formatCurrency(num(row.quantity_on_hand) * num(row.average_cost))}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`px-2 py-1 text-xs rounded-full ${badge.className}`}>{badge.label}</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => setSelected(row)}
                            className="text-blue-600 hover:text-blue-800 p-1"
                            aria-label="View details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {filtered.length > PAGE_SIZE && (
            <div className="border-t p-4">
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                totalCount={filtered.length}
                pageSize={PAGE_SIZE}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>

        {selected && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white p-6 rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-semibold text-gray-900">{selected.product_name || 'Product'}</h3>
                <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600" aria-label="Close">
                  <X className="h-6 w-6" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                <div className="space-y-2">
                  <h4 className="font-semibold text-gray-900 mb-2">Product</h4>
                  <p><span className="font-medium">Code:</span> {selected.product_code || '-'}</p>
                  <p><span className="font-medium">Category:</span> {selected.product_category || '-'}</p>
                  <p><span className="font-medium">Brand:</span> {selected.product_brand || '-'}</p>
                  <p><span className="font-medium">Unit:</span> {selected.product_unit_of_measure || '-'}</p>
                  <p>
                    <span className="font-medium">Retail price:</span>{' '}
                    {selected.product_retail_selling_price ? formatCurrency(num(selected.product_retail_selling_price)) : '-'}
                  </p>
                </div>
                <div className="space-y-2">
                  <h4 className="font-semibold text-gray-900 mb-2">Stock</h4>
                  <p>
                    <span className="font-medium">Store:</span> {selected.warehouse_name || stockData?.warehouse?.name || '-'}
                  </p>
                  <p><span className="font-medium">On hand:</span> {formatNumber(num(selected.quantity_on_hand))}</p>
                  <p><span className="font-medium">Reserved:</span> {formatNumber(num(selected.quantity_reserved))}</p>
                  <p><span className="font-medium">Available:</span> {formatNumber(num(selected.quantity_available))}</p>
                  <p>
                    <span className="font-medium">Minimum level:</span>{' '}
                    {selected.minimum_level != null ? formatNumber(num(selected.minimum_level)) : 'Not set'}
                  </p>
                  <p><span className="font-medium">Average cost:</span> {formatCurrency(num(selected.average_cost))}</p>
                  <p>
                    <span className="font-medium">Location:</span>{' '}
                    {[selected.zone, selected.bin_location].filter(Boolean).join(' / ') || '-'}
                  </p>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <h4 className="font-semibold text-gray-900 mb-2">Activity</h4>
                  <p><span className="font-medium">Last received:</span> {selected.last_received ? formatDateTime(selected.last_received) : '-'}</p>
                  <p><span className="font-medium">Last issued:</span> {selected.last_issued ? formatDateTime(selected.last_issued) : '-'}</p>
                  <p><span className="font-medium">Last counted:</span> {selected.last_counted ? formatDateTime(selected.last_counted) : '-'}</p>
                </div>
              </div>
              <div className="flex justify-end mt-6">
                <button
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-lg hover:from-orange-600 hover:to-amber-600"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
