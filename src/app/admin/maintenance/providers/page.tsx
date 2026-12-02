'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Users, Plus, Search, Download, Phone, Mail, MapPin, Star, Edit, Trash2 } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { PROVIDER_CATEGORY_OPTIONS, maintenanceApi, type ServiceProvider } from '@/lib/api/maintenance'
import { formatCurrency } from '@/lib/utils'
import {
  FormField,
  Pill,
  StatCard,
  TableState,
  downloadCsv,
  errorMessage,
  filterClass,
  inputClass,
  num,
} from '../../fleet-management/_components/shared'

const PAGE_SIZE = 20

const EMPTY_FORM = {
  name: '',
  category: 'general_repairs',
  specialization: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  rating: '',
  is_active: true,
  notes: '',
}

function ProviderFormDialog({ open, provider, onClose }: { open: boolean; provider: ServiceProvider | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [form, setForm] = useState(EMPTY_FORM)

  useEffect(() => {
    if (!open) return
    setForm(
      provider
        ? {
            name: provider.name,
            category: provider.category,
            specialization: provider.specialization,
            contact_person: provider.contact_person,
            phone: provider.phone,
            email: provider.email,
            address: provider.address,
            rating: provider.rating ?? '',
            is_active: provider.is_active,
            notes: provider.notes,
          }
        : EMPTY_FORM
    )
  }, [open, provider])

  const set = <K extends keyof typeof EMPTY_FORM>(field: K) => (value: (typeof EMPTY_FORM)[K]) =>
    setForm((f) => ({ ...f, [field]: value }))

  const mutation = useMutation({
    mutationFn: () => {
      const body = { ...form, rating: form.rating === '' ? null : form.rating }
      return provider ? maintenanceApi.updateProvider(provider.id, body) : maintenanceApi.createProvider(body)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      addToast({ type: 'success', title: provider ? 'Provider updated' : 'Provider added', message: saved.name })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save provider', message: errorMessage(err) }),
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate() }}>
          <DialogHeader>
            <DialogTitle>{provider ? `Edit ${provider.name}` : 'Add Service Provider'}</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Name" required>
              <input required className={inputClass} value={form.name} onChange={(e) => set('name')(e.target.value)} />
            </FormField>
            <FormField label="Service category">
              <select className={inputClass} value={form.category} onChange={(e) => set('category')(e.target.value)}>
                {PROVIDER_CATEGORY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Specialization">
              <input className={inputClass} value={form.specialization} onChange={(e) => set('specialization')(e.target.value)}
                placeholder="e.g. Heavy vehicle engines" />
            </FormField>
            <FormField label="Contact person">
              <input className={inputClass} value={form.contact_person} onChange={(e) => set('contact_person')(e.target.value)} />
            </FormField>
            <FormField label="Phone">
              <input className={inputClass} value={form.phone} onChange={(e) => set('phone')(e.target.value)} />
            </FormField>
            <FormField label="Email">
              <input type="email" className={inputClass} value={form.email} onChange={(e) => set('email')(e.target.value)} />
            </FormField>
            <FormField label="Address / location" className="sm:col-span-2">
              <input className={inputClass} value={form.address} onChange={(e) => set('address')(e.target.value)} />
            </FormField>
            <FormField label="Rating (0 - 5)">
              <input type="number" min={0} max={5} step="0.1" className={inputClass} value={form.rating}
                onChange={(e) => set('rating')(e.target.value)} />
            </FormField>
            <FormField label="Status">
              <label className="flex items-center gap-2 text-sm text-gray-700 py-2">
                <input type="checkbox" checked={form.is_active} onChange={(e) => set('is_active')(e.target.checked)} />
                Active (available for new work orders)
              </label>
            </FormField>
            <FormField label="Notes" className="sm:col-span-2">
              <textarea rows={2} className={inputClass} value={form.notes} onChange={(e) => set('notes')(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-mofad-green hover:bg-mofad-green/90 text-white">
              {provider ? 'Save changes' : 'Add provider'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function ServiceProvidersPage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ServiceProvider | null>(null)
  const [toDelete, setToDelete] = useState<ServiceProvider | null>(null)
  const [exporting, setExporting] = useState(false)

  const filters = { search: searchTerm, category: categoryFilter, is_active: statusFilter }

  const { data, isLoading, error } = useQuery({
    queryKey: ['maintenance', 'providers', page, filters],
    queryFn: () => maintenanceApi.listProviders({ ...filters, page, size: PAGE_SIZE }),
  })
  const { data: stats } = useQuery({
    queryKey: ['maintenance', 'provider-stats'],
    queryFn: () => maintenanceApi.providerStats(),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => maintenanceApi.deleteProvider(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      addToast({ type: 'success', title: 'Provider removed', message: 'Past work orders keep their provider.' })
      setToDelete(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Could not remove provider', message: errorMessage(err) })
      setToDelete(null)
    },
  })

  const providers = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1
  const averageRating = stats?.average_rating != null ? num(stats.average_rating).toFixed(1) : '-'

  const applyFilter = (setter: (v: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const all = await maintenanceApi.listProviders({ ...filters, size: 1000 })
      downloadCsv(
        'service-providers.csv',
        ['Name', 'Category', 'Specialization', 'Contact', 'Phone', 'Email', 'Address', 'Rating', 'Jobs', 'Completed', 'Spend', 'Status'],
        all.results.map((p) => [p.name, p.category_display, p.specialization, p.contact_person, p.phone, p.email,
          p.address, p.rating, p.total_jobs, p.completed_jobs, p.total_spend, p.status])
      )
    } catch (err) {
      addToast({ type: 'error', title: 'Export failed', message: errorMessage(err) })
    } finally {
      setExporting(false)
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Service Providers</h1>
            <p className="text-gray-600">Manage external maintenance service providers</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
            {can('maintenance.add_serviceprovider') && (
            <Button className="bg-mofad-green hover:bg-mofad-green/90 text-white" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              Add Provider
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Total Providers" icon={Users} value={stats?.total_providers ?? 0} />
          <StatCard label="Active Providers" icon={Users} color="text-green-600" value={stats?.active_providers ?? 0} />
          <StatCard label="Avg Rating" icon={Star} color="text-mofad-gold" value={averageRating} />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by name, contact, phone, email..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                />
              </div>
              <select className={filterClass} value={categoryFilter} onChange={(e) => applyFilter(setCategoryFilter)(e.target.value)} aria-label="Category">
                <option value="all">All categories</option>
                {PROVIDER_CATEGORY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={statusFilter} onChange={(e) => applyFilter(setStatusFilter)(e.target.value)} aria-label="Status">
                <option value="all">All statuses</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>All Service Providers</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={providers.length === 0}
              emptyIcon={Users}
              emptyTitle="No service providers found"
              emptyText={searchTerm || categoryFilter !== 'all' || statusFilter !== 'all' ? 'Try adjusting your filters.' : 'Add the workshops and contractors you use.'}
              action={can('maintenance.add_serviceprovider') && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />Add Provider</Button>}
            />
            {!isLoading && !error && providers.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Provider', 'Service Type', 'Contact', 'Location', 'Rating', 'Jobs', 'Spend', 'Status', 'Actions'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {providers.map((p) => (
                      <tr key={p.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-semibold text-gray-900">{p.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {p.category_display}
                          {p.specialization && <div className="text-xs text-gray-500">{p.specialization}</div>}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {p.contact_person && <div>{p.contact_person}</div>}
                          {p.phone && <div className="flex items-center gap-1 text-xs text-gray-600"><Phone className="w-3 h-3" />{p.phone}</div>}
                          {p.email && <div className="flex items-center gap-1 text-xs text-gray-600"><Mail className="w-3 h-3" />{p.email}</div>}
                          {!p.contact_person && !p.phone && !p.email && '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {p.address ? <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{p.address}</span> : '-'}
                        </td>
                        <td className="px-4 py-3">
                          {p.rating != null ? (
                            <span className="flex items-center gap-1 text-sm font-medium text-gray-900">
                              <Star className="w-4 h-4 text-mofad-gold fill-mofad-gold" />{num(p.rating).toFixed(1)}
                            </span>
                          ) : <span className="text-sm text-gray-400">-</span>}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                          {p.total_jobs}
                          {p.open_jobs > 0 && <div className="text-xs text-gray-500">{p.open_jobs} open</div>}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatCurrency(num(p.total_spend))}</td>
                        <td className="px-4 py-3">
                          <Pill className={p.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                            {p.is_active ? 'Active' : 'Inactive'}
                          </Pill>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            {can('maintenance.change_serviceprovider') && (
                            <Button variant="ghost" size="sm" title="Edit" onClick={() => { setEditing(p); setFormOpen(true) }}>
                              <Edit className="w-4 h-4" />
                            </Button>
                            )}
                            {can('maintenance.delete_serviceprovider') && (
                            <Button variant="ghost" size="sm" title="Remove" onClick={() => setToDelete(p)}>
                              <Trash2 className="w-4 h-4 text-red-600" />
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
          <Pagination currentPage={page} totalPages={totalPages} totalCount={totalCount} pageSize={PAGE_SIZE} onPageChange={setPage} />
        )}
      </div>

      <ProviderFormDialog open={formOpen} provider={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={toDelete !== null}
        title="Remove service provider"
        message={`Remove ${toDelete?.name}? Completed work orders keep the provider on record. To stop using them without removing, mark them inactive.`}
        confirmText="Remove"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </AppLayout>
  )
}
