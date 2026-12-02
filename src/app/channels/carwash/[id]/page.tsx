'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Clock,
  Droplets,
  Landmark,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Receipt,
  TrendingUp,
  User,
  Wallet,
  X,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'

interface CarWash {
  id: number
  name: string
  code: string
  address?: string | null
  state_name?: string | null
  phone?: string | null
  email?: string | null
  manager_name?: string | null
  is_active: boolean
  opening_time?: string | null
  closing_time?: string | null
  notes?: string | null
  warehouse: number | null
  warehouse_name?: string | null
  warehouse_code?: string | null
}

interface CarWashStats {
  total_transactions: number
  pending_transactions: number
  confirmed_transactions: number
  total_revenue: number
  monthly_revenue: number
  total_expenses: number
  monthly_expenses: number
  unlodged_revenue: number
  current_balance: number
}

interface CarWashServiceType {
  id: number
  car_wash: number | null
  name: string
  description?: string | null
  default_price: string
  is_active: boolean
}

interface TxnRow {
  id: number
  transaction_number: string
  total_amount: string
  payment_method: string
  approval_status: string
  items_count: number
  created_datetime: string
}

interface InventoryResponse {
  warehouse: { id: number; name: string; code: string } | null
  total_products: number
  total_value: number
  low_stock_count: number
  out_of_stock_count: number
  inventory: Array<{ id: number; product_name: string; product_code: string; quantity_on_hand: string; average_cost: string }>
}

interface WarehouseOption {
  id: number
  name: string | null
  code: string | null
  warehouse_type?: string
}

const STATUS_BADGES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  awaiting_confirmation: 'bg-blue-100 text-blue-800',
  confirmed: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
}

const results = <T,>(data: any): T[] => (Array.isArray(data) ? data : data?.results ?? [])
const num = (v: unknown) => Number(v) || 0
const label = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const errorText = (e: any, fallback: string) => {
  if (e?.errors && typeof e.errors === 'object') {
    const first = Object.values(e.errors)[0]
    if (Array.isArray(first) && first.length) return String(first[0])
  }
  return e?.message && e.message !== 'An error occurred' ? e.message : fallback
}
const inputCls = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500'

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b p-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body
  )
}

