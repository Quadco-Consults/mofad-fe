'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  DollarSign,
  Edit,
  Eye,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  User,
  X,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { Pagination } from '@/components/ui/Pagination'
import { BulkActionBar } from '@/components/ui/BulkActionBar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { useSelection } from '@/hooks/useSelection'
import { useCan, useFilterByEntityAccess } from '@/hooks/usePermissions'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDateTime, formatNumber } from '@/lib/utils'

interface Substore {
  id: number
  name: string
  code: string
  substore_type: string
  state: number | null
  state_name: string | null
  location?: number | null
  location_name?: string | null
  customer: number | null
  customer_name?: string | null
  manager: number | null
  manager_name?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  is_active: boolean
  current_balance: number | string
  credit_limit: number | string
  created_datetime?: string
  updated_datetime?: string
}

const SUBSTORE_TYPES = [
  { value: 'station', label: 'Fuel Station', color: 'bg-orange-100 text-orange-800' },
  { value: 'distribution', label: 'Distribution Point', color: 'bg-blue-100 text-blue-800' },
  { value: 'retail', label: 'Retail Outlet', color: 'bg-green-100 text-green-800' },
  { value: 'wholesale', label: 'Wholesale Point', color: 'bg-purple-100 text-purple-800' },
]

const TypeBadge = ({ type }: { type: string }) => {
  const config = SUBSTORE_TYPES.find((t) => t.value === type)
  return (
    <span className={`px-2 py-1 rounded-full text-xs font-medium ${config?.color ?? 'bg-gray-100 text-gray-800'}`}>
      {config?.label ?? (type ? type.replace(/_/g, ' ') : 'Unknown')}
    </span>
  )
}

const emptyForm = {
  name: '',
  substore_type: 'retail',
  state: '',
  location: '',
  address: '',
  phone: '',
  email: '',
  manager: '',
  credit_limit: '',
  is_active: true,
}

const PAGE_SIZE = 20
const asList = (data: any): any[] => data?.results ?? (Array.isArray(data) ? data : [])

