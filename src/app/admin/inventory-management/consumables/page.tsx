'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowDownUp,
  Coffee,
  Edit,
  History,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  TrendingUp,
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
import { formatCurrency, formatDate, formatNumber } from '@/lib/utils'
import {
  consumablesApi,
  errorMessage,
  type Consumable,
  type ConsumableOptions,
  type ConsumablePayload,
  type MovementPayload,
} from '@/lib/api/admin-inventory'

import {
  Badge,
  Field,
  KpiCard,
  TableState,
  inputClass,
  today,
  useDebounced,
} from '../_components/shared'

const STATUS_BADGES: Record<string, string> = {
  in_stock: 'bg-green-100 text-green-800',
  low_stock: 'bg-yellow-100 text-yellow-800',
  out_of_stock: 'bg-red-100 text-red-800',
  expired: 'bg-purple-100 text-purple-800',
  discontinued: 'bg-gray-100 text-gray-700',
}

const PAGE_SIZE = 15

export default function ConsumablesPage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [stockStatus, setStockStatus] = useState('all')
  const [location, setLocation] = useState('all')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebounced(search)

  const [editing, setEditing] = useState<Consumable | 'new' | null>(null)
  const [moving, setMoving] = useState<Consumable | null>(null)
  const [history, setHistory] = useState<Consumable | null>(null)
  const [deleting, setDeleting] = useState<Consumable | null>(null)

  useEffect(() => setPage(1), [debouncedSearch, category, stockStatus, location])

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-consumables', page, debouncedSearch, category, stockStatus, location],
    queryFn: () =>
      consumablesApi.list({
        page,
        size: PAGE_SIZE,
        search: debouncedSearch,
        category,
        stock_status: stockStatus,
        location,
      }),
  })
  const { data: summary } = useQuery({
    queryKey: ['admin-consumables-summary'],
    queryFn: consumablesApi.summary,
  })
  const { data: options } = useQuery({
    queryKey: ['admin-consumables-options'],
    queryFn: consumablesApi.options,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-consumables'] })
    queryClient.invalidateQueries({ queryKey: ['admin-consumables-summary'] })
    queryClient.invalidateQueries({ queryKey: ['admin-consumables-options'] })
    queryClient.invalidateQueries({ queryKey: ['admin-consumable-movements'] })
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => consumablesApi.remove(id),
    onSuccess: () => {
      refresh()
      addToast({ type: 'success', title: 'Item deleted' })
      setDeleting(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Delete failed', message: errorMessage(err) })
      setDeleting(null)
    },
  })

  const items = data?.results ?? []
  const totalCount = data?.paginator?.count ?? data?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const filtered = Boolean(debouncedSearch) || [category, stockStatus, location].some((f) => f !== 'all')

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Consumables Management</h1>
            <p className="text-gray-600">Office supplies on hand, with every receipt and issue on the stock ledger</p>
          </div>
          {can('assets.add_consumable') && (
            <Button className="bg-red-600 hover:bg-red-700" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4 mr-2" />
              Add Item
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Total Items"
            value={summary?.total_items}
            icon={Package}
            tone="text-blue-600"
            sub={summary ? `${summary.in_stock} in stock` : undefined}
          />
          <KpiCard
            label="Stock Value"
            value={summary?.stock_value}
            format="currency"
            icon={Wallet}
            tone="text-green-600"
          />
          <KpiCard
            label="Low Stock Items"
            value={summary?.low_stock}
            icon={AlertTriangle}
            tone="text-yellow-600"
            sub={summary ? `${summary.out_of_stock} out of stock, ${summary.expired} expired` : undefined}
          />
          <KpiCard
            label={`YTD Consumption${summary ? ` (${summary.year})` : ''}`}
            value={summary?.ytd_consumption_value}
            format="currency"
            icon={TrendingUp}
            tone="text-purple-600"
            sub={summary ? `${formatNumber(summary.ytd_consumption_qty)} units issued` : undefined}
          />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search code, name, brand..."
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
              <select className={inputClass} value={stockStatus} onChange={(e) => setStockStatus(e.target.value)}>
                <option value="all">All stock levels</option>
                {options?.stock_statuses.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <select className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)}>
                <option value="all">All locations</option>
                {options?.locations.map((l) => (
                  <option key={l} value={l}>{l}</option>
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
              empty={items.length === 0}
              loadingText="Loading consumables..."
              emptyIcon={Coffee}
              emptyTitle="No consumables found"
              emptyText={filtered ? 'Try adjusting your search or filters.' : 'Add the first supply item to start tracking stock.'}
              action={
                !filtered && can('assets.add_consumable') && (
                  <Button onClick={() => setEditing('new')}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Item
                  </Button>
                )
              }
            />
            {!isLoading && !error && items.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px]">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Item</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">On Hand</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Reorder Level</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Unit Cost</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">YTD Issued</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-900">{item.name}</p>
                          <p className="text-xs text-gray-500">
                            {item.item_code}
                            {item.brand && ` · ${item.brand}`}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{item.category_display}</td>
                        <td className="px-4 py-3 text-right">
                          <p className="text-sm font-medium text-gray-900">
                            {formatNumber(item.quantity_on_hand)} {item.unit}
                          </p>
                          {item.location && <p className="text-xs text-gray-500">{item.location}</p>}
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-gray-700">
                          {formatNumber(item.reorder_level)}
                          {item.max_stock !== null && (
                            <p className="text-xs text-gray-500">Max {formatNumber(item.max_stock)}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-gray-700">
                          {formatCurrency(Number(item.unit_cost))}
                          <p className="text-xs text-gray-500">per {item.unit}</p>
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-gray-700">
                          {formatNumber(item.ytd_consumption_qty)}
                          <p className="text-xs text-gray-500">{formatCurrency(Number(item.ytd_consumption_value))}</p>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge className={STATUS_BADGES[item.stock_status] || 'bg-gray-100 text-gray-800'}>
                            {item.stock_status_display}
                          </Badge>
                          {item.expiry_date && (
                            <p className="text-xs text-gray-500 mt-1">Exp {formatDate(item.expiry_date)}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {can('assets.add_consumablemovement') && (
                            <button
                              onClick={() => setMoving(item)}
                              className="p-2 text-gray-500 hover:text-purple-600 hover:bg-gray-100 rounded"
                              title="Receive / issue / adjust stock"
                            >
                              <ArrowDownUp className="h-4 w-4" />
                            </button>
                            )}
                            <button
                              onClick={() => setHistory(item)}
                              className="p-2 text-gray-500 hover:text-blue-600 hover:bg-gray-100 rounded"
                              title="Stock history"
                            >
                              <History className="h-4 w-4" />
                            </button>
                            {can('assets.change_consumable') && (
                            <button
                              onClick={() => setEditing(item)}
                              className="p-2 text-gray-500 hover:text-green-600 hover:bg-gray-100 rounded"
                              title="Edit"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            )}
                            {can('assets.delete_consumable') && (
                            <button
                              onClick={() => setDeleting(item)}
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
        <ConsumableFormDialog
          item={editing === 'new' ? null : editing}
          options={options}
          onClose={() => setEditing(null)}
          onSaved={() => {
            refresh()
            setEditing(null)
          }}
        />
      )}

      {moving && options && (
        <MovementDialog
          item={moving}
          options={options}
          onClose={() => setMoving(null)}
          onSaved={() => {
            refresh()
            setMoving(null)
          }}
        />
      )}

      {history && <HistoryDialog item={history} onClose={() => setHistory(null)} />}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete item"
        message={`Delete ${deleting?.item_code} (${deleting?.name})? Its stock history is kept. To stop using an item but keep it listed, edit it and untick "Active" instead.`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        onClose={() => setDeleting(null)}
      />
    </AppLayout>
  )
}

function ConsumableFormDialog({
  item,
  options,
  onClose,
  onSaved,
}: {
  item: Consumable | null
  options: ConsumableOptions
  onClose: () => void
  onSaved: () => void
}) {
  const { addToast } = useToast()
  const [form, setForm] = useState({
    item_code: item?.item_code ?? '',
    name: item?.name ?? '',
    brand: item?.brand ?? '',
    category: item?.category ?? 'office_supplies',
    unit: item?.unit ?? 'Piece',
    reorder_level: String(item?.reorder_level ?? 0),
    max_stock: item?.max_stock != null ? String(item.max_stock) : '',
    unit_cost: item?.unit_cost ?? '',
    location: item?.location ?? '',
    supplier: item?.supplier ?? '',
    expiry_date: item?.expiry_date ?? '',
    is_active: item?.is_active ?? true,
    notes: item?.notes ?? '',
    opening_quantity: '0',
  })
  const set = (key: keyof typeof form, value: string | boolean) => setForm((prev) => ({ ...prev, [key]: value }))

  const mutation = useMutation({
    mutationFn: (payload: ConsumablePayload) =>
      item ? consumablesApi.update(item.id, payload) : consumablesApi.create(payload),
    onSuccess: (saved) => {
      addToast({ type: 'success', title: item ? 'Item updated' : 'Item added', message: `${saved.item_code} - ${saved.name}` })
      onSaved()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save item', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const payload: ConsumablePayload = {
      item_code: form.item_code,
      name: form.name,
      brand: form.brand,
      category: form.category,
      unit: form.unit || 'Piece',
      reorder_level: Number(form.reorder_level) || 0,
      max_stock: form.max_stock === '' ? null : Number(form.max_stock),
      unit_cost: form.unit_cost || '0',
      location: form.location,
      supplier: form.supplier,
      expiry_date: form.expiry_date || null,
      is_active: form.is_active,
      notes: form.notes,
    }
    if (!item) payload.opening_quantity = Number(form.opening_quantity) || 0
    mutation.mutate(payload)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? `Edit ${item.item_code}` : 'Add Consumable'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="px-6 pb-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Name" required>
              <input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} required />
            </Field>
            <Field label="Item code" hint="Leave blank to number automatically (CON-00001)">
              <input className={inputClass} value={form.item_code} onChange={(e) => set('item_code', e.target.value)} />
            </Field>
            <Field label="Category" required>
              <select className={inputClass} value={form.category} onChange={(e) => set('category', e.target.value)}>
                {options.categories.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Brand">
              <input className={inputClass} value={form.brand} onChange={(e) => set('brand', e.target.value)} />
            </Field>
            <Field label="Unit of issue" required>
              <input
                className={inputClass}
                value={form.unit}
                onChange={(e) => set('unit', e.target.value)}
                placeholder="Ream, Box, Piece..."
                required
              />
            </Field>
            <Field label="Unit cost (₦)">
              <input
                type="number"
                min="0"
                step="0.01"
                className={inputClass}
                value={form.unit_cost}
                onChange={(e) => set('unit_cost', e.target.value)}
              />
            </Field>
            <Field label="Reorder level">
              <input
                type="number"
                min="0"
                className={inputClass}
                value={form.reorder_level}
                onChange={(e) => set('reorder_level', e.target.value)}
              />
            </Field>
            <Field label="Maximum stock">
              <input
                type="number"
                min="0"
                className={inputClass}
                value={form.max_stock}
                onChange={(e) => set('max_stock', e.target.value)}
              />
            </Field>
            {!item && (
              <Field label="Opening quantity" hint="Booked on the stock ledger as the opening balance">
                <input
                  type="number"
                  min="0"
                  className={inputClass}
                  value={form.opening_quantity}
                  onChange={(e) => set('opening_quantity', e.target.value)}
                />
              </Field>
            )}
            <Field label="Location">
              <input
                className={inputClass}
                list="consumable-locations"
                value={form.location}
                onChange={(e) => set('location', e.target.value)}
                placeholder="e.g. Main Store Room"
              />
              <datalist id="consumable-locations">
                {options.locations.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </Field>
            <Field label="Supplier">
              <input className={inputClass} value={form.supplier} onChange={(e) => set('supplier', e.target.value)} />
            </Field>
            <Field label="Expiry date">
              <input
                type="date"
                className={inputClass}
                value={form.expiry_date}
                onChange={(e) => set('expiry_date', e.target.value)}
              />
            </Field>
          </div>
          {item && (
            <p className="text-sm text-gray-600">
              On hand: <strong>{formatNumber(item.quantity_on_hand)} {item.unit}</strong>. Stock changes are made with
              a receipt, issue or adjustment, not here.
            </p>
          )}
          <Field label="Notes">
            <textarea className={inputClass} rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />
            Active (untick to mark discontinued)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="bg-red-600 hover:bg-red-700" loading={mutation.isPending}>
              {item ? 'Save changes' : 'Add item'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const MOVEMENT_LABELS: Record<MovementPayload['movement_type'], string> = {
  receive: 'Receive stock',
  issue: 'Issue to staff',
  adjustment_in: 'Adjust up (count gain)',
  adjustment_out: 'Adjust down (loss/damage)',
}

function MovementDialog({
  item,
  options,
  onClose,
  onSaved,
}: {
  item: Consumable
  options: ConsumableOptions
  onClose: () => void
  onSaved: () => void
}) {
  const { addToast } = useToast()
  const [type, setType] = useState<MovementPayload['movement_type']>('receive')
  const [quantity, setQuantity] = useState('1')
  const [unitCost, setUnitCost] = useState(item.unit_cost)
  const [date, setDate] = useState(today())
  const [issuedTo, setIssuedTo] = useState('')
  const [department, setDepartment] = useState('')
  const [reference, setReference] = useState('')
  const [supplier, setSupplier] = useState(item.supplier)
  const [notes, setNotes] = useState('')

  const outgoing = type === 'issue' || type === 'adjustment_out'
  const qty = Number(quantity) || 0
  const after = item.quantity_on_hand + (outgoing ? -qty : qty)

  const mutation = useMutation({
    mutationFn: () =>
      consumablesApi.recordMovement({
        consumable: item.id,
        movement_type: type,
        quantity: qty,
        unit_cost: type === 'receive' && unitCost !== '' ? unitCost : null,
        movement_date: date,
        issued_to: type === 'issue' && issuedTo ? Number(issuedTo) : null,
        department: department ? Number(department) : null,
        reference,
        supplier: type === 'receive' ? supplier : '',
        notes,
      }),
    onSuccess: (movement) => {
      addToast({
        type: 'success',
        title: movement.movement_type_display,
        message: `${item.name}: ${formatNumber(movement.quantity_after)} ${item.unit} now on hand`,
      })
      onSaved()
    },
    onError: (err) => addToast({ type: 'error', title: 'Stock not updated', message: errorMessage(err) }),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Stock movement: {item.name}</DialogTitle>
        </DialogHeader>
        <form
          className="px-6 pb-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            mutation.mutate()
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(MOVEMENT_LABELS) as MovementPayload['movement_type'][]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setType(key)}
                className={`px-3 py-2 rounded-md border text-sm text-left ${
                  type === key ? 'border-red-500 bg-red-50 text-red-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                {MOVEMENT_LABELS[key]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={`Quantity (${item.unit})`} required>
              <input
                type="number"
                min="1"
                className={inputClass}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </Field>
            <Field label="Date" required>
              <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} required />
            </Field>
            {type === 'receive' && (
              <>
                <Field label="Unit cost (₦)" hint="Becomes the item's current cost">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputClass}
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                  />
                </Field>
                <Field label="Supplier">
                  <input className={inputClass} value={supplier} onChange={(e) => setSupplier(e.target.value)} />
                </Field>
              </>
            )}
            {type === 'issue' && (
              <Field label="Issued to">
                <select className={inputClass} value={issuedTo} onChange={(e) => setIssuedTo(e.target.value)}>
                  <option value="">Not specified</option>
                  {options.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.employee_number})
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {(type === 'issue' || type === 'receive') && (
              <Field label="Department">
                <select className={inputClass} value={department} onChange={(e) => setDepartment(e.target.value)}>
                  <option value="">Not specified</option>
                  {options.departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Reference" hint="Invoice, GRN or memo number">
              <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
          </div>
          <Field label="Notes" required={type.startsWith('adjustment')}>
            <textarea
              className={inputClass}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={type.startsWith('adjustment') ? 'Reason for the adjustment' : ''}
              required={type.startsWith('adjustment')}
            />
          </Field>
          <p className={`text-sm ${after < 0 ? 'text-red-600' : 'text-gray-600'}`}>
            On hand: {formatNumber(item.quantity_on_hand)} → <strong>{formatNumber(after)}</strong> {item.unit}
            {after < 0 && ' - not enough stock'}
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-red-600 hover:bg-red-700"
              loading={mutation.isPending}
              disabled={qty < 1 || after < 0}
            >
              Record movement
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HistoryDialog({ item, onClose }: { item: Consumable; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const size = 10
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-consumable-movements', item.id, page],
    queryFn: () => consumablesApi.movements({ consumable: item.id, page, size }),
  })
  const movements = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Stock history: {item.name} <span className="text-sm font-normal text-gray-500">{item.item_code}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6 space-y-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-10 text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading history...
            </div>
          ) : error ? (
            <p className="py-10 text-center text-red-600">{errorMessage(error, 'Failed to load history')}</p>
          ) : movements.length === 0 ? (
            <p className="py-10 text-center text-gray-500">No stock movements yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Movement</th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Qty</th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Balance</th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Value</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(m.movement_date)}</td>
                      <td className="px-3 py-2">{m.movement_type_display}</td>
                      <td
                        className={`px-3 py-2 text-right font-medium ${
                          m.quantity_change < 0 ? 'text-red-600' : 'text-green-700'
                        }`}
                      >
                        {m.quantity_change > 0 ? '+' : ''}
                        {formatNumber(m.quantity_change)}
                      </td>
                      <td className="px-3 py-2 text-right">{formatNumber(m.quantity_after)}</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(Number(m.total_cost))}</td>
                      <td className="px-3 py-2 text-gray-600">
                        {[
                          m.issued_to_name && `To ${m.issued_to_name}`,
                          m.department_name,
                          m.requisition_number,
                          m.reference,
                          m.notes,
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {totalPages > 1 && (
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={size}
              onPageChange={setPage}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
