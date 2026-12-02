'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  Box,
  CheckCircle,
  Edit,
  Eye,
  MapPin,
  Plus,
  Search,
  Trash2,
  User,
  Wrench,
  Wallet,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { formatCurrency, formatDate } from '@/lib/utils'
import {
  assetsApi,
  errorMessage,
  type Asset,
  type AssetOptions,
  type AssetPayload,
} from '@/lib/api/admin-inventory'

import {
  Badge,
  DetailRow,
  Field,
  KpiCard,
  TableState,
  inputClass,
  today,
  useDebounced,
} from '../_components/shared'

const STATUS_BADGES: Record<string, string> = {
  in_use: 'bg-blue-100 text-blue-800',
  in_store: 'bg-green-100 text-green-800',
  under_repair: 'bg-yellow-100 text-yellow-800',
  disposed: 'bg-gray-100 text-gray-700',
}

const PAGE_SIZE = 15

export default function AssetsPage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState('all')
  const [location, setLocation] = useState('all')
  const [department, setDepartment] = useState('all')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebounced(search)

  const [editing, setEditing] = useState<Asset | 'new' | null>(null)
  const [viewing, setViewing] = useState<Asset | null>(null)
  const [disposing, setDisposing] = useState<Asset | null>(null)
  const [deleting, setDeleting] = useState<Asset | null>(null)

  useEffect(() => setPage(1), [debouncedSearch, category, status, location, department])

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-assets', page, debouncedSearch, category, status, location, department],
    queryFn: () =>
      assetsApi.list({
        page,
        size: PAGE_SIZE,
        search: debouncedSearch,
        category,
        status,
        location,
        department,
      }),
  })
  const { data: summary } = useQuery({ queryKey: ['admin-assets-summary'], queryFn: assetsApi.summary })
  const { data: options } = useQuery({ queryKey: ['admin-assets-options'], queryFn: assetsApi.options })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-assets'] })
    queryClient.invalidateQueries({ queryKey: ['admin-assets-summary'] })
    queryClient.invalidateQueries({ queryKey: ['admin-assets-options'] })
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => assetsApi.remove(id),
    onSuccess: () => {
      refresh()
      addToast({ type: 'success', title: 'Asset deleted' })
      setDeleting(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Delete failed', message: errorMessage(err) })
      setDeleting(null)
    },
  })

  const assets = data?.results ?? []
  const totalCount = data?.paginator?.count ?? data?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const filtered = Boolean(debouncedSearch) || [category, status, location, department].some((f) => f !== 'all')

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Asset Management</h1>
            <p className="text-gray-600">Company fixed assets, who holds them and what they are worth today</p>
          </div>
          {can('assets.add_asset') && (
            <Button className="bg-red-600 hover:bg-red-700" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4 mr-2" />
              Add Asset
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Total Assets"
            value={summary?.held_assets}
            icon={Box}
            tone="text-blue-600"
            sub={summary ? `${summary.disposed} disposed` : undefined}
          />
          <KpiCard
            label="Book Value"
            value={summary?.total_book_value}
            format="currency"
            icon={Wallet}
            tone="text-green-600"
            sub={summary ? `Cost ${formatCurrency(Number(summary.total_cost))}` : undefined}
          />
          <KpiCard
            label="In Use"
            value={summary?.in_use}
            icon={CheckCircle}
            tone="text-emerald-600"
            sub={summary ? `${summary.in_store} in store, ${summary.unassigned} unassigned` : undefined}
          />
          <KpiCard
            label="Under Repair"
            value={summary?.under_repair}
            icon={Wrench}
            tone="text-yellow-600"
            sub={summary ? `${summary.warranty_expiring_30_days} warranties expire in 30 days` : undefined}
          />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search tag, name, serial..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </div>
              <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="all">All categories</option>
                {options?.categories.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
              <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">All statuses</option>
                {options?.statuses.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <select className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)}>
                <option value="all">All locations</option>
                {options?.locations.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <select className={inputClass} value={department} onChange={(e) => setDepartment(e.target.value)}>
                <option value="all">All departments</option>
                {options?.departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              empty={assets.length === 0}
              loadingText="Loading assets..."
              emptyIcon={Box}
              emptyTitle="No assets found"
              emptyText={filtered ? 'Try adjusting your search or filters.' : 'Register your first company asset.'}
              action={
                !filtered && can('assets.add_asset') && (
                  <Button onClick={() => setEditing('new')}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Asset
                  </Button>
                )
              }
            />
            {!isLoading && !error && assets.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px]">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Asset</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assigned To</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Book Value</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {assets.map((asset) => (
                      <tr key={asset.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-900">{asset.name}</p>
                          <p className="text-xs text-gray-500">
                            {asset.asset_tag}
                            {asset.serial_number && ` · SN ${asset.serial_number}`}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{asset.category_display}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {asset.location ? (
                            <span className="inline-flex items-center">
                              <MapPin className="h-3.5 w-3.5 mr-1 text-gray-400" />
                              {asset.location}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                          {asset.department_name && (
                            <p className="text-xs text-gray-500">{asset.department_name}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {asset.assigned_to_name ? (
                            <span className="inline-flex items-center text-gray-900">
                              <User className="h-3.5 w-3.5 mr-1 text-gray-400" />
                              {asset.assigned_to_name}
                            </span>
                          ) : (
                            <span className="text-gray-400">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <p className="text-sm font-medium text-gray-900">{formatCurrency(Number(asset.book_value))}</p>
                          <p className="text-xs text-gray-500">Cost {formatCurrency(Number(asset.purchase_cost))}</p>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge className={STATUS_BADGES[asset.status] || 'bg-gray-100 text-gray-800'}>
                            {asset.status_display}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => setViewing(asset)}
                              className="p-2 text-gray-500 hover:text-blue-600 hover:bg-gray-100 rounded"
                              title="View"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {can('assets.change_asset') && (
                            <button
                              onClick={() => setEditing(asset)}
                              className="p-2 text-gray-500 hover:text-green-600 hover:bg-gray-100 rounded"
                              title="Edit"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            )}
                            {asset.status !== 'disposed' && can('assets.change_asset') && (
                              <button
                                onClick={() => setDisposing(asset)}
                                className="p-2 text-gray-500 hover:text-orange-600 hover:bg-gray-100 rounded"
                                title="Dispose"
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            )}
                            {can('assets.delete_asset') && (
                            <button
                              onClick={() => setDeleting(asset)}
                              className="p-2 text-gray-500 hover:text-red-600 hover:bg-gray-100 rounded"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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
            currentPage={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </div>

      {editing && options && (
        <AssetFormDialog
          asset={editing === 'new' ? null : editing}
          options={options}
          onClose={() => setEditing(null)}
          onSaved={() => {
            refresh()
            setEditing(null)
          }}
        />
      )}

      {viewing && <AssetDetailDialog asset={viewing} onClose={() => setViewing(null)} />}

      {disposing && (
        <DisposeDialog
          asset={disposing}
          onClose={() => setDisposing(null)}
          onDone={() => {
            refresh()
            setDisposing(null)
          }}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete asset"
        message={`Delete ${deleting?.asset_tag} (${deleting?.name})? It is removed from the register. To record a sale or write-off, dispose of it instead.`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        onClose={() => setDeleting(null)}
      />
    </AppLayout>
  )
}

function emptyForm(): AssetPayload {
  return {
    asset_tag: '',
    name: '',
    description: '',
    category: 'computer_equipment',
    serial_number: '',
    model: '',
    manufacturer: '',
    location: '',
    department: null,
    assigned_to: null,
    purchase_date: today(),
    purchase_cost: '',
    supplier: '',
    warranty_expiry: null,
    depreciation_method: 'straight_line',
    useful_life_years: 5,
    salvage_value: '0',
    condition: 'good',
    status: 'in_store',
    notes: '',
  }
}

function AssetFormDialog({
  asset,
  options,
  onClose,
  onSaved,
}: {
  asset: Asset | null
  options: AssetOptions
  onClose: () => void
  onSaved: () => void
}) {
  const { addToast } = useToast()
  const [form, setForm] = useState<AssetPayload>(() =>
    asset
      ? {
          asset_tag: asset.asset_tag,
          name: asset.name,
          description: asset.description,
          category: asset.category,
          serial_number: asset.serial_number,
          model: asset.model,
          manufacturer: asset.manufacturer,
          location: asset.location,
          department: asset.department,
          assigned_to: asset.assigned_to,
          purchase_date: asset.purchase_date,
          purchase_cost: asset.purchase_cost,
          supplier: asset.supplier,
          warranty_expiry: asset.warranty_expiry,
          depreciation_method: asset.depreciation_method,
          useful_life_years: asset.useful_life_years,
          salvage_value: asset.salvage_value,
          condition: asset.condition,
          status: asset.status,
          notes: asset.notes,
        }
      : emptyForm()
  )
  const set = <K extends keyof AssetPayload>(key: K, value: AssetPayload[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const mutation = useMutation({
    mutationFn: (payload: AssetPayload) =>
      asset ? assetsApi.update(asset.id, payload) : assetsApi.create(payload),
    onSuccess: (saved) => {
      addToast({
        type: 'success',
        title: asset ? 'Asset updated' : 'Asset added',
        message: `${saved.asset_tag} - ${saved.name}`,
      })
      onSaved()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save asset', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    mutation.mutate({
      ...form,
      warranty_expiry: form.warranty_expiry || null,
      salvage_value: form.salvage_value || '0',
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{asset ? `Edit ${asset.asset_tag}` : 'Add Asset'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="px-6 pb-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Name" required>
              <input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} required />
            </Field>
            <Field label="Asset tag" hint="Leave blank to number automatically (AST-00001)">
              <input className={inputClass} value={form.asset_tag} onChange={(e) => set('asset_tag', e.target.value)} />
            </Field>
            <Field label="Category" required>
              <select className={inputClass} value={form.category} onChange={(e) => set('category', e.target.value)}>
                {options.categories.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Status" required>
              <select className={inputClass} value={form.status} onChange={(e) => set('status', e.target.value)}>
                {options.statuses.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Manufacturer">
              <input className={inputClass} value={form.manufacturer} onChange={(e) => set('manufacturer', e.target.value)} />
            </Field>
            <Field label="Model">
              <input className={inputClass} value={form.model} onChange={(e) => set('model', e.target.value)} />
            </Field>
            <Field label="Serial number">
              <input className={inputClass} value={form.serial_number} onChange={(e) => set('serial_number', e.target.value)} />
            </Field>
            <Field label="Condition">
              <select className={inputClass} value={form.condition} onChange={(e) => set('condition', e.target.value)}>
                {options.conditions.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Location">
              <input
                className={inputClass}
                list="asset-locations"
                value={form.location}
                onChange={(e) => set('location', e.target.value)}
                placeholder="e.g. Head Office - Lagos"
              />
              <datalist id="asset-locations">
                {options.locations.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </Field>
            <Field label="Department">
              <select
                className={inputClass}
                value={form.department ?? ''}
                onChange={(e) => set('department', e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">None</option>
                {options.departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Assigned to">
              <select
                className={inputClass}
                value={form.assigned_to ?? ''}
                onChange={(e) => set('assigned_to', e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Unassigned</option>
                {options.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employee_number})
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Purchase date" required>
              <input
                type="date"
                className={inputClass}
                value={form.purchase_date}
                onChange={(e) => set('purchase_date', e.target.value)}
                required
              />
            </Field>
            <Field label="Purchase cost (₦)" required>
              <input
                type="number"
                min="0"
                step="0.01"
                className={inputClass}
                value={form.purchase_cost}
                onChange={(e) => set('purchase_cost', e.target.value)}
                required
              />
            </Field>
            <Field label="Supplier">
              <input className={inputClass} value={form.supplier} onChange={(e) => set('supplier', e.target.value)} />
            </Field>
            <Field label="Depreciation method">
              <select
                className={inputClass}
                value={form.depreciation_method}
                onChange={(e) => set('depreciation_method', e.target.value)}
              >
                {options.depreciation_methods.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Useful life (years)">
              <input
                type="number"
                min="1"
                className={inputClass}
                value={form.useful_life_years}
                onChange={(e) => set('useful_life_years', Number(e.target.value))}
              />
            </Field>
            <Field label="Salvage value (₦)">
              <input
                type="number"
                min="0"
                step="0.01"
                className={inputClass}
                value={form.salvage_value}
                onChange={(e) => set('salvage_value', e.target.value)}
              />
            </Field>
            <Field label="Warranty expiry">
              <input
                type="date"
                className={inputClass}
                value={form.warranty_expiry ?? ''}
                onChange={(e) => set('warranty_expiry', e.target.value || null)}
              />
            </Field>
          </div>

          <Field label="Description / notes">
            <textarea
              className={inputClass}
              rows={2}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="bg-red-600 hover:bg-red-700" loading={mutation.isPending}>
              {asset ? 'Save changes' : 'Add asset'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AssetDetailDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {asset.name} <span className="text-sm font-normal text-gray-500">{asset.asset_tag}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6 space-y-4">
          <div>
            <DetailRow label="Category">{asset.category_display}</DetailRow>
            <DetailRow label="Status">{asset.status_display}</DetailRow>
            <DetailRow label="Condition">{asset.condition_display}</DetailRow>
            <DetailRow label="Manufacturer / model">
              {[asset.manufacturer, asset.model].filter(Boolean).join(' ') || '—'}
            </DetailRow>
            <DetailRow label="Serial number">{asset.serial_number || '—'}</DetailRow>
            <DetailRow label="Location">{asset.location || '—'}</DetailRow>
            <DetailRow label="Department">{asset.department_name || '—'}</DetailRow>
            <DetailRow label="Assigned to">{asset.assigned_to_name || 'Unassigned'}</DetailRow>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-gray-900 mb-1">Value</h4>
            <DetailRow label="Purchased">
              {formatDate(asset.purchase_date)}
              {asset.supplier && ` from ${asset.supplier}`}
            </DetailRow>
            <DetailRow label="Purchase cost">{formatCurrency(Number(asset.purchase_cost))}</DetailRow>
            <DetailRow label="Depreciation">
              {asset.depreciation_method_display}
              {asset.depreciation_method !== 'none' && `, ${asset.useful_life_years} yrs`}
            </DetailRow>
            <DetailRow label="Salvage value">{formatCurrency(Number(asset.salvage_value))}</DetailRow>
            <DetailRow label="Accumulated depreciation">
              {formatCurrency(Number(asset.accumulated_depreciation))}
            </DetailRow>
            <DetailRow label="Book value today">
              <span className="font-semibold">{formatCurrency(Number(asset.book_value))}</span>
            </DetailRow>
            <DetailRow label="Warranty">
              {asset.warranty_expiry
                ? `${asset.warranty_active ? 'Until' : 'Expired'} ${formatDate(asset.warranty_expiry)}`
                : '—'}
            </DetailRow>
          </div>
          {asset.status === 'disposed' && (
            <div>
              <h4 className="text-sm font-semibold text-gray-900 mb-1">Disposal</h4>
              <DetailRow label="Disposed on">{asset.disposed_date ? formatDate(asset.disposed_date) : '—'}</DetailRow>
              <DetailRow label="Notes">{asset.disposal_notes || '—'}</DetailRow>
            </div>
          )}
          {asset.notes && <p className="text-sm text-gray-600 whitespace-pre-line">{asset.notes}</p>}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function DisposeDialog({ asset, onClose, onDone }: { asset: Asset; onClose: () => void; onDone: () => void }) {
  const { addToast } = useToast()
  const [date, setDate] = useState(today())
  const [notes, setNotes] = useState('')
  const mutation = useMutation({
    mutationFn: () => assetsApi.dispose(asset.id, { disposed_date: date, disposal_notes: notes }),
    onSuccess: () => {
      addToast({ type: 'success', title: 'Asset disposed', message: asset.asset_tag })
      onDone()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not dispose asset', message: errorMessage(err) }),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Dispose {asset.asset_tag}</DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6 space-y-4">
          <p className="text-sm text-gray-600">
            Marks <strong>{asset.name}</strong> as disposed, unassigns it and takes its book value
            ({formatCurrency(Number(asset.book_value))}) off the register.
          </p>
          <Field label="Disposal date" required>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Notes" hint="Sold, scrapped, stolen, written off...">
            <textarea className={inputClass} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="destructive" loading={mutation.isPending} onClick={() => mutation.mutate()}>
              Dispose asset
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