export default function SubstoresPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [stateFilter, setStateFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)

  const selection = useSelection<Substore>()
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)

  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Substore | null>(null)
  const [toDelete, setToDelete] = useState<Substore | null>(null)
  const [formData, setFormData] = useState(emptyForm)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const now = new Date()
  const monthLabel = now.toLocaleString('default', { month: 'long', year: 'numeric' })

  const { data: substoresList, isLoading, error } = useQuery({
    queryKey: ['substores-list', currentPage, searchTerm, statusFilter, typeFilter, stateFilter],
    queryFn: () =>
      apiClient.get('/substores/', {
        page: currentPage,
        size: PAGE_SIZE,
        search: searchTerm || undefined,
        is_active: statusFilter === 'active' ? 'true' : statusFilter === 'inactive' ? 'false' : undefined,
        substore_type: typeFilter !== 'all' ? typeFilter : undefined,
        state: stateFilter !== 'all' ? stateFilter : undefined,
      }),
  })

  // Network-wide figures for the stat cards (independent of the table filters)
  const { data: totalData } = useQuery({
    queryKey: ['substores-count', 'all'],
    queryFn: () => apiClient.get('/substores/', { size: 1 }),
  })
  const { data: activeData } = useQuery({
    queryKey: ['substores-count', 'active'],
    queryFn: () => apiClient.get('/substores/', { size: 1, is_active: 'true' }),
  })
  const { data: monthStats } = useQuery({
    queryKey: ['sst-stats', 'month', now.getFullYear(), now.getMonth() + 1],
    queryFn: () => apiClient.get('/substore-transactions/stats/', { year: now.getFullYear(), month: now.getMonth() + 1 }),
  })
  const { data: allStats } = useQuery({
    queryKey: ['sst-stats', 'all'],
    queryFn: () => apiClient.get('/substore-transactions/stats/'),
  })

  const { data: statesData } = useQuery({
    queryKey: ['states', 'all'],
    queryFn: () => apiClient.get('/states/', { size: 100 }),
  })
  const states = asList(statesData)

  const { data: locationsData } = useQuery({
    queryKey: ['locations', formData.state],
    queryFn: () => apiClient.get('/locations/', { size: 500, state: formData.state || undefined }),
    enabled: showForm,
  })
  const locations = asList(locationsData)

  const { data: usersData } = useQuery({
    queryKey: ['users', 'substore-managers'],
    queryFn: () => apiClient.get('/users/', { size: 500 }),
    enabled: showForm,
  })
  const users = asList(usersData)

  const totalCount = substoresList?.paginator?.count ?? substoresList?.count ?? 0
  const totalPages = substoresList?.paginator?.total_pages ?? Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const substores = useFilterByEntityAccess(asList(substoresList) as Substore[], 'substore') as Substore[]

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['substores-list'] })
    queryClient.invalidateQueries({ queryKey: ['substores-count'] })
  }

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: (number | string)[]) => apiClient.bulkDeleteSubstores(ids),
    onSuccess: (response: any) => {
      invalidate()
      setShowBulkDeleteModal(false)
      selection.clearSelection()
      addToast({
        type: 'success',
        title: 'Bulk Delete Complete',
        message: `Deleted ${response.deleted_count ?? selection.selectedIds.length} substore(s)`,
      })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Delete Failed', message: err.message || 'Failed to delete substores' }),
  })

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, any>) =>
      editing ? apiClient.patch(`/substores/${editing.id}/`, payload) : apiClient.post('/substores/', payload),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Saved', message: editing ? 'Substore updated.' : 'Substore created.' })
      closeForm()
    },
    onError: (err: any) => {
      const fieldErrors = err?.errors && typeof err.errors === 'object' ? Object.values(err.errors).flat().join(' ') : ''
      addToast({ type: 'error', title: 'Error', message: fieldErrors || err.message || 'Failed to save substore' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/substores/${id}/`),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Deleted', message: 'Substore deleted.' })
      setToDelete(null)
    },
    onError: (err: any) => {
      addToast({ type: 'error', title: 'Error', message: err.message || 'Failed to delete substore' })
      setToDelete(null)
    },
  })

  const openCreate = () => {
    setEditing(null)
    setFormData(emptyForm)
    setFormErrors({})
    setShowForm(true)
  }

  const openEdit = (substore: Substore) => {
    setEditing(substore)
    setFormData({
      name: substore.name || '',
      substore_type: substore.substore_type || 'retail',
      state: substore.state ? String(substore.state) : '',
      location: substore.location ? String(substore.location) : '',
      address: substore.address || '',
      phone: substore.phone || '',
      email: substore.email || '',
      manager: substore.manager ? String(substore.manager) : '',
      credit_limit: String(Number(substore.credit_limit) || ''),
      is_active: substore.is_active,
    })
    setFormErrors({})
    setShowForm(true)
    // The list row lacks address/phone/email/location - load the full record.
    apiClient
      .get(`/substores/${substore.id}/`)
      .then((full: any) =>
        setFormData((prev) => ({
          ...prev,
          location: full?.location ? String(full.location) : prev.location,
          address: full?.address || prev.address,
          phone: full?.phone || prev.phone,
          email: full?.email || prev.email,
        })),
      )
      .catch(() => undefined)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
    setFormData(emptyForm)
    setFormErrors({})
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const errors: Record<string, string> = {}
    if (!formData.name.trim()) errors.name = 'Name is required'
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) errors.email = 'Invalid email format'
    if (formData.credit_limit && Number(formData.credit_limit) < 0) errors.credit_limit = 'Credit limit cannot be negative'
    setFormErrors(errors)
    if (Object.keys(errors).length) return

    const payload: Record<string, any> = {
      name: formData.name.trim(),
      substore_type: formData.substore_type,
      state: formData.state ? Number(formData.state) : null,
      location: formData.location ? Number(formData.location) : null,
      address: formData.address.trim() || null,
      phone: formData.phone.trim() || null,
      email: formData.email.trim() || null,
      manager: formData.manager ? Number(formData.manager) : null,
      credit_limit: Number(formData.credit_limit) || 0,
    }
    if (editing) payload.is_active = formData.is_active
    saveMutation.mutate(payload)
  }

  const resetPage = (setter: (v: string) => void) => (v: string) => {
    setter(v)
    setCurrentPage(1)
  }

  const cards = [
    {
      label: 'Total Substores',
      value: formatNumber(totalData?.paginator?.count ?? 0),
      icon: Building2,
      color: 'text-primary',
    },
    {
      label: 'Active',
      value: formatNumber(activeData?.paginator?.count ?? 0),
      icon: TrendingUp,
      color: 'text-green-600',
    },
    {
      label: `Approved Sales (${monthLabel})`,
      value: <StatValue value={Number(monthStats?.credit_total ?? 0)} />,
      hint: true,
      icon: DollarSign,
      color: 'text-secondary',
    },
    {
      label: 'Awaiting Approval',
      value: formatNumber(Number(allStats?.pending ?? 0) + Number(allStats?.awaiting_review ?? 0)),
      icon: Clock,
      color: 'text-amber-600',
    },
  ]

  const inputClass = (field?: string) =>
    `w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary ${
      field && formErrors[field] ? 'border-red-500' : 'border-gray-300'
    }`

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Substores Network</h1>
            <p className="text-muted-foreground">Manage substore locations and performance</p>
          </div>
          {can('substores.add_substore') && (
            <Button className="mofad-btn-primary" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              Add Substore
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
                    <p className="text-sm text-muted-foreground flex items-center gap-1">
                      {card.label}
                      {card.hint && <StatHint />}
                    </p>
                    <p className="text-2xl font-bold text-gray-900 truncate">{card.value}</p>
                  </div>
                  <Icon className={`w-8 h-8 flex-shrink-0 opacity-60 ${card.color}`} />
                </CardContent>
              </Card>
            )
          })}
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search by name, code, phone or email..."
                  className="w-full pl-10 pr-4 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                  value={searchTerm}
                  onChange={(e) => resetPage(setSearchTerm)(e.target.value)}
                />
              </div>
              <select
                className="px-3 py-2 border border-border rounded-md"
                value={typeFilter}
                onChange={(e) => resetPage(setTypeFilter)(e.target.value)}
              >
                <option value="all">All types</option>
                {SUBSTORE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                className="px-3 py-2 border border-border rounded-md"
                value={stateFilter}
                onChange={(e) => resetPage(setStateFilter)(e.target.value)}
              >
                <option value="all">All states</option>
                {states.map((state: any) => (
                  <option key={state.id} value={state.id}>
                    {state.name}
                  </option>
                ))}
              </select>
              <select
                className="px-3 py-2 border border-border rounded-md"
                value={statusFilter}
                onChange={(e) => resetPage(setStatusFilter)(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-16 text-gray-500">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />
                Loading substores...
              </div>
            ) : error ? (
              <div className="py-16 text-center">
                <AlertTriangle className="h-10 w-10 text-red-500 mx-auto mb-3" />
                <p className="font-medium text-gray-900">Could not load substores</p>
                <p className="text-sm text-gray-500">{(error as any)?.message || 'Please try again.'}</p>
              </div>
            ) : substores.length === 0 ? (
              <div className="p-12 text-center">
                <Building2 className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No substores found</h3>
                <p className="text-gray-500">
                  {searchTerm || statusFilter !== 'all' || stateFilter !== 'all' || typeFilter !== 'all'
                    ? 'Try adjusting your search or filters'
                    : 'No substores have been added yet'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px]">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="w-12 py-3 px-4">
                        <Checkbox
                          checked={selection.isAllSelected(substores)}
                          indeterminate={selection.isPartiallySelected(substores)}
                          onChange={() => selection.toggleAll(substores)}
                        />
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Substore</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Type</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Location</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Manager</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Status</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Balance</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Updated</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {substores.map((substore) => (
                      <tr
                        key={substore.id}
                        className={`hover:bg-gray-50 ${selection.isSelected(substore.id) ? 'bg-blue-50' : ''}`}
                      >
                        <td className="py-3 px-4">
                          <Checkbox checked={selection.isSelected(substore.id)} onChange={() => selection.toggle(substore.id)} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                              <Building2 className="w-5 h-5 text-primary" />
                            </div>
                            <div>
                              <div className="font-semibold text-gray-900">{substore.name}</div>
                              <div className="text-sm text-gray-500 font-mono">{substore.code}</div>
                              {substore.customer_name && (
                                <div className="text-xs text-gray-400">Customer: {substore.customer_name}</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <TypeBadge type={substore.substore_type} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1">
                            <MapPin className="w-4 h-4 text-gray-400" />
                            <span className="text-gray-900">{substore.state_name || '-'}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1">
                            <User className="w-4 h-4 text-gray-400" />
                            <span className="text-gray-900">{substore.manager_name || '-'}</span>
                          </div>
                          {substore.phone && (
                            <div className="flex items-center gap-1 text-sm text-gray-500">
                              <Phone className="w-3 h-3" />
                              <span>{substore.phone}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium ${
                              substore.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                            }`}
                          >
                            {substore.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="font-bold text-primary">{formatCurrency(Number(substore.current_balance) || 0)}</div>
                          <div className="text-sm text-gray-500">Limit: {formatCurrency(Number(substore.credit_limit) || 0)}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-gray-500">
                            {substore.updated_datetime ? formatDateTime(substore.updated_datetime).split(',')[0] : '-'}
                          </div>
                          {substore.created_datetime && (
                            <div className="flex items-center gap-1 text-xs text-gray-400">
                              <Calendar className="w-3 h-3" />
                              <span>Since {new Date(substore.created_datetime).getFullYear()}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex gap-1 justify-center">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => router.push(`/channels/substores/${substore.id}`)}
                              title="View dashboard"
                            >
                              <Eye className="w-4 h-4" />
                            </Button>
                            {can('substores.change_substore') && (
                              <Button variant="ghost" size="sm" title="Edit substore" onClick={() => openEdit(substore)}>
                                <Edit className="w-4 h-4" />
                              </Button>
                            )}
                            {can('substores.delete_substore') && (
                              <Button variant="ghost" size="sm" title="Delete substore" onClick={() => setToDelete(substore)}>
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {totalPages > 1 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={(page) => {
              setCurrentPage(page)
              selection.clearSelection()
            }}
          />
        )}

        {can('substores.delete_substore') && (
          <BulkActionBar
            selectedCount={selection.selectedCount}
            onClearSelection={selection.clearSelection}
            onBulkDelete={() => setShowBulkDeleteModal(true)}
            isDeleting={bulkDeleteMutation.isPending}
            entityName="substores"
          />
        )}

        <ConfirmDialog
          open={showBulkDeleteModal}
          onClose={() => setShowBulkDeleteModal(false)}
          onConfirm={() => bulkDeleteMutation.mutate(selection.selectedIds)}
          title="Delete Selected Substores"
          message={`Are you sure you want to delete ${selection.selectedCount} substore(s)?`}
          confirmText="Delete"
          variant="danger"
          isLoading={bulkDeleteMutation.isPending}
        />

        <ConfirmDialog
          open={!!toDelete}
          onClose={() => setToDelete(null)}
          onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
          title="Delete Substore"
          message={`Are you sure you want to delete "${toDelete?.name}"?`}
          confirmText="Delete"
          variant="danger"
          isLoading={deleteMutation.isPending}
        />
      </div>

      {showForm &&
        createPortal(
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <form onSubmit={handleSubmit}>
                <div className="flex items-center justify-between p-6 border-b">
                  <h3 className="text-lg font-semibold">{editing ? 'Edit Substore' : 'Create New Substore'}</h3>
                  <Button type="button" variant="ghost" size="sm" onClick={closeForm} aria-label="Close">
                    <X className="w-4 h-4" />
                  </Button>
                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block md:col-span-2">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Name *</span>
                    <input
                      className={inputClass('name')}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Substore name"
                    />
                    {formErrors.name && <span className="text-red-500 text-xs">{formErrors.name}</span>}
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Type *</span>
                    <select
                      className={inputClass()}
                      value={formData.substore_type}
                      onChange={(e) => setFormData({ ...formData, substore_type: e.target.value })}
                    >
                      {SUBSTORE_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Manager</span>
                    <select
                      className={inputClass()}
                      value={formData.manager}
                      onChange={(e) => setFormData({ ...formData, manager: e.target.value })}
                    >
                      <option value="">No manager</option>
                      {users.map((u: any) => (
                        <option key={u.id} value={u.id}>
                          {[u.first_name, u.last_name].filter(Boolean).join(' ') || u.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">State</span>
                    <select
                      className={inputClass()}
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value, location: '' })}
                    >
                      <option value="">Select state</option>
                      {states.map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Location</span>
                    <select
                      className={inputClass()}
                      value={formData.location}
                      onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    >
                      <option value="">Select location</option>
                      {locations.map((l: any) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block md:col-span-2">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Address</span>
                    <input
                      className={inputClass()}
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Phone</span>
                    <input
                      className={inputClass()}
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Email</span>
                    <input
                      type="email"
                      className={inputClass('email')}
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                    {formErrors.email && <span className="text-red-500 text-xs">{formErrors.email}</span>}
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">Credit limit (₦)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass('credit_limit')}
                      value={formData.credit_limit}
                      onChange={(e) => setFormData({ ...formData, credit_limit: e.target.value })}
                    />
                    {formErrors.credit_limit && <span className="text-red-500 text-xs">{formErrors.credit_limit}</span>}
                  </label>
                  {editing && (
                    <label className="flex items-center gap-2 mt-6">
                      <input
                        type="checkbox"
                        checked={formData.is_active}
                        onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                      />
                      <span className="text-sm text-gray-700">Active</span>
                    </label>
                  )}
                </div>

                <div className="flex justify-end gap-3 p-6 border-t">
                  <Button type="button" variant="outline" onClick={closeForm}>
                    Cancel
                  </Button>
                  <Button type="submit" className="mofad-btn-primary" disabled={saveMutation.isPending}>
                    {saveMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    {editing ? 'Update Substore' : 'Create Substore'}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </AppLayout>
  )
}
