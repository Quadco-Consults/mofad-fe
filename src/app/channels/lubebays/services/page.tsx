'use client'

import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Clock, DollarSign, Edit, Loader2, Plus, Search, Trash2, TrendingUp, Wrench, X } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatNumber } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'

/** products.Service as /services/ returns it. */
interface Service {
  id: number
  name: string
  code: string | null
  description: string | null
  category: string | null
  base_price: string | number
  estimated_duration: string | null
  is_active: boolean
}

/** One row of /lubebay-service-transactions/service-usage/. */
interface ServiceUsage {
  service: number
  lines: number
  quantity: number
  revenue: number
  share: number
  lubebays: string[]
}

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'oil_change', label: 'Oil Change' },
  { value: 'tire_service', label: 'Tire Service' },
  { value: 'battery_service', label: 'Battery Service' },
  { value: 'brake_service', label: 'Brake Service' },
  { value: 'engine_service', label: 'Engine Service' },
  { value: 'ac_service', label: 'AC Service' },
  { value: 'diagnostic', label: 'Diagnostic' },
  { value: 'filter', label: 'Filter' },
  { value: 'car_wash', label: 'Car Wash' },
  { value: 'commission', label: 'Commission' },
  { value: 'other', label: 'Other' },
]
const categoryLabel = (value: string | null) =>
  CATEGORIES.find((c) => c.value === value)?.label ?? (value ? value.replace(/_/g, ' ') : 'Uncategorised')

