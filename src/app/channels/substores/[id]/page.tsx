'use client'

import { useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Building2,
  Calendar,
  DollarSign,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  ShoppingCart,
  Trash2,
  User,
  Wrench,
  X,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Pagination } from '@/components/ui/Pagination'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDateTime, formatNumber } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'

const TYPE_LABELS: Record<string, string> = {
  station: 'Fuel Station',
  distribution: 'Distribution Point',
  retail: 'Retail Outlet',
  wholesale: 'Wholesale Point',
}

const SST_STATUS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  awaiting_review: 'bg-blue-100 text-blue-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
}
const LST_STATUS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  awaiting_confirmation: 'bg-blue-100 text-blue-800',
  confirmed: 'bg-green-100 text-green-800',
  CONFIRMED: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
}
const StatusBadge = ({ status, palette }: { status: string; palette: Record<string, string> }) => (
  <span className={`px-2 py-1 rounded-full text-xs font-medium ${palette[status] ?? 'bg-gray-100 text-gray-800'}`}>
    {(status || 'unknown').toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}
  </span>
)

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'pos', label: 'POS' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
]

const PAGE_SIZE = 20
const num = (v: unknown) => Number(v) || 0
const asList = (data: any): any[] => data?.results ?? (Array.isArray(data) ? data : [])
const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

type Line = { item: string; quantity: string; unit_price: string }
const emptyLine: Line = { item: '', quantity: '1', unit_price: '' }