export default function CarWashDetailPage() {
  const params = useParams()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()
  const carWashId = Number(params.id)

  const now = new Date()
  const thisMonthHref = `/channels/carwash/${carWashId}/monthly/${now.getFullYear()}/${now.getMonth() + 1}`

  const [serviceForm, setServiceForm] = useState<null | {
    id?: number
    name: string
    default_price: string
    description: string
  }>(null)
  const [linkingWarehouse, setLinkingWarehouse] = useState(false)
  const [warehouseChoice, setWarehouseChoice] = useState('')

  // ----- queries -----------------------------------------------------------------------------

  const carWashQuery = useQuery<CarWash>({
    queryKey: ['carwash', carWashId],
    queryFn: () => apiClient.get(`/carwashes/${carWashId}/`),
    enabled: !!carWashId,
  })
  const carWash = carWashQuery.data

  const statsQuery = useQuery<CarWashStats>({
    queryKey: ['carwash', carWashId, 'stats'],
    queryFn: () => apiClient.get(`/carwashes/${carWashId}/stats/`),
    enabled: !!carWashId,
  })
  const stats = statsQuery.data

  const servicesQuery = useQuery({
    queryKey: ['carwash', carWashId, 'services-all'],
    queryFn: () => apiClient.get('/carwash-services/', { car_wash: carWashId, size: 200 }),
    enabled: !!carWashId,
  })
  const services = results<CarWashServiceType>(servicesQuery.data)

  const recentQuery = useQuery({
    queryKey: ['carwash', carWashId, 'recent-cwst'],
    queryFn: () => apiClient.get('/carwash-service-transactions/', { car_wash: carWashId, size: 10 }),
    enabled: !!carWashId,
  })
  const recent = results<TxnRow>(recentQuery.data)

  const inventoryQuery = useQuery<InventoryResponse>({
    queryKey: ['carwash', carWashId, 'inventory'],
    queryFn: () => apiClient.get(`/carwashes/${carWashId}/inventory/`),
    enabled: !!carWashId,
  })

  const warehousesQuery = useQuery({
    queryKey: ['warehouses', 'carwash-link-options'],
    queryFn: () => apiClient.get('/warehouses/', { size: 200, is_active: true }),
    enabled: linkingWarehouse,
  })
  const warehouses = results<WarehouseOption>(warehousesQuery.data)

  // ----- mutations ---------------------------------------------------------------------------

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['carwash'] })
  const fail = (title: string) => (e: any) => addToast({ type: 'error', title, message: errorText(e, title) })

  const saveService = useMutation({
    mutationFn: (form: NonNullable<typeof serviceForm>) => {
      const body = { name: form.name, default_price: form.default_price, description: form.description || null }
      return form.id
        ? apiClient.patch(`/carwash-services/${form.id}/`, body)
        : apiClient.post('/carwash-services/', { ...body, car_wash: carWashId, is_active: true })
    },
    onSuccess: (_d, form) => {
      invalidate()
      setServiceForm(null)
      addToast({ type: 'success', title: form.id ? 'Service updated' : 'Service added' })
    },
    onError: fail('Could not save the service'),
  })

  const toggleService = useMutation({
    mutationFn: (svc: CarWashServiceType) => apiClient.patch(`/carwash-services/${svc.id}/`, { is_active: !svc.is_active }),
    onSuccess: (_d, svc) => {
      invalidate()
      addToast({ type: 'success', title: svc.is_active ? 'Service deactivated' : 'Service activated' })
    },
    onError: fail('Could not update the service'),
  })

  const linkWarehouse = useMutation({
    mutationFn: (warehouse: number | null) => apiClient.patch(`/carwashes/${carWashId}/`, { warehouse }),
    onSuccess: () => {
      invalidate()
      setLinkingWarehouse(false)
      setWarehouseChoice('')
      addToast({ type: 'success', title: 'Warehouse linked' })
    },
    onError: fail('Could not link the warehouse'),
  })

  // ----- render ------------------------------------------------------------------------------

  if (carWashQuery.isLoading) {
    return (
      <AppLayout>
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
        </div>
      </AppLayout>
    )
  }

  if (carWashQuery.error || !carWash) {
    return (
      <AppLayout>
        <Card>
          <CardContent className="p-8 text-center">
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-red-500" />
            <p className="text-gray-700">{errorText(carWashQuery.error, 'Car wash not found.')}</p>
            <Link href="/channels/carwash" className="mt-4 inline-block text-primary-600 underline">
              Back to car washes
            </Link>
          </CardContent>
        </Card>
      </AppLayout>
    )
  }

  const kpis = [
    { label: 'Total revenue (confirmed)', value: stats?.total_revenue, icon: TrendingUp, color: 'text-green-600' },
    { label: 'Revenue this month', value: stats?.monthly_revenue, icon: Calendar, color: 'text-blue-600' },
    { label: 'Expenses this month', value: stats?.monthly_expenses, icon: Receipt, color: 'text-red-600' },
    { label: 'Not yet lodged', value: stats?.unlodged_revenue, icon: Landmark, color: 'text-amber-600' },
    { label: 'Cash balance', value: stats?.current_balance, icon: Wallet, color: 'text-purple-600' },
  ]

  const inventory = inventoryQuery.data

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <Link href="/channels/carwash" className="mb-2 inline-flex items-center text-sm text-gray-500 hover:text-gray-900">
              <ArrowLeft className="mr-1 h-4 w-4" />Car washes
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
                <Droplets className="h-6 w-6 text-primary-600" />{carWash.name}
              </h1>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${carWash.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`}>
                {carWash.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-600">
              <span>{carWash.code}</span>
              {(carWash.address || carWash.state_name) && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-gray-400" />
                  {[carWash.address, carWash.state_name].filter(Boolean).join(', ')}
                </span>
              )}
              {carWash.manager_name && (
                <span className="flex items-center gap-1"><User className="h-4 w-4 text-gray-400" />{carWash.manager_name}</span>
              )}
              {carWash.phone && (
                <span className="flex items-center gap-1"><Phone className="h-4 w-4 text-gray-400" />{carWash.phone}</span>
              )}
              {(carWash.opening_time || carWash.closing_time) && (
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4 text-gray-400" />
                  {carWash.opening_time?.slice(0, 5) || '?'} - {carWash.closing_time?.slice(0, 5) || '?'}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/channels/carwash/${carWashId}/monthly`}>
              <Button variant="outline"><Calendar className="mr-2 h-4 w-4" />Monthly records</Button>
            </Link>
            <Link href={thisMonthHref}>
              <Button><Plus className="mr-2 h-4 w-4" />Record this month</Button>
            </Link>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {kpis.map((k) => (
            <Card key={k.label}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-xs font-medium text-gray-500">{k.label} <StatHint /></p>
                    <p className={`mt-1 text-xl font-bold ${k.color}`}>
                      {statsQuery.isLoading ? <Loader2 className="h-5 w-5 animate-spin text-gray-300" /> : <StatValue value={k.value} />}
                    </p>
                  </div>
                  <k.icon className={`h-6 w-6 shrink-0 ${k.color} opacity-60`} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        {statsQuery.error && <p className="text-sm text-red-600">{errorText(statsQuery.error, 'Could not load the figures.')}</p>}
        {stats && (
          <p className="text-sm text-gray-500">
            {stats.total_transactions} transactions recorded · {stats.confirmed_transactions} confirmed ·{' '}
            {stats.pending_transactions} awaiting confirmation
          </p>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Recent transactions */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Recent service transactions</CardTitle>
              <Link href={thisMonthHref} className="text-sm text-primary-600 hover:underline">This month</Link>
            </CardHeader>
            <CardContent>
              {recentQuery.isLoading ? (
                <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-gray-400" />
              ) : recentQuery.error ? (
                <p className="py-6 text-center text-sm text-red-600">{errorText(recentQuery.error, 'Could not load transactions.')}</p>
              ) : recent.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500">No service transactions recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-600">
                        <th className="py-2 pr-2">Number</th>
                        <th className="py-2 pr-2">Date</th>
                        <th className="py-2 pr-2 text-right">Amount</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {recent.map((t) => {
                        const d = new Date(t.created_datetime)
                        return (
                          <tr key={t.id}>
                            <td className="py-2 pr-2">
                              <Link
                                href={`/channels/carwash/${carWashId}/monthly/${d.getFullYear()}/${d.getMonth() + 1}`}
                                className="font-medium text-primary-700 hover:underline"
                              >
                                {t.transaction_number}
                              </Link>
                            </td>
                            <td className="py-2 pr-2 whitespace-nowrap">{formatDateTime(t.created_datetime)}</td>
                            <td className="py-2 pr-2 text-right">{formatCurrency(num(t.total_amount))}</td>
                            <td className="py-2">
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGES[t.approval_status] || 'bg-gray-100 text-gray-700'}`}>
                                {label(t.approval_status)}
                              </span>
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

          {/* Services catalogue */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Services offered</CardTitle>
              {can('carwash.add_carwashservice') && (
                <Button size="sm" onClick={() => setServiceForm({ name: '', default_price: '', description: '' })}>
                  <Plus className="mr-1 h-4 w-4" />Add service
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {servicesQuery.isLoading ? (
                <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-gray-400" />
              ) : servicesQuery.error ? (
                <p className="py-6 text-center text-sm text-red-600">{errorText(servicesQuery.error, 'Could not load services.')}</p>
              ) : services.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500">No services set up for this car wash yet.</p>
              ) : (
                <ul className="divide-y">
                  {services.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className={`font-medium ${s.is_active ? 'text-gray-900' : 'text-gray-400 line-through'}`}>{s.name}</p>
                        {s.description && <p className="truncate text-xs text-gray-500">{s.description}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-medium">{formatCurrency(num(s.default_price))}</span>
                        {can('carwash.change_carwashservice') && (
                          <button
                            className="p-1 text-gray-500 hover:text-gray-900"
                            title="Edit"
                            onClick={() => setServiceForm({
                              id: s.id, name: s.name, default_price: s.default_price, description: s.description || '',
                            })}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {can('carwash.change_carwashservice') && (
                          <button
                            className="rounded border px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                            disabled={toggleService.isPending}
                            onClick={() => toggleService.mutate(s)}
                          >
                            {s.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Stock */}
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary-600" />Stock
              {carWash.warehouse && (
                <span className="text-sm font-normal text-gray-500">
                  · {carWash.warehouse_name} ({carWash.warehouse_code})
                </span>
              )}
            </CardTitle>
            {!linkingWarehouse && can('carwash.change_carwash') && (
              <Button size="sm" variant="outline" onClick={() => setLinkingWarehouse(true)}>
                {carWash.warehouse ? 'Change warehouse' : 'Link warehouse'}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {linkingWarehouse && (
              <div className="mb-4 flex flex-col gap-2 rounded-md bg-gray-50 p-3 sm:flex-row sm:items-center">
                <select
                  className={`${inputCls} sm:max-w-md`}
                  value={warehouseChoice}
                  onChange={(e) => setWarehouseChoice(e.target.value)}
                  disabled={warehousesQuery.isLoading}
                >
                  <option value="">{warehousesQuery.isLoading ? 'Loading warehouses...' : 'Select the warehouse that holds this car wash\'s stock'}</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name || 'Unnamed'}{w.code ? ` (${w.code})` : ''}{w.warehouse_type ? ` - ${w.warehouse_type}` : ''}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={!warehouseChoice || linkWarehouse.isPending}
                    onClick={() => linkWarehouse.mutate(Number(warehouseChoice))}
                  >
                    {linkWarehouse.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => { setLinkingWarehouse(false); setWarehouseChoice('') }}>
                    Cancel
                  </Button>
                </div>
                {warehousesQuery.error && (
                  <p className="text-sm text-red-600">{errorText(warehousesQuery.error, 'Could not load warehouses.')}</p>
                )}
              </div>
            )}
            {inventoryQuery.isLoading ? (
              <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-gray-400" />
            ) : inventoryQuery.error ? (
              <p className="py-6 text-center text-sm text-red-600">{errorText(inventoryQuery.error, 'Could not load stock.')}</p>
            ) : !inventory?.warehouse ? (
              <p className="py-6 text-center text-sm text-gray-500">
                No warehouse is linked to this car wash, so it has no stock records. Link the warehouse that holds its
                consumables to track stock and close each month.
              </p>
            ) : (
              <>
                <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div className="rounded-md bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Products</p>
                    <p className="text-lg font-bold"><StatValue value={inventory.total_products} format="number" /></p>
                  </div>
                  <div className="rounded-md bg-gray-50 p-3">
                    <p className="flex items-center gap-1 text-xs text-gray-500">Stock value <StatHint /></p>
                    <p className="text-lg font-bold"><StatValue value={inventory.total_value} /></p>
                  </div>
                  <div className="rounded-md bg-amber-50 p-3">
                    <p className="text-xs text-amber-700">Low stock</p>
                    <p className="text-lg font-bold text-amber-700">{inventory.low_stock_count}</p>
                  </div>
                  <div className="rounded-md bg-red-50 p-3">
                    <p className="text-xs text-red-700">Out of stock</p>
                    <p className="text-lg font-bold text-red-700">{inventory.out_of_stock_count}</p>
                  </div>
                </div>
                {inventory.inventory.length === 0 ? (
                  <p className="py-4 text-center text-sm text-gray-500">The warehouse holds no products yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-gray-600">
                          <th className="py-2 pr-2">Code</th>
                          <th className="py-2 pr-2">Product</th>
                          <th className="py-2 pr-2 text-right">On hand</th>
                          <th className="py-2 text-right">Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {inventory.inventory.map((row) => (
                          <tr key={row.id}>
                            <td className="py-2 pr-2">{row.product_code}</td>
                            <td className="py-2 pr-2">{row.product_name}</td>
                            <td className={`py-2 pr-2 text-right ${num(row.quantity_on_hand) <= 0 ? 'text-red-600' : ''}`}>
                              {num(row.quantity_on_hand).toLocaleString()}
                            </td>
                            <td className="py-2 text-right">{formatCurrency(num(row.quantity_on_hand) * num(row.average_cost))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="mt-3 text-xs text-gray-500">
                  Month-end stock counts and closing are on each month&apos;s page under &quot;Stock &amp; Closing&quot;.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {serviceForm && (
        <Modal title={serviceForm.id ? 'Edit Service' : 'Add Service'} onClose={() => setServiceForm(null)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); saveService.mutate(serviceForm) }}>
            <div>
              <label className="mb-1 block text-sm font-medium">Name *</label>
              <input required className={inputCls} placeholder="e.g. Basic wash" value={serviceForm.name}
                onChange={(e) => setServiceForm((f) => f && { ...f, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Default price *</label>
              <input required type="number" min="0" step="0.01" className={inputCls} value={serviceForm.default_price}
                onChange={(e) => setServiceForm((f) => f && { ...f, default_price: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Description</label>
              <textarea rows={2} className={inputCls} value={serviceForm.description}
                onChange={(e) => setServiceForm((f) => f && { ...f, description: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setServiceForm(null)}>Cancel</Button>
              <Button type="submit" disabled={saveService.isPending}>
                {saveService.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {serviceForm.id ? 'Save changes' : 'Add service'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </AppLayout>
  )
}