/** DRF DurationField comes back as "[D ]HH:MM:SS"; returns whole minutes, or null. */
function durationMinutes(value: string | null): number | null {
  if (!value) return null
  const match = /^(?:(\d+) )?(\d+):(\d+):(\d+)/.exec(value)
  if (!match) return null
  const [, days, h, m] = match
  return Number(days || 0) * 1440 + Number(h) * 60 + Number(m)
}
const toDuration = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00`

type Period = 'month' | 'year' | 'all'

const emptyForm = { name: '', code: '', description: '', category: 'oil_change', base_price: '', duration: '', is_active: true }

export default function LubebayServicesPage() {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()

  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [period, setPeriod] = useState<Period>('month')
  const [editing, setEditing] = useState<Service | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [toDelete, setToDelete] = useState<Service | null>(null)

  const now = new Date()
  const periodParams =
    period === 'month' ? { year: now.getFullYear(), month: now.getMonth() + 1 } : period === 'year' ? { year: now.getFullYear() } : {}
  const periodLabel =
    period === 'month'
      ? now.toLocaleString('default', { month: 'long', year: 'numeric' })
      : period === 'year'
        ? String(now.getFullYear())
        : 'all recorded sales'

  const { data: servicesData, isLoading, error } = useQuery({
    queryKey: ['services', 'lubebay-catalogue'],
    queryFn: () => apiClient.get('/services/', { size: 500, ordering: 'name' }),
  })
  const services: Service[] = servicesData?.results ?? []

  const { data: usageData } = useQuery({
    queryKey: ['lubebay-service-usage', period],
    queryFn: () => apiClient.get('/lubebay-service-transactions/service-usage/', periodParams),
  })
  const usage = useMemo(() => {
    const map = new Map<number, ServiceUsage>()
    for (const row of (usageData?.results ?? []) as ServiceUsage[]) map.set(row.service, row)
    return map
  }, [usageData])

  const filtered = services.filter((s) => {
    const term = searchTerm.trim().toLowerCase()
    if (term && ![s.name, s.code, s.description].some((v) => (v || '').toLowerCase().includes(term))) return false
    if (categoryFilter !== 'all' && s.category !== categoryFilter) return false
    if (statusFilter === 'active' && !s.is_active) return false
    if (statusFilter === 'inactive' && s.is_active) return false
    return true
  })

  const activeCount = services.filter((s) => s.is_active).length
  const usageRows = Array.from(usage.values())
  const periodRevenue = usageRows.reduce((sum, r) => sum + (r.revenue || 0), 0)
  const periodLines = usageRows.reduce((sum, r) => sum + (r.lines || 0), 0)

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, any>) =>
      editing ? apiClient.patch(`/services/${editing.id}/`, payload) : apiClient.post('/services/', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] })
      addToast({ type: 'success', title: 'Saved', message: editing ? 'Service updated.' : 'Service created.' })
      closeForm()
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Error', message: err.message || 'Failed to save service' }),
  })

  const toggleMutation = useMutation({
    mutationFn: (service: Service) =>
      apiClient.post(`/services/${service.id}/${service.is_active ? 'deactivate' : 'activate'}/`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] })
      addToast({ type: 'success', title: 'Updated', message: 'Service status changed.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Error', message: err.message || 'Failed to change status' }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/services/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] })
      addToast({ type: 'success', title: 'Deleted', message: 'Service removed.' })
      setToDelete(null)
    },
    onError: (err: any) => {
      addToast({ type: 'error', title: 'Error', message: err.message || 'Failed to delete service (it may be in use)' })
      setToDelete(null)
    },
  })

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setShowForm(true)
  }
  const openEdit = (service: Service) => {
    setEditing(service)
    setForm({
      name: service.name,
      code: service.code || '',
      description: service.description || '',
      category: service.category || 'other',
      base_price: String(Number(service.base_price) || ''),
      duration: String(durationMinutes(service.estimated_duration) ?? ''),
      is_active: service.is_active,
    })
    setShowForm(true)
  }
  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
    setForm(emptyForm)
  }
  const submitForm = (e: React.FormEvent) => {
    e.preventDefault()
    const minutes = parseInt(form.duration, 10)
    saveMutation.mutate({
      name: form.name.trim(),
      code: form.code.trim() || null,
      description: form.description.trim() || null,
      category: form.category,
      base_price: Number(form.base_price) || 0,
      estimated_duration: Number.isFinite(minutes) && minutes > 0 ? toDuration(minutes) : null,
      is_active: form.is_active,
    })
  }

  const cards = [
    { label: 'Services', value: formatNumber(services.length), icon: Wrench, color: 'text-blue-600' },
    { label: 'Active Services', value: formatNumber(activeCount), icon: TrendingUp, color: 'text-green-600' },
    { label: `Service Lines Sold (${periodLabel})`, value: formatNumber(periodLines), icon: Clock, color: 'text-purple-600' },
    { label: `Service Revenue (${periodLabel})`, value: <StatValue value={periodRevenue} />, hint: true, icon: DollarSign, color: 'text-primary-600' },
  ]

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Lubebay Services</h1>
            <p className="text-muted-foreground">
              Service catalogue with sales figures from lube bay service transactions
            </p>
          </div>
          {can('products.add_service') && (
            <Button className="mofad-btn-primary" onClick={openCreate}>
              <Plus className="h-4 w-4 mr-2" />
              Create Service
            </Button>
          )}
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

        <div className="flex flex-col lg:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search services..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <select
            className="px-4 py-2 border border-gray-300 rounded-lg"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            className="px-4 py-2 border border-gray-300 rounded-lg"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <select
            className="px-4 py-2 border border-gray-300 rounded-lg"
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
            aria-label="Sales period"
          >
            <option value="month">Sales: this month</option>
            <option value="year">Sales: this year</option>
            <option value="all">Sales: all (2026 on)</option>
          </select>
        </div>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-16 text-gray-500">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />
                Loading services...
              </div>
            ) : error ? (
              <div className="py-16 text-center">
                <AlertTriangle className="h-10 w-10 text-red-500 mx-auto mb-3" />
                <p className="font-medium text-gray-900">Could not load services</p>
                <p className="text-sm text-gray-500">{(error as any)?.message || 'Please try again.'}</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-12 text-center">
                <Wrench className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No services found</h3>
                <p className="text-gray-500">
                  {services.length ? 'Try adjusting your search or filters.' : 'Create the first service to start recording bay sales.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px]">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Service</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Category</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Duration</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Base Price</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Sold</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Revenue</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Sold At</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Status</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filtered.map((service) => {
                      const u = usage.get(service.id)
                      const minutes = durationMinutes(service.estimated_duration)
                      return (
                        <tr key={service.id} className="hover:bg-gray-50">
                          <td className="py-3 px-4">
                            <div className="font-medium text-gray-900">{service.name}</div>
                            <div className="text-sm text-gray-500 max-w-xs truncate">
                              {[service.code, service.description].filter(Boolean).join(' - ') || '-'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full capitalize">
                              {categoryLabel(service.category)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center text-gray-900">{minutes ? `${minutes} min` : '-'}</td>
                          <td className="py-3 px-4 text-right font-medium text-gray-900">
                            {formatCurrency(Number(service.base_price) || 0)}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-900">
                            {u ? (
                              <>
                                {formatNumber(u.quantity)}
                                <span className="block text-xs text-gray-500">{u.share}% of lines</span>
                              </>
                            ) : (
                              <span className="text-gray-400">0</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-900">{u ? formatCurrency(u.revenue) : '-'}</td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {u?.lubebays.length ? (
                                u.lubebays.map((bay) => (
                                  <span key={bay} className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                                    {bay}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-gray-400">No sales in period</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => toggleMutation.mutate(service)}
                              disabled={toggleMutation.isPending || !can('products.change_service')}
                              className={`px-2 py-1 rounded-full text-xs font-medium ${
                                service.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                              }`}
                              title={service.is_active ? 'Click to deactivate' : 'Click to activate'}
                            >
                              {service.is_active ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex gap-1 justify-center">
                              {can('products.change_service') && (
                                <Button variant="ghost" size="sm" title="Edit service" onClick={() => openEdit(service)}>
                                  <Edit className="w-4 h-4" />
                                </Button>
                              )}
                              {can('products.delete_service') && (
                                <Button variant="ghost" size="sm" title="Delete service" onClick={() => setToDelete(service)}>
                                  <Trash2 className="w-4 h-4 text-red-500" />
                                </Button>
                              )}
                            </div>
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

        {showForm &&
          typeof window !== 'undefined' &&
          createPortal(
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <form onSubmit={submitForm} className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-bold">{editing ? 'Edit Service' : 'Create Service'}</h3>
                  <Button type="button" variant="ghost" size="sm" onClick={closeForm} aria-label="Close">
                    <X className="w-4 h-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Name *</span>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Code</span>
                    <input
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      placeholder="Optional, must be unique"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Category</span>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Base price (₦) *</span>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.base_price}
                      onChange={(e) => setForm({ ...form, base_price: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Duration (minutes)</span>
                    <input
                      type="number"
                      min="0"
                      value={form.duration}
                      onChange={(e) => setForm({ ...form, duration: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </label>
                  <label className="flex items-center gap-2 mt-6">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    />
                    <span className="text-sm text-gray-700">Active</span>
                  </label>
                </div>
                <label className="block">
                  <span className="block text-sm font-medium text-gray-700 mb-1">Description</span>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </label>
                <div className="flex justify-end gap-3 pt-2">
                  <Button type="button" variant="outline" onClick={closeForm}>
                    Cancel
                  </Button>
                  <Button type="submit" className="mofad-btn-primary" disabled={saveMutation.isPending}>
                    {saveMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    {editing ? 'Save Changes' : 'Create Service'}
                  </Button>
                </div>
              </form>
            </div>,
            document.body,
          )}

        <ConfirmDialog
          open={!!toDelete}
          onClose={() => setToDelete(null)}
          onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
          title="Delete service"
          message={`Delete "${toDelete?.name}"? Services already used on transactions cannot be deleted - deactivate them instead.`}
          confirmText="Delete"
          variant="danger"
          isLoading={deleteMutation.isPending}
        />
      </div>
    </AppLayout>
  )
}