export default function SubstoreDashboard() {
  const params = useParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()
  const substoreId = params?.id as string

  const [activeTab, setActiveTab] = useState<'overview' | 'sales' | 'stock' | 'services'>('overview')
  const [salesPage, setSalesPage] = useState(1)
  const [showSaleModal, setShowSaleModal] = useState(false)
  const [showServiceModal, setShowServiceModal] = useState(false)

  const [saleForm, setSaleForm] = useState({
    date: localDate(),
    lines: [{ ...emptyLine }],
    payment_method: 'cash',
    bank_reference: '',
    comment: '',
  })
  const [serviceForm, setServiceForm] = useState({
    lubebay: '',
    lines: [{ ...emptyLine }],
    payment_method: 'cash',
    bank_reference: '',
    comment: '',
  })

  const now = new Date()
  const today = localDate(now)
  const monthLabel = now.toLocaleString('default', { month: 'long', year: 'numeric' })

  // ---- data -------------------------------------------------------------------------------------
  const { data: substore, isLoading: substoreLoading, error: substoreError } = useQuery({
    queryKey: ['substore-details', substoreId],
    queryFn: () => apiClient.get(`/substores/${substoreId}/`),
  })

  const { data: summary } = useQuery({
    queryKey: ['substore-summary', substoreId],
    queryFn: () => apiClient.get(`/substores/${substoreId}/summary/`),
  })

  const { data: recent, isLoading: recentLoading } = useQuery({
    queryKey: ['substore-recent', substoreId],
    queryFn: () => apiClient.get(`/substores/${substoreId}/transactions/`),
  })

  const { data: todayStats } = useQuery({
    queryKey: ['sst-stats', substoreId, 'day', today],
    queryFn: () => apiClient.get('/substore-transactions/stats/', { substore: substoreId, date_from: today, date_to: today }),
  })
  const { data: monthStats } = useQuery({
    queryKey: ['sst-stats', substoreId, 'month', now.getFullYear(), now.getMonth() + 1],
    queryFn: () =>
      apiClient.get('/substore-transactions/stats/', { substore: substoreId, year: now.getFullYear(), month: now.getMonth() + 1 }),
  })

  const { data: salesData, isLoading: salesLoading, error: salesError } = useQuery({
    queryKey: ['substore-sales', substoreId, salesPage],
    queryFn: () => apiClient.get('/substore-transactions/', { substore: substoreId, page: salesPage, size: PAGE_SIZE }),
    enabled: activeTab === 'sales',
  })

  const { data: inventory, isLoading: inventoryLoading, error: inventoryError } = useQuery({
    queryKey: ['substore-inventory', substoreId],
    queryFn: () => apiClient.get(`/substores/${substoreId}/inventory/`),
  })
  const stockRows: any[] = inventory?.inventory ?? []

  // Catalogue for the sale form: the substore's own stock, or all active products if it holds none yet
  const { data: productsData } = useQuery({
    queryKey: ['products', 'active-for-substore-sale'],
    queryFn: () => apiClient.get('/products/', { is_active: 'true', size: 500 }),
    enabled: showSaleModal && stockRows.length === 0,
  })
  const saleCatalogue = useMemo(() => {
    if (stockRows.length) {
      return stockRows
        .filter((r) => r.product_id)
        .map((r) => ({ id: Number(r.product_id), name: r.product_name, available: num(r.quantity_available), price: num(r.average_cost) }))
    }
    return asList(productsData).map((p: any) => ({
      id: p.id,
      name: p.name,
      available: null as number | null,
      price: num(p.retail_selling_price || p.bulk_selling_price),
    }))
  }, [stockRows, productsData])

  // Services are sold through the lube bays attached to this substore
  const { data: baysData } = useQuery({
    queryKey: ['substore-lubebays', substoreId],
    queryFn: () => apiClient.get('/lubebays/', { substore: substoreId, size: 50 }),
  })
  const bays: any[] = asList(baysData)
  const bayIds = bays.map((b) => b.id).join(',')

  const { data: serviceTxns, isLoading: serviceTxnsLoading } = useQuery({
    queryKey: ['substore-lubebay-services', substoreId, bayIds],
    queryFn: async () => {
      const pages = await Promise.all(
        bays.map((bay) =>
          apiClient.get('/lubebay-service-transactions/', { lubebay: bay.id, transaction_type: 'services', size: 20 }),
        ),
      )
      return pages
        .flatMap((p) => asList(p))
        .sort((a, b) => String(b.created_datetime).localeCompare(String(a.created_datetime)))
    },
    enabled: bays.length > 0,
  })

  const { data: servicesData } = useQuery({
    queryKey: ['services', 'active'],
    queryFn: () => apiClient.get('/services/', { is_active: 'true', size: 500 }),
    enabled: showServiceModal,
  })
  const services: any[] = asList(servicesData)

  // ---- mutations ---------------------------------------------------------------------------------
  const invalidateSales = () => {
    queryClient.invalidateQueries({ queryKey: ['substore-sales', substoreId] })
    queryClient.invalidateQueries({ queryKey: ['substore-recent', substoreId] })
    queryClient.invalidateQueries({ queryKey: ['substore-summary', substoreId] })
    queryClient.invalidateQueries({ queryKey: ['sst-stats'] })
  }

  const saleMutation = useMutation({
    mutationFn: (payload: any) => apiClient.createSst(payload),
    onSuccess: () => {
      invalidateSales()
      addToast({ type: 'success', title: 'Sale recorded', message: 'The sale was submitted for approval.' })
      setShowSaleModal(false)
      setSaleForm({ date: localDate(), lines: [{ ...emptyLine }], payment_method: 'cash', bank_reference: '', comment: '' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Error', message: err.message || 'Failed to record sale' }),
  })

  const serviceMutation = useMutation({
    mutationFn: (payload: any) => apiClient.post('/lubebay-service-transactions/', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['substore-lubebay-services', substoreId] })
      addToast({ type: 'success', title: 'Service recorded', message: 'The service sale was submitted for confirmation.' })
      setShowServiceModal(false)
      setServiceForm({ lubebay: '', lines: [{ ...emptyLine }], payment_method: 'cash', bank_reference: '', comment: '' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Error', message: err.message || 'Failed to record service' }),
  })

  const saleTotal = saleForm.lines.reduce((s, l) => s + num(l.quantity) * num(l.unit_price), 0)
  const serviceTotal = serviceForm.lines.reduce((s, l) => s + num(l.quantity) * num(l.unit_price), 0)

  const submitSale = (e: React.FormEvent) => {
    e.preventDefault()
    const lines = saleForm.lines.filter((l) => l.item && num(l.quantity) > 0)
    if (!lines.length) {
      addToast({ type: 'error', title: 'Missing items', message: 'Add at least one product with a quantity.' })
      return
    }
    if (saleTotal <= 0) {
      addToast({ type: 'error', title: 'Missing prices', message: 'Enter the unit prices - the sale total must be above zero.' })
      return
    }
    const items = lines.map((l) => {
      const product = saleCatalogue.find((p) => String(p.id) === l.item)
      return {
        product: Number(l.item),
        product_name: product?.name ?? '',
        quantity: num(l.quantity),
        unit_price: num(l.unit_price),
        total: num(l.quantity) * num(l.unit_price),
      }
    })
    saleMutation.mutate({
      substore: Number(substoreId),
      transaction_type: 'CREDIT',
      amount: Math.round(saleTotal * 100) / 100,
      comment: saleForm.comment || `Sales for ${saleForm.date}`,
      bank_reference: saleForm.bank_reference || undefined,
      sales_snapshot: { items, payment_method: saleForm.payment_method, sale_date: saleForm.date },
    })
  }

  const submitService = (e: React.FormEvent) => {
    e.preventDefault()
    const lubebay = serviceForm.lubebay || (bays.length === 1 ? String(bays[0].id) : '')
    if (!lubebay) {
      addToast({ type: 'error', title: 'Missing lube bay', message: 'Choose the lube bay that did the service.' })
      return
    }
    const lines = serviceForm.lines.filter((l) => l.item && num(l.quantity) > 0)
    if (!lines.length) {
      addToast({ type: 'error', title: 'Missing services', message: 'Add at least one service.' })
      return
    }
    serviceMutation.mutate({
      lubebay: Number(lubebay),
      transaction_type: 'services',
      payment_method: serviceForm.payment_method,
      bank_reference: serviceForm.bank_reference || undefined,
      comment: serviceForm.comment || undefined,
      items: lines.map((l) => ({ service: Number(l.item), quantity: Math.round(num(l.quantity)), unit_price: num(l.unit_price) })),
    })
  }

  // ---- render ------------------------------------------------------------------------------------
  if (substoreLoading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center py-24 text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin mr-2" />
          Loading substore details...
        </div>
      </AppLayout>
    )
  }

  if (substoreError || !substore) {
    return (
      <AppLayout>
        <div className="text-center py-16">
          <Building2 className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-700 font-medium">
            {(substoreError as any)?.status === 404 || !substoreError ? 'Substore not found.' : 'Could not load this substore.'}
          </p>
          {substoreError && <p className="text-sm text-gray-500">{(substoreError as any)?.message}</p>}
          <Button variant="outline" className="mt-4" onClick={() => router.push('/channels/substores')}>
            Back to Substores
          </Button>
        </div>
      </AppLayout>
    )
  }

  const sales: any[] = asList(salesData)
  const salesCount = salesData?.paginator?.count ?? 0
  const salesPages = salesData?.paginator?.total_pages ?? 1
  const recentRows: any[] = recent?.transactions ?? []

  const cards = [
    {
      label: "Today's Sales",
      value: <StatValue value={num(todayStats?.recorded_credit_total)} />,
      hint: true,
      sub: `${formatNumber(num(todayStats?.recorded_count))} transaction(s) recorded today`,
      icon: DollarSign,
      color: 'text-green-600',
    },
    {
      label: `Approved Sales (${monthLabel})`,
      value: <StatValue value={num(monthStats?.credit_total)} />,
      hint: true,
      sub: `${formatNumber(num(monthStats?.pending) + num(monthStats?.awaiting_review))} awaiting approval`,
      icon: BarChart3,
      color: 'text-blue-600',
    },
    {
      label: 'Current Balance',
      value: <StatValue value={num(substore.current_balance)} />,
      hint: true,
      sub: `Credit limit ${formatCurrency(num(substore.credit_limit))}`,
      icon: Activity,
      color: 'text-purple-600',
    },
    {
      label: 'Stock Value',
      value: <StatValue value={num(inventory?.total_value)} />,
      hint: true,
      sub: `${formatNumber(num(inventory?.total_products))} products, ${formatNumber(num(inventory?.low_stock_count))} low`,
      icon: Package,
      color: 'text-orange-600',
    },
  ]

  const tabs = [
    { id: 'overview' as const, label: 'Overview', icon: BarChart3 },
    { id: 'sales' as const, label: 'Sales', icon: ShoppingCart },
    { id: 'stock' as const, label: 'Stock', icon: Package },
    // Services are sold through a lube bay linked to the substore; a shop without one (Gudu) sells none.
    ...(bays.length > 0 ? [{ id: 'services' as const, label: 'Services', icon: Wrench }] : []),
  ]

  const lineEditor = (
    lines: Line[],
    setLines: (lines: Line[]) => void,
    options: { id: number | string; name: string; available?: number | null; price: number }[],
    placeholder: string,
  ) => (
    <div className="space-y-2">
      {lines.map((line, index) => (
        <div key={index} className="grid grid-cols-12 gap-2 items-end">
          <label className="col-span-12 sm:col-span-6">
            {index === 0 && <span className="block text-xs text-gray-500 mb-1">Item</span>}
            <select
              value={line.item}
              onChange={(e) => {
                const option = options.find((o) => String(o.id) === e.target.value)
                const next = [...lines]
                next[index] = { ...line, item: e.target.value, unit_price: line.unit_price || (option?.price ? String(option.price) : '') }
                setLines(next)
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="">{placeholder}</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.available !== null && o.available !== undefined ? ` (${formatNumber(o.available)} in stock)` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-4 sm:col-span-2">
            {index === 0 && <span className="block text-xs text-gray-500 mb-1">Qty</span>}
            <input
              type="number"
              min="1"
              step="1"
              value={line.quantity}
              onChange={(e) => {
                const next = [...lines]
                next[index] = { ...line, quantity: e.target.value }
                setLines(next)
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </label>
          <label className="col-span-6 sm:col-span-3">
            {index === 0 && <span className="block text-xs text-gray-500 mb-1">Unit price (₦)</span>}
            <input
              type="number"
              min="0"
              step="0.01"
              value={line.unit_price}
              onChange={(e) => {
                const next = [...lines]
                next[index] = { ...line, unit_price: e.target.value }
                setLines(next)
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </label>
          <div className="col-span-2 sm:col-span-1 flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={lines.length === 1}
              onClick={() => setLines(lines.filter((_, i) => i !== index))}
              aria-label="Remove line"
            >
              <Trash2 className="w-4 h-4 text-red-500" />
            </Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => setLines([...lines, { ...emptyLine }])}>
        <Plus className="w-4 h-4 mr-1" />
        Add line
      </Button>
    </div>
  )

  const paymentFields = (
    form: { payment_method: string; bank_reference: string; comment: string },
    update: (patch: Partial<{ payment_method: string; bank_reference: string; comment: string }>) => void,
  ) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label>
        <span className="block text-sm font-medium text-gray-700 mb-1">Payment method</span>
        <select
          value={form.payment_method}
          onChange={(e) => update({ payment_method: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-md"
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="block text-sm font-medium text-gray-700 mb-1">Bank reference</span>
        <input
          value={form.bank_reference}
          onChange={(e) => update({ bank_reference: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-md"
          placeholder="Optional"
        />
      </label>
      <label className="sm:col-span-2">
        <span className="block text-sm font-medium text-gray-700 mb-1">Note</span>
        <input
          value={form.comment}
          onChange={(e) => update({ comment: e.target.value })}
          maxLength={220}
          className="w-full px-3 py-2 border border-gray-300 rounded-md"
          placeholder="Optional"
        />
      </label>
    </div>
  )

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <Button variant="ghost" onClick={() => router.push('/channels/substores')} className="flex items-center gap-2">
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back</span>
            </Button>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-bold text-gray-900">{substore.name}</h1>
                <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                  {TYPE_LABELS[substore.substore_type] ?? substore.substore_type ?? 'Substore'}
                </span>
                <span
                  className={`px-2 py-1 rounded-full text-xs font-medium ${
                    substore.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {substore.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-gray-600">
                <span className="font-mono">{substore.code}</span>
                {(substore.location_name || substore.state_name) && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    {[substore.location_name, substore.state_name].filter(Boolean).join(', ')}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <User className="w-4 h-4 text-gray-400" />
                  Manager: {substore.manager_name || 'Not assigned'}
                </span>
                {substore.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="w-4 h-4 text-gray-400" />
                    {substore.phone}
                  </span>
                )}
                {substore.email && (
                  <span className="flex items-center gap-1">
                    <Mail className="w-4 h-4 text-gray-400" />
                    {substore.email}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            {can('substores.add_substoretransaction') && (
              <Button className="mofad-btn-primary" onClick={() => setShowSaleModal(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Record Sale
              </Button>
            )}
            {bays.length > 0 && can('lubebays.add_lubebayservicetransaction') && (
              <Button variant="outline" onClick={() => setShowServiceModal(true)}>
                <Wrench className="w-4 h-4 mr-2" />
                Record Service
              </Button>
            )}
          </div>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((card) => {
            const Icon = card.icon
            return (
              <Card key={card.label}>
                <CardContent className="p-4 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm text-gray-600 flex items-center gap-1">
                      {card.label}
                      {card.hint && <StatHint />}
                    </p>
                    <p className="text-2xl font-bold text-gray-900 truncate">{card.value}</p>
                    <p className="text-xs text-gray-500 mt-1">{card.sub}</p>
                  </div>
                  <Icon className={`h-8 w-8 flex-shrink-0 ${card.color}`} />
                </CardContent>
              </Card>
            )
          })}
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200 overflow-x-auto">
          <nav className="-mb-px flex gap-6">
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 py-3 px-1 border-b-2 text-sm font-medium whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-primary text-primary'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              )
            })}
          </nav>
        </div>

        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Summary (2026 on)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Approved sales</span>
                  <span className="font-medium">{formatCurrency(num(summary?.total_sales))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Approved transactions</span>
                  <span className="font-medium">{formatNumber(num(summary?.sales_count))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Stock received</span>
                  <span className="font-medium">{formatNumber(num(summary?.total_stock_in))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Stock issued</span>
                  <span className="font-medium">{formatNumber(num(summary?.total_stock_out))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Available credit</span>
                  <span className="font-medium">{formatCurrency(num(summary?.available_credit))}</span>
                </div>
                {substore.customer_name && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Customer account</span>
                    <span className="font-medium">{substore.customer_name}</span>
                  </div>
                )}
                {substore.address && <p className="text-gray-500 pt-2 border-t">{substore.address}</p>}
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Recent Transactions</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {recentLoading ? (
                  <div className="flex items-center justify-center py-10 text-gray-500">
                    <Loader2 className="h-5 w-5 animate-spin mr-2" />
                    Loading...
                  </div>
                ) : recentRows.length === 0 ? (
                  <div className="py-10 text-center text-gray-500">
                    <ShoppingCart className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                    No transactions recorded for this substore yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-sm">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          <th className="text-left py-2 px-4 font-medium text-gray-900">Number</th>
                          <th className="text-left py-2 px-4 font-medium text-gray-900">Type</th>
                          <th className="text-right py-2 px-4 font-medium text-gray-900">Amount</th>
                          <th className="text-center py-2 px-4 font-medium text-gray-900">Status</th>
                          <th className="text-left py-2 px-4 font-medium text-gray-900">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {recentRows.slice(0, 10).map((t) => (
                          <tr key={t.id}>
                            <td className="py-2 px-4 font-mono">{t.transaction_number}</td>
                            <td className="py-2 px-4">{t.type === 'DEBIT' ? 'Reversal' : 'Sale'}</td>
                            <td className="py-2 px-4 text-right font-medium">{formatCurrency(num(t.amount))}</td>
                            <td className="py-2 px-4 text-center">
                              <StatusBadge status={t.approval_status} palette={SST_STATUS} />
                            </td>
                            <td className="py-2 px-4 text-gray-500">{t.created_at ? formatDateTime(t.created_at) : '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {activeTab === 'sales' && (
          <Card>
            <CardContent className="p-0">
              {salesLoading ? (
                <div className="flex items-center justify-center py-16 text-gray-500">
                  <Loader2 className="h-6 w-6 animate-spin mr-2" />
                  Loading sales...
                </div>
              ) : salesError ? (
                <div className="py-16 text-center">
                  <AlertTriangle className="h-10 w-10 text-red-500 mx-auto mb-3" />
                  <p className="font-medium text-gray-900">Could not load sales</p>
                  <p className="text-sm text-gray-500">{(salesError as any)?.message}</p>
                </div>
              ) : sales.length === 0 ? (
                <div className="py-16 text-center text-gray-500">
                  <ShoppingCart className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="font-medium text-gray-900">No sales recorded yet</p>
                  <p className="text-sm">Use Record Sale to add this substore&apos;s takings.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px]">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="text-left py-3 px-4 font-medium text-gray-900">Number</th>
                        <th className="text-left py-3 px-4 font-medium text-gray-900">Type</th>
                        <th className="text-right py-3 px-4 font-medium text-gray-900">Amount</th>
                        <th className="text-center py-3 px-4 font-medium text-gray-900">Status</th>
                        <th className="text-left py-3 px-4 font-medium text-gray-900">Recorded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {sales.map((t) => (
                        <tr key={t.id} className="hover:bg-gray-50">
                          <td className="py-3 px-4 font-mono text-sm">{t.transaction_number}</td>
                          <td className="py-3 px-4 text-sm">{t.transaction_type === 'DEBIT' ? 'Reversal' : 'Sale'}</td>
                          <td className="py-3 px-4 text-right font-medium">{formatCurrency(num(t.amount))}</td>
                          <td className="py-3 px-4 text-center">
                            <StatusBadge status={t.approval_status} palette={SST_STATUS} />
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-500">
                            {t.created_datetime ? formatDateTime(t.created_datetime) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {salesPages > 1 && (
                <div className="border-t p-4">
                  <Pagination
                    currentPage={salesPage}
                    totalPages={salesPages}
                    totalCount={salesCount}
                    pageSize={PAGE_SIZE}
                    onPageChange={setSalesPage}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {activeTab === 'stock' && (
          <Card>
            <CardContent className="p-0">
              {inventoryLoading ? (
                <div className="flex items-center justify-center py-16 text-gray-500">
                  <Loader2 className="h-6 w-6 animate-spin mr-2" />
                  Loading stock...
                </div>
              ) : inventoryError ? (
                <div className="py-16 text-center">
                  <AlertTriangle className="h-10 w-10 text-red-500 mx-auto mb-3" />
                  <p className="font-medium text-gray-900">Could not load stock</p>
                  <p className="text-sm text-gray-500">{(inventoryError as any)?.message}</p>
                </div>
              ) : stockRows.length === 0 ? (
                <div className="py-16 text-center text-gray-500">
                  <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="font-medium text-gray-900">No stock held</p>
                  <p className="text-sm">This substore has no inventory records yet.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px]">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="text-left py-3 px-4 font-medium text-gray-900">Product</th>
                        <th className="text-right py-3 px-4 font-medium text-gray-900">On Hand</th>
                        <th className="text-right py-3 px-4 font-medium text-gray-900">Available</th>
                        <th className="text-right py-3 px-4 font-medium text-gray-900">Avg Cost</th>
                        <th className="text-right py-3 px-4 font-medium text-gray-900">Value</th>
                        <th className="text-center py-3 px-4 font-medium text-gray-900">Level</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {stockRows.map((row) => (
                        <tr key={row.id}>
                          <td className="py-3 px-4 text-sm text-gray-900">{row.product_name || 'Unnamed product'}</td>
                          <td className="py-3 px-4 text-right text-sm">{formatNumber(num(row.quantity_on_hand))}</td>
                          <td className="py-3 px-4 text-right text-sm">{formatNumber(num(row.quantity_available))}</td>
                          <td className="py-3 px-4 text-right text-sm">{formatCurrency(num(row.average_cost))}</td>
                          <td className="py-3 px-4 text-right text-sm font-medium">
                            {formatCurrency(num(row.quantity_on_hand) * num(row.average_cost))}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {num(row.quantity_on_hand) <= 0 ? (
                              <span className="px-2 py-1 text-xs rounded-full bg-red-100 text-red-800">Out</span>
                            ) : row.is_low_stock ? (
                              <span className="px-2 py-1 text-xs rounded-full bg-yellow-100 text-yellow-800">Low</span>
                            ) : (
                              <span className="px-2 py-1 text-xs rounded-full bg-green-100 text-green-800">OK</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {activeTab === 'services' && (
          <Card>
            <CardContent className="p-0">
              {bays.length === 0 ? (
                <div className="py-16 text-center text-gray-500">
                  <Wrench className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="font-medium text-gray-900">No lube bay at this substore</p>
                  <p className="text-sm">Services are recorded through a lube bay linked to the substore.</p>
                </div>
              ) : serviceTxnsLoading ? (
                <div className="flex items-center justify-center py-16 text-gray-500">
                  <Loader2 className="h-6 w-6 animate-spin mr-2" />
                  Loading services...
                </div>
              ) : !serviceTxns || serviceTxns.length === 0 ? (
                <div className="py-16 text-center text-gray-500">
                  <Wrench className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="font-medium text-gray-900">No services recorded yet</p>
                  <p className="text-sm">Lube bay(s): {bays.map((b) => b.name).join(', ')}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px]">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="text-left py-3 px-4 font-medium text-gray-900">Number</th>
                        <th className="text-left py-3 px-4 font-medium text-gray-900">Lube Bay</th>
                        <th className="text-center py-3 px-4 font-medium text-gray-900">Lines</th>
                        <th className="text-right py-3 px-4 font-medium text-gray-900">Amount</th>
                        <th className="text-center py-3 px-4 font-medium text-gray-900">Status</th>
                        <th className="text-left py-3 px-4 font-medium text-gray-900">Recorded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {serviceTxns.map((t: any) => (
                        <tr key={t.id} className="hover:bg-gray-50">
                          <td className="py-3 px-4 font-mono text-sm">{t.transaction_number}</td>
                          <td className="py-3 px-4 text-sm">{t.lubebay_name}</td>
                          <td className="py-3 px-4 text-center text-sm">{t.items_count ?? '-'}</td>
                          <td className="py-3 px-4 text-right font-medium">{formatCurrency(num(t.total_amount))}</td>
                          <td className="py-3 px-4 text-center">
                            <StatusBadge status={t.approval_status} palette={LST_STATUS} />
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-500">
                            {t.created_datetime ? formatDateTime(t.created_datetime) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Record sale */}
      {showSaleModal &&
        createPortal(
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <form onSubmit={submitSale} className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-5 border-b">
                <h2 className="text-lg font-semibold">Record Sale - {substore.name}</h2>
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowSaleModal(false)} aria-label="Close">
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="p-5 space-y-5">
                <label className="block max-w-xs">
                  <span className="flex items-center gap-1 text-sm font-medium text-gray-700 mb-1">
                    <Calendar className="w-4 h-4" /> Sale date
                  </span>
                  <input
                    type="date"
                    value={saleForm.date}
                    max={today}
                    onChange={(e) => setSaleForm({ ...saleForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </label>
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Products sold</p>
                  {lineEditor(
                    saleForm.lines,
                    (lines) => setSaleForm({ ...saleForm, lines }),
                    saleCatalogue,
                    saleCatalogue.length ? 'Select product' : 'Loading products...',
                  )}
                </div>
                {paymentFields(saleForm, (patch) => setSaleForm({ ...saleForm, ...patch }))}
                <div className="flex justify-between items-center bg-gray-50 rounded-md p-3">
                  <span className="text-sm text-gray-600">Sale total</span>
                  <span className="text-lg font-bold text-gray-900">{formatCurrency(saleTotal)}</span>
                </div>
                <p className="text-xs text-gray-500">
                  The sale is recorded as a credit to the substore and goes for approval before it counts in totals.
                </p>
              </div>
              <div className="flex justify-end gap-3 p-5 border-t">
                <Button type="button" variant="outline" onClick={() => setShowSaleModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="mofad-btn-primary" disabled={saleMutation.isPending}>
                  {saleMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Record Sale
                </Button>
              </div>
            </form>
          </div>,
          document.body,
        )}

      {/* Record service */}
      {showServiceModal &&
        createPortal(
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <form onSubmit={submitService} className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-5 border-b">
                <h2 className="text-lg font-semibold">Record Service</h2>
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowServiceModal(false)} aria-label="Close">
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="p-5 space-y-5">
                <label className="block max-w-sm">
                  <span className="block text-sm font-medium text-gray-700 mb-1">Lube bay</span>
                  <select
                    value={serviceForm.lubebay || (bays.length === 1 ? String(bays[0].id) : '')}
                    onChange={(e) => setServiceForm({ ...serviceForm, lubebay: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  >
                    {bays.length !== 1 && <option value="">Select lube bay</option>}
                    {bays.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Services</p>
                  {lineEditor(
                    serviceForm.lines,
                    (lines) => setServiceForm({ ...serviceForm, lines }),
                    services.map((s) => ({ id: s.id, name: s.name, price: num(s.base_price) })),
                    services.length ? 'Select service' : 'Loading services...',
                  )}
                </div>
                {paymentFields(serviceForm, (patch) => setServiceForm({ ...serviceForm, ...patch }))}
                <div className="flex justify-between items-center bg-gray-50 rounded-md p-3">
                  <span className="text-sm text-gray-600">Total</span>
                  <span className="text-lg font-bold text-gray-900">{formatCurrency(serviceTotal)}</span>
                </div>
              </div>
              <div className="flex justify-end gap-3 p-5 border-t">
                <Button type="button" variant="outline" onClick={() => setShowServiceModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="mofad-btn-primary" disabled={serviceMutation.isPending}>
                  {serviceMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Record Service
                </Button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </AppLayout>
  )
}
