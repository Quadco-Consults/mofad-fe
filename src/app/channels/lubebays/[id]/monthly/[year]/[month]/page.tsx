'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Plus,
  DollarSign,
  Wrench,
  Receipt,
  ShoppingCart,
  Package,
  Eye,
  X,
  Trash2,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Upload,
  Download,
  Loader2,
  Landmark,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  ClipboardList,
  MapPin,
  User,
  Phone,
  Tag,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'

// ---------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------

type TxnType = 'lubricant_sales' | 'services'
type Tab = 'overview' | 'sales' | 'services' | 'expenses' | 'lodgements' | 'stock'

interface Lubebay {
  id: number
  name: string
  code: string
  address?: string | null
  state_name?: string | null
  manager_name?: string | null
  phone?: string | null
  is_active?: boolean
  inventory_warehouse?: number | null
  inventory_warehouse_name?: string | null
  inventory_warehouse_code?: string | null
}

interface Lst {
  id: number
  transaction_number: string
  transaction_type: TxnType
  total_amount: string | number
  payment_method: string
  approval_status: string
  items_count?: number
  created_datetime: string
}

interface LstItem {
  id?: number
  service: number | null
  product: number | null
  item_name?: string
  quantity: number
  unit_price: string | number
  total_price?: string | number
  notes?: string | null
}

interface LstDetail extends Lst {
  comment?: string | null
  bank_reference?: string | null
  items: LstItem[]
  created_by_name?: string | null
  confirmed_by_name?: string | null
  confirmed_at?: string | null
  rejection_reason?: string | null
  is_lodged?: boolean
}

interface LstStats {
  total: number
  pending: number
  confirmed: number
  rejected: number
  total_value: number
  services_value: number
  lubricant_sales_value: number
}

interface Expense {
  id: number
  expense_number: string
  name: string
  expense_type: number | null
  expense_type_name?: string | null
  amount: string | number
  expense_date: string
  approval_status: string
  notes?: string | null
}

interface Lodgement {
  id: number
  lodgement_number: string
  expected_amount: string | number
  amount_lodged: string | number
  variance: string | number
  lodgement_date: string
  payment_method: string
  bank_name?: string | null
  deposit_slip_number?: string | null
  reference_number?: string | null
  description?: string | null
  approval_status: string
  lodged_by_name?: string | null
}

interface StockRow {
  id: number
  product: number
  product_name: string
  product_code?: string | null
  product_category?: string | null
  product_retail_selling_price?: string | number | null
  quantity_on_hand: string | number
  quantity_available: string | number
  average_cost: string | number
  minimum_level?: string | number | null
  last_received?: string | null
  last_issued?: string | null
}

interface BayInventory {
  warehouse: { id: number; name: string; code: string } | null
  warehouse_linked: boolean
  total_products: number
  total_quantity: number
  total_value: number
  low_stock_count: number
  out_of_stock_count: number
  inventory: StockRow[]
}

interface Service {
  id: number
  name: string
  base_price: string | number
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? 0))
  return Number.isFinite(n) ? n : 0
}

function results<T>(data: any): T[] {
  if (!data) return []
  if (Array.isArray(data)) return data as T[]
  if (Array.isArray(data.results)) return data.results as T[]
  return []
}

const errorMessage = (error: any, fallback: string) => {
  if (!error) return fallback
  if (error.errors && typeof error.errors === 'object') {
    const first = Object.entries(error.errors)[0]
    if (first) {
      const [field, value] = first
      const text = Array.isArray(value) ? value.join(' ') : String(value)
      if (text) return field === 'non_field_errors' ? text : `${field}: ${text}`
    }
  }
  return error.message || fallback
}

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'pos', label: 'POS' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'mobile', label: 'Mobile Payment' },
]

const LODGEMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'pos', label: 'POS' },
  { value: 'mobile_money', label: 'Mobile Money' },
]

const STATUS_BADGES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  PENDING: 'bg-amber-100 text-amber-800',
  awaiting_confirmation: 'bg-blue-100 text-blue-800',
  awaiting_review: 'bg-blue-100 text-blue-800',
  awaiting_approval: 'bg-blue-100 text-blue-800',
  confirmed: 'bg-green-100 text-green-800',
  CONFIRMED: 'bg-green-100 text-green-800',
  approved: 'bg-green-100 text-green-800',
  paid: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  REJECTED: 'bg-red-100 text-red-800',
  APPROVED: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-100 text-gray-700',
}

function StatusBadge({ status }: { status: string }) {
  const label = (status || 'unknown').toLowerCase().replace(/_/g, ' ')
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_BADGES[status] || 'bg-gray-100 text-gray-700'}`}>
      {label}
    </span>
  )
}

const paymentLabel = (value: string) =>
  [...PAYMENT_METHODS, ...LODGEMENT_METHODS].find((m) => m.value === value)?.label || value?.replace(/_/g, ' ') || '-'

const isPending = (status: string) => ['pending', 'PENDING', 'awaiting_confirmation'].includes(status)
const isConfirmed = (status: string) => ['confirmed', 'CONFIRMED'].includes(status)

const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500'

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] p-4">
      <div className={`bg-white rounded-lg shadow-xl w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-white">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body
  )
}

function EmptyState({ icon: Icon, title, hint }: { icon: any; title: string; hint?: string }) {
  return (
    <div className="text-center py-12">
      <Icon className="w-10 h-10 text-gray-300 mx-auto mb-3" />
      <p className="text-gray-700 font-medium">{title}</p>
      {hint && <p className="text-sm text-gray-500 mt-1">{hint}</p>}
    </div>
  )
}

function LoadingRow() {
  return (
    <div className="flex items-center justify-center py-12 text-gray-500">
      <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading...
    </div>
  )
}

function ErrorRow({ error }: { error: any }) {
  return (
    <div className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-md text-sm">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      {errorMessage(error, 'Failed to load data')}
    </div>
  )
}

function KpiCard({ label, value, icon: Icon, color, format = 'currency', sub }: {
  label: string
  value: number
  icon: any
  color: string
  format?: 'currency' | 'number'
  sub?: string
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-gray-600 flex items-center gap-1">
              {label} {format === 'currency' && <StatHint />}
            </p>
            <p className={`text-xl font-bold mt-1 ${color}`}>
              <StatValue value={value} format={format} />
            </p>
            {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
          </div>
          <Icon className={`w-7 h-7 shrink-0 opacity-60 ${color}`} />
        </div>
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------------------------
// Record / edit a sale or service transaction
// ---------------------------------------------------------------------------------------------

interface LineForm {
  ref: string // product id (sales) or service id (services)
  quantity: number
  unit_price: number
  notes: string
}

const emptyLine = (): LineForm => ({ ref: '', quantity: 1, unit_price: 0, notes: '' })

function TransactionFormModal({
  lubebayId,
  type,
  editing,
  stock,
  services,
  onClose,
}: {
  lubebayId: number
  type: TxnType
  editing: LstDetail | null
  stock: StockRow[]
  services: Service[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const isSale = type === 'lubricant_sales'

  // Prices come from this bay's price list (its own price where it has one, else the standard
  // price). Staff pick the item; they don't type the price - the server prices it the same way.
  const { data: priceList } = useQuery({
    queryKey: ['lubebay-price-list', String(lubebayId)],
    queryFn: () => apiClient.get(`/lubebays/${lubebayId}/price-list/`),
  })
  const listedPrice = (ref: string): number | null => {
    const rows: any[] = ((priceList as any)?.[isSale ? 'products' : 'services']) ?? []
    const row = rows.find((r) => String(r.id) === ref)
    return row ? num(row.price) : null
  }

  const [lines, setLines] = useState<LineForm[]>(() =>
    editing && editing.items.length
      ? editing.items.map((item) => ({
          ref: String((isSale ? item.product : item.service) ?? ''),
          quantity: num(item.quantity),
          unit_price: num(item.unit_price),
          notes: item.notes || '',
        }))
      : [emptyLine()]
  )
  const [paymentMethod, setPaymentMethod] = useState(editing?.payment_method || 'cash')
  const [bankReference, setBankReference] = useState(editing?.bank_reference || '')
  const [comment, setComment] = useState(editing?.comment || '')

  const total = lines.reduce((sum, l) => sum + num(l.quantity) * num(l.unit_price), 0)

  const mutation = useMutation({
    mutationFn: async () => {
      const items = lines.map((l) => ({
        ...(isSale ? { product: Number(l.ref) } : { service: Number(l.ref) }),
        quantity: Math.max(1, Math.round(num(l.quantity))),
        unit_price: num(l.unit_price),
        notes: l.notes || '',
      }))
      const body = {
        payment_method: paymentMethod,
        bank_reference: bankReference || '',
        comment: comment || '',
        items,
      }
      if (editing) return apiClient.patch(`/lubebay-service-transactions/${editing.id}/`, body)
      return apiClient.post('/lubebay-service-transactions/', { lubebay: lubebayId, transaction_type: type, ...body })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lubebay-month', lubebayId] })
      addToast({
        type: 'success',
        title: editing ? 'Transaction updated' : isSale ? 'Sale recorded' : 'Service recorded',
        message: editing ? 'Your changes were saved.' : 'It is pending confirmation.',
      })
      onClose()
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Could not save', message: errorMessage(error, 'Failed to save transaction') })
    },
  })

  const updateLine = (index: number, patch: Partial<LineForm>) =>
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)))

  const pickRef = (index: number, ref: string) => {
    let price = listedPrice(ref) ?? 0
    if (listedPrice(ref) !== null) {
      // from the bay's price list
    } else if (isSale) {
      const row = stock.find((s) => String(s.product) === ref)
      price = num(row?.product_retail_selling_price)
    } else {
      const svc = services.find((s) => String(s.id) === ref)
      price = num(svc?.base_price)
    }
    updateLine(index, { ref, unit_price: price })
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (lines.some((l) => !l.ref)) {
      addToast({ type: 'error', title: 'Incomplete', message: `Choose a ${isSale ? 'product' : 'service'} on every line.` })
      return
    }
    if (lines.some((l) => num(l.quantity) < 1)) {
      addToast({ type: 'error', title: 'Invalid line', message: 'Quantities must be at least 1.' })
      return
    }
    if (lines.some((l) => num(l.unit_price) <= 0)) {
      addToast({ type: 'error', title: 'No price set', message: 'An item has no price. Set its price in the catalogue before selling it.' })
      return
    }
    mutation.mutate()
  }

  const options = isSale
    ? stock.map((s) => ({
        value: String(s.product),
        label: `${s.product_name}${s.product_code ? ` (${s.product_code})` : ''} - ${num(s.quantity_available)} in stock`,
      }))
    : services.map((s) => ({ value: String(s.id), label: s.name }))

  return (
    <Modal
      title={`${editing ? 'Edit' : 'Record'} ${isSale ? 'product sale' : 'service'}${editing ? ` ${editing.transaction_number}` : ''}`}
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="space-y-4">
        {!editing && (
          <p className="text-xs text-gray-500">The transaction is recorded with today&apos;s date and starts as pending.</p>
        )}
        {options.length === 0 && (
          <div className="p-3 bg-amber-50 text-amber-800 text-sm rounded-md">
            {isSale
              ? 'This lube bay has no stock on record, so there is nothing to sell. Stock arrives through goods issue / stock transfer to the bay warehouse.'
              : 'No active services are set up. Add them under Lubebay Services first.'}
          </div>
        )}

        <div className="space-y-3">
          {lines.map((line, index) => (
            <div key={index} className="grid grid-cols-12 gap-2 items-end border rounded-md p-3">
              <div className="col-span-12 md:col-span-5">
                <label className="block text-xs font-medium text-gray-600 mb-1">{isSale ? 'Product' : 'Service'} *</label>
                <select className={inputClass} value={line.ref} onChange={(e) => pickRef(index, e.target.value)} required>
                  <option value="">Select...</option>
                  {options.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-4 md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Qty *</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  className={inputClass}
                  value={line.quantity}
                  onChange={(e) => updateLine(index, { quantity: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div className="col-span-8 md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Unit price</label>
                <div className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-md text-gray-700" title="From the bay's price list">
                  {line.ref ? (num(line.unit_price) > 0 ? formatCurrency(num(line.unit_price)) : <span className="text-red-600">No price set</span>) : '—'}
                </div>
              </div>
              <div className="col-span-10 md:col-span-2 text-sm text-gray-700 pb-2">
                {formatCurrency(num(line.quantity) * num(line.unit_price))}
              </div>
              <div className="col-span-2 md:col-span-1 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={lines.length === 1}
                  onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                  aria-label="Remove line"
                >
                  <Trash2 className="w-4 h-4 text-red-500" />
                </Button>
              </div>
              <div className="col-span-12">
                <input
                  className={inputClass}
                  placeholder="Line note (optional)"
                  value={line.notes}
                  onChange={(e) => updateLine(index, { notes: e.target.value })}
                />
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((prev) => [...prev, emptyLine()])}>
            <Plus className="w-4 h-4 mr-1" /> Add line
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Payment method</label>
            <select className={inputClass} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Bank reference</label>
            <input className={inputClass} value={bankReference} onChange={(e) => setBankReference(e.target.value)} placeholder="Optional" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Comment</label>
            <textarea rows={2} className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={220} />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t">
          <p className="text-lg font-semibold">Total: {formatCurrency(total)}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending || options.length === 0}>
              {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editing ? 'Save changes' : 'Record'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------------------------
// Transaction detail (lines, confirm / reject)
// ---------------------------------------------------------------------------------------------

function TransactionDetailModal({
  lubebayId,
  id,
  onClose,
  onEdit,
}: {
  lubebayId: number
  id: number
  onClose: () => void
  onEdit: (detail: LstDetail) => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')

  const { data: detail, isLoading, error } = useQuery<LstDetail>({
    queryKey: ['lubebay-month', lubebayId, 'lst-detail', id],
    queryFn: () => apiClient.get(`/lubebay-service-transactions/${id}/`),
  })

  const done = (title: string) => {
    queryClient.invalidateQueries({ queryKey: ['lubebay-month', lubebayId] })
    addToast({ type: 'success', title, message: detail?.transaction_number || '' })
    onClose()
  }

  const confirm = useMutation({
    mutationFn: () => apiClient.confirmLst(id),
    onSuccess: () => done('Transaction confirmed'),
    onError: (e: any) => addToast({ type: 'error', title: 'Could not confirm', message: errorMessage(e, 'Failed to confirm') }),
  })
  const reject = useMutation({
    mutationFn: () => apiClient.rejectLst(id, reason),
    onSuccess: () => done('Transaction rejected'),
    onError: (e: any) => addToast({ type: 'error', title: 'Could not reject', message: errorMessage(e, 'Failed to reject') }),
  })

  return (
    <Modal title={detail ? detail.transaction_number : 'Transaction'} onClose={onClose} wide>
      {isLoading ? (
        <LoadingRow />
      ) : error || !detail ? (
        <ErrorRow error={error} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div><p className="text-gray-500">Type</p><p className="font-medium">{detail.transaction_type === 'services' ? 'Services' : 'Product sale'}</p></div>
            <div><p className="text-gray-500">Date</p><p className="font-medium">{formatDateTime(detail.created_datetime)}</p></div>
            <div><p className="text-gray-500">Payment</p><p className="font-medium">{paymentLabel(detail.payment_method)}</p></div>
            <div><p className="text-gray-500">Status</p><StatusBadge status={detail.approval_status} /></div>
            {detail.bank_reference && <div><p className="text-gray-500">Bank ref.</p><p className="font-medium">{detail.bank_reference}</p></div>}
            {detail.created_by_name && <div><p className="text-gray-500">Recorded by</p><p className="font-medium">{detail.created_by_name}</p></div>}
            {detail.confirmed_by_name && <div><p className="text-gray-500">Confirmed by</p><p className="font-medium">{detail.confirmed_by_name}</p></div>}
            <div><p className="text-gray-500">Lodged</p><p className="font-medium">{detail.is_lodged ? 'Yes' : 'No'}</p></div>
          </div>
          {detail.comment && <p className="text-sm text-gray-700 bg-gray-50 p-2 rounded">{detail.comment}</p>}
          {detail.rejection_reason && <p className="text-sm text-red-700 bg-red-50 p-2 rounded">Rejected: {detail.rejection_reason}</p>}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-gray-600">
                  <th className="py-2 pr-2">Item</th>
                  <th className="py-2 pr-2 text-right">Qty</th>
                  <th className="py-2 pr-2 text-right">Unit price</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.length === 0 ? (
                  <tr><td colSpan={4} className="py-4 text-center text-gray-500">No lines on this transaction.</td></tr>
                ) : (
                  detail.items.map((item, i) => (
                    <tr key={item.id ?? i} className="border-b">
                      <td className="py-2 pr-2">{item.item_name || '-'}{item.notes ? <span className="block text-xs text-gray-500">{item.notes}</span> : null}</td>
                      <td className="py-2 pr-2 text-right">{item.quantity}</td>
                      <td className="py-2 pr-2 text-right">{formatCurrency(num(item.unit_price))}</td>
                      <td className="py-2 text-right">{formatCurrency(num(item.total_price))}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="py-2 text-right font-semibold">Total</td>
                  <td className="py-2 text-right font-semibold">{formatCurrency(num(detail.total_amount))}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {rejecting && (
            <div className="space-y-2">
              <label className="block text-sm font-medium">Rejection reason *</label>
              <textarea rows={2} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t">
            {isPending(detail.approval_status) && !rejecting && (
              <>
                {can('lubebays.change_lubebayservicetransaction') && (
                  <Button variant="outline" onClick={() => onEdit(detail)}>
                    <Pencil className="w-4 h-4 mr-1" /> Edit
                  </Button>
                )}
                {can('lubebays.approve_lst_l1') && (
                  <Button variant="outline" className="text-red-600" onClick={() => setRejecting(true)}>Reject</Button>
                )}
                {can('lubebays.approve_lst_l1') && (
                  <Button onClick={() => confirm.mutate()} disabled={confirm.isPending}>
                    {confirm.isPending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-1" />}
                    Confirm
                  </Button>
                )}
              </>
            )}
            {rejecting && (
              <>
                <Button variant="outline" onClick={() => setRejecting(false)}>Back</Button>
                <Button variant="destructive" disabled={!reason.trim() || reject.isPending} onClick={() => reject.mutate()}>
                  {reject.isPending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                  Confirm rejection
                </Button>
              </>
            )}
            {!rejecting && <Button variant="ghost" onClick={onClose}>Close</Button>}
          </div>
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------------------------
// Expense create / edit
// ---------------------------------------------------------------------------------------------

function ExpenseFormModal({
  lubebayId,
  editing,
  defaultDate,
  onClose,
}: {
  lubebayId: number
  editing: Expense | null
  defaultDate: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [form, setForm] = useState({
    name: editing?.name || '',
    expense_type: editing?.expense_type ? String(editing.expense_type) : '',
    amount: editing ? String(num(editing.amount)) : '',
    expense_date: editing?.expense_date || defaultDate,
    notes: editing?.notes || '',
  })

  const { data: typesData, isLoading: typesLoading } = useQuery({
    queryKey: ['lubebay-expense-types'],
    queryFn: () => apiClient.get('/lubebay-expense-types/', { is_active: true, size: 200 }),
  })
  const types = results<{ id: number; name: string }>(typesData)

  const mutation = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        expense_type: form.expense_type ? Number(form.expense_type) : null,
        amount: num(form.amount),
        expense_date: form.expense_date,
        notes: form.notes,
      }
      return editing
        ? apiClient.patch(`/lubebay-expenses/${editing.id}/`, body)
        : apiClient.post('/lubebay-expenses/', { lubebay: lubebayId, ...body })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lubebay-month', lubebayId] })
      addToast({ type: 'success', title: editing ? 'Expense updated' : 'Expense recorded', message: form.name })
      onClose()
    },
    onError: (e: any) => addToast({ type: 'error', title: 'Could not save expense', message: errorMessage(e, 'Failed to save expense') }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || num(form.amount) <= 0 || !form.expense_date) {
      addToast({ type: 'error', title: 'Incomplete', message: 'Description, a positive amount and a date are required.' })
      return
    }
    mutation.mutate()
  }

  return (
    <Modal title={editing ? `Edit expense ${editing.expense_number}` : 'Record expense'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="block text-sm font-medium mb-1">Description *</label>
          <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Expense type</label>
          <select className={inputClass} value={form.expense_type} onChange={(e) => setForm({ ...form, expense_type: e.target.value })}>
            <option value="">{typesLoading ? 'Loading...' : 'Select type'}</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Amount *</label>
            <input type="number" min="0.01" step="0.01" className={inputClass} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Date *</label>
            <input type="date" className={inputClass} value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} required />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Notes</label>
          <textarea rows={2} className={inputClass} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {editing ? 'Save changes' : 'Record expense'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------------------------
// Lodgement create / edit
// ---------------------------------------------------------------------------------------------

function LodgementFormModal({
  lubebayId,
  editing,
  defaultDate,
  onClose,
}: {
  lubebayId: number
  editing: Lodgement | null
  defaultDate: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [form, setForm] = useState({
    amount_lodged: editing ? String(num(editing.amount_lodged)) : '',
    lodgement_date: editing?.lodgement_date || defaultDate,
    payment_method: editing?.payment_method || 'bank_transfer',
    bank_name: editing?.bank_name || '',
    deposit_slip_number: editing?.deposit_slip_number || '',
    reference_number: editing?.reference_number || '',
    description: editing?.description || '',
  })
  const [selected, setSelected] = useState<number[]>([])

  const { data: unlodged, isLoading: unlodgedLoading, error: unlodgedError } = useQuery({
    queryKey: ['lubebay-month', lubebayId, 'unlodged'],
    queryFn: () => apiClient.getUnlodgedLsts(lubebayId),
    enabled: !editing,
  })
  const unlodgedTxns: Array<{ id: number; transaction_number: string; total_amount: string | number; payment_method: string; created_datetime: string }> =
    unlodged?.transactions || []
  const selectedTotal = unlodgedTxns.filter((t) => selected.includes(t.id)).reduce((s, t) => s + num(t.total_amount), 0)

  const toggle = (id: number) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const mutation = useMutation({
    mutationFn: () => {
      const common = {
        amount_lodged: num(form.amount_lodged),
        lodgement_date: form.lodgement_date,
        payment_method: form.payment_method,
        bank_name: form.bank_name,
        deposit_slip_number: form.deposit_slip_number,
        reference_number: form.reference_number,
        description: form.description,
      }
      if (editing) return apiClient.updateLodgement(editing.id, common)
      return apiClient.createLodgement({
        lodgement_type: 'lubebay',
        lubebay: lubebayId,
        ...common,
        lubebay_transaction_ids: selected,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lubebay-month', lubebayId] })
      addToast({ type: 'success', title: editing ? 'Lodgement updated' : 'Lodgement recorded', message: formatCurrency(num(form.amount_lodged)) })
      onClose()
    },
    onError: (e: any) => addToast({ type: 'error', title: 'Could not save lodgement', message: errorMessage(e, 'Failed to save lodgement') }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (num(form.amount_lodged) <= 0 || !form.lodgement_date) {
      addToast({ type: 'error', title: 'Incomplete', message: 'A positive amount and a lodgement date are required.' })
      return
    }
    mutation.mutate()
  }

  return (
    <Modal title={editing ? `Edit lodgement ${editing.lodgement_number}` : 'Record lodgement'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        {!editing && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium">Confirmed transactions not yet lodged</p>
              {unlodgedTxns.length > 0 && (
                <button
                  type="button"
                  className="text-xs text-primary-600 hover:underline"
                  onClick={() => setSelected(selected.length === unlodgedTxns.length ? [] : unlodgedTxns.map((t) => t.id))}
                >
                  {selected.length === unlodgedTxns.length ? 'Clear' : 'Select all'}
                </button>
              )}
            </div>
            {unlodgedLoading ? (
              <LoadingRow />
            ) : unlodgedError ? (
              <ErrorRow error={unlodgedError} />
            ) : unlodgedTxns.length === 0 ? (
              <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded">Every confirmed transaction of this bay is already lodged.</p>
            ) : (
              <div className="max-h-48 overflow-y-auto border rounded-md divide-y">
                {unlodgedTxns.map((t) => (
                  <label key={t.id} className="flex items-center gap-3 p-2 text-sm cursor-pointer hover:bg-gray-50">
                    <input type="checkbox" checked={selected.includes(t.id)} onChange={() => toggle(t.id)} />
                    <span className="flex-1">{t.transaction_number} <span className="text-gray-500">{formatDate(t.created_datetime)}</span></span>
                    <span className="font-medium">{formatCurrency(num(t.total_amount))}</span>
                  </label>
                ))}
              </div>
            )}
            {selected.length > 0 && (
              <div className="flex items-center justify-between mt-2 text-sm">
                <span>Expected: <strong>{formatCurrency(selectedTotal)}</strong></span>
                <button type="button" className="text-primary-600 hover:underline" onClick={() => setForm({ ...form, amount_lodged: String(selectedTotal) })}>
                  Use as amount lodged
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Amount lodged *</label>
            <input type="number" min="0.01" step="0.01" className={inputClass} value={form.amount_lodged} onChange={(e) => setForm({ ...form, amount_lodged: e.target.value })} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Lodgement date *</label>
            <input type="date" className={inputClass} value={form.lodgement_date} onChange={(e) => setForm({ ...form, lodgement_date: e.target.value })} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Payment method</label>
            <select className={inputClass} value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })}>
              {LODGEMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Bank</label>
            <input className={inputClass} value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Deposit slip no.</label>
            <input className={inputClass} value={form.deposit_slip_number} onChange={(e) => setForm({ ...form, deposit_slip_number: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Reference no.</label>
            <input className={inputClass} value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-1">Description</label>
            <input className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={500} />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {editing ? 'Save changes' : 'Record lodgement'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------------------------
// Bin card + stock upload
// ---------------------------------------------------------------------------------------------

function BinCardModal({ warehouseId, row, onClose }: { warehouseId: number; row: StockRow; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['bin-card', warehouseId, row.product],
    queryFn: () => apiClient.get('/stock-transactions/', { warehouse: warehouseId, product: row.product, size: 100, ordering: '-created_at' }),
  })
  const txns = results<any>(data)
  return (
    <Modal title={`Bin card - ${row.product_name}`} onClose={onClose} wide>
      {isLoading ? (
        <LoadingRow />
      ) : error ? (
        <ErrorRow error={error} />
      ) : txns.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No stock movements" hint="Movements in 2026 show here; earlier history is in the archive." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-gray-600">
                <th className="py-2 pr-2">Date</th>
                <th className="py-2 pr-2">Number</th>
                <th className="py-2 pr-2">Type</th>
                <th className="py-2 pr-2 text-right">Qty</th>
                <th className="py-2 pr-2 text-right">Before</th>
                <th className="py-2 text-right">After</th>
              </tr>
            </thead>
            <tbody>
              {txns.map((t: any) => (
                <tr key={t.id} className="border-b">
                  <td className="py-2 pr-2 whitespace-nowrap">{formatDate(t.transaction_date || t.created_at)}</td>
                  <td className="py-2 pr-2">{t.transaction_number}</td>
                  <td className="py-2 pr-2 capitalize">{String(t.transaction_type || '').replace(/_/g, ' ')}</td>
                  <td className="py-2 pr-2 text-right">{num(t.quantity)}</td>
                  <td className="py-2 pr-2 text-right">{num(t.quantity_before)}</td>
                  <td className="py-2 text-right">{num(t.quantity_after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  )
}

function StockUploadModal({ lubebayId, warehouseId, onClose }: { lubebayId: number; warehouseId: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<{ created: number; updated: number; errors: string[] } | null>(null)

  const upload = useMutation({
    mutationFn: (f: File) => apiClient.uploadWarehouseStock(f),
    onSuccess: (res) => {
      setResult(res)
      queryClient.invalidateQueries({ queryKey: ['lubebay-month', lubebayId] })
      addToast({
        type: res.errors?.length ? 'warning' : 'success',
        title: 'Stock uploaded',
        message: `${res.created} created, ${res.updated} updated${res.errors?.length ? `, ${res.errors.length} errors` : ''}`,
      })
    },
    onError: (e: any) => addToast({ type: 'error', title: 'Upload failed', message: errorMessage(e, 'Failed to upload stock data') }),
  })

  const downloadTemplate = async () => {
    try {
      const blob = await apiClient.downloadStockTemplate(warehouseId)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `stock_template_warehouse_${warehouseId}.csv`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (e: any) {
      addToast({ type: 'error', title: 'Download failed', message: errorMessage(e, 'Failed to download template') })
    }
  }

  const pickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (!f.name.match(/\.(csv|xlsx|xls)$/i)) {
      addToast({ type: 'error', title: 'Wrong file type', message: 'Choose a .csv, .xlsx or .xls file.' })
      return
    }
    setFile(f)
    setResult(null)
  }

  return (
    <Modal title="Upload stock balances" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-gray-600">
          Download the template for this bay&apos;s warehouse, fill in quantities and average costs, then upload it.
          Rows update the warehouse stock directly.
        </p>
        <Button variant="outline" onClick={downloadTemplate}>
          <Download className="w-4 h-4 mr-2" /> Download template
        </Button>
        <input type="file" accept=".csv,.xlsx,.xls" onChange={pickFile} className="block w-full text-sm" />
        {result && (
          <div className="text-sm bg-gray-50 p-3 rounded space-y-1">
            <p>{result.created} created, {result.updated} updated.</p>
            {result.errors?.length > 0 && (
              <ul className="list-disc pl-5 text-red-700 max-h-32 overflow-y-auto">
                {result.errors.map((err, i) => <li key={i}>{err}</li>)}
              </ul>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button variant="outline" onClick={onClose}>{result ? 'Close' : 'Cancel'}</Button>
          <Button disabled={!file || upload.isPending} onClick={() => file && upload.mutate(file)}>
            {upload.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
            Upload
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------------------------

export default function LubebayMonthlyDetailPage() {
  const params = useParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()

  const lubebayId = Number(params.id)
  const year = parseInt(params.year as string)
  const month = parseInt(params.month as string)
  const pad = (n: number) => String(n).padStart(2, '0')
  const startDate = `${year}-${pad(month)}-01`
  const endDate = `${year}-${pad(month)}-${pad(new Date(year, month, 0).getDate())}`
  const monthLabel = new Date(year, month - 1, 1).toLocaleString('default', { month: 'long', year: 'numeric' })
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 }
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 }
  const today = new Date().toISOString().split('T')[0]
  const defaultDate = today >= startDate && today <= endDate ? today : endDate

  const [tab, setTab] = useState<Tab>('overview')
  const [txnForm, setTxnForm] = useState<{ type: TxnType; editing: LstDetail | null } | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [expenseForm, setExpenseForm] = useState<{ editing: Expense | null } | null>(null)
  const [lodgementForm, setLodgementForm] = useState<{ editing: Lodgement | null } | null>(null)
  const [binCardRow, setBinCardRow] = useState<StockRow | null>(null)
  const [showUpload, setShowUpload] = useState(false)
  const [toDelete, setToDelete] = useState<{ kind: 'lst' | 'expense' | 'lodgement'; id: number; label: string } | null>(null)

  useEffect(() => {
    setTab('overview')
  }, [year, month])

  const key = ['lubebay-month', lubebayId]

  const { data: lubebay, isLoading: lubebayLoading, error: lubebayError } = useQuery<Lubebay>({
    queryKey: [...key, 'bay'],
    queryFn: () => apiClient.get(`/lubebays/${lubebayId}/`),
  })

  const { data: stats } = useQuery<LstStats>({
    queryKey: [...key, 'stats', year, month],
    queryFn: () => apiClient.get('/lubebay-service-transactions/stats/', { lubebay: lubebayId, year, month }),
  })

  const lstQuery = useQuery({
    queryKey: [...key, 'lsts', year, month],
    queryFn: () =>
      apiClient.get('/lubebay-service-transactions/', {
        lubebay: lubebayId,
        created_datetime__gte: `${startDate}T00:00:00`,
        created_datetime__lte: `${endDate}T23:59:59`,
        size: 200,
      }),
  })
  const lsts = results<Lst>(lstQuery.data)
  const lstCount: number = (lstQuery.data as any)?.paginator?.count ?? lsts.length
  const sales = lsts.filter((t) => t.transaction_type === 'lubricant_sales')
  const serviceTxns = lsts.filter((t) => t.transaction_type === 'services')

  const expenseQuery = useQuery({
    queryKey: [...key, 'expenses', year, month],
    queryFn: () =>
      apiClient.get('/lubebay-expenses/', {
        lubebay: lubebayId,
        expense_date__gte: startDate,
        expense_date__lte: endDate,
        size: 200,
      }),
  })
  const expenses = results<Expense>(expenseQuery.data)

  const lodgementQuery = useQuery({
    queryKey: [...key, 'lodgements', year, month],
    queryFn: () =>
      apiClient.get('/lodgements/', {
        lubebay: lubebayId,
        lodgement_date__gte: startDate,
        lodgement_date__lte: endDate,
        size: 200,
      }),
  })
  const lodgements = results<Lodgement>(lodgementQuery.data)

  const inventoryQuery = useQuery<BayInventory>({
    queryKey: [...key, 'inventory'],
    queryFn: () => apiClient.get(`/lubebays/${lubebayId}/inventory/`),
  })
  const inventory = inventoryQuery.data
  const stock = inventory?.inventory || []

  const { data: snapshotData } = useQuery({
    queryKey: [...key, 'snapshot', year, month],
    queryFn: () => apiClient.getLubebayMonthlyInventorySnapshots(lubebayId, { year, month }),
  })
  const snapshot = results<any>(snapshotData)[0] || null

  const { data: servicesData } = useQuery({
    queryKey: ['services', 'active'],
    queryFn: () => apiClient.get('/services/', { is_active: true, size: 200 }),
  })
  const services = results<Service>(servicesData)

  const deleteMutation = useMutation({
    mutationFn: (target: { kind: 'lst' | 'expense' | 'lodgement'; id: number }) => {
      if (target.kind === 'lst') return apiClient.delete(`/lubebay-service-transactions/${target.id}/`)
      if (target.kind === 'expense') return apiClient.delete(`/lubebay-expenses/${target.id}/`)
      return apiClient.deleteLodgement(target.id)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key })
      addToast({ type: 'success', title: 'Deleted', message: toDelete?.label || '' })
      setToDelete(null)
    },
    onError: (e: any) => addToast({ type: 'error', title: 'Could not delete', message: errorMessage(e, 'Failed to delete') }),
  })

  const openEdit = async (id: number) => {
    try {
      const detail: LstDetail = await apiClient.get(`/lubebay-service-transactions/${id}/`)
      setDetailId(null)
      setTxnForm({ type: detail.transaction_type, editing: detail })
    } catch (e: any) {
      addToast({ type: 'error', title: 'Could not load transaction', message: errorMessage(e, 'Failed to load transaction') })
    }
  }

  // Month figures
  const approvedExpenses = expenses
    .filter((e) => ['approved', 'APPROVED', 'paid'].includes(e.approval_status))
    .reduce((s, e) => s + num(e.amount), 0)
  const allExpenses = expenses.filter((e) => !['rejected', 'REJECTED'].includes(e.approval_status)).reduce((s, e) => s + num(e.amount), 0)
  const lodgedTotal = lodgements
    .filter((l) => !['rejected', 'cancelled'].includes(l.approval_status))
    .reduce((s, l) => s + num(l.amount_lodged), 0)
  const confirmedRevenue = num(stats?.total_value)
  const netProfit = confirmedRevenue - approvedExpenses

  const recent = useMemo(
    () => [...lsts].sort((a, b) => (a.created_datetime < b.created_datetime ? 1 : -1)).slice(0, 8),
    [lsts]
  )

  if (lubebayLoading) {
    return (
      <AppLayout>
        <LoadingRow />
      </AppLayout>
    )
  }

  if (lubebayError || !lubebay) {
    return (
      <AppLayout>
        <div className="space-y-4">
          <Button variant="ghost" size="sm" onClick={() => router.push('/channels/lubebays')}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Lubebays
          </Button>
          <ErrorRow error={lubebayError || { message: 'Lube bay not found.' }} />
        </div>
      </AppLayout>
    )
  }

  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'sales', label: 'Product Sales', count: sales.length },
    { id: 'services', label: 'Services', count: serviceTxns.length },
    { id: 'expenses', label: 'Expenses', count: expenses.length },
    { id: 'lodgements', label: 'Lodgements', count: lodgements.length },
    { id: 'stock', label: 'Stock', count: inventory?.total_products },
  ]

  const renderTxnTable = (rows: Lst[], loading: boolean, error: any, kind: TxnType) => {
    if (loading) return <LoadingRow />
    if (error) return <ErrorRow error={error} />
    if (rows.length === 0)
      return (
        <EmptyState
          icon={kind === 'services' ? Wrench : ShoppingCart}
          title={`No ${kind === 'services' ? 'services' : 'product sales'} in ${monthLabel}`}
          hint={year < 2026 ? 'Records before 2026 are in the archive.' : undefined}
        />
      )
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-gray-600">
              <th className="py-2 pr-3">Number</th>
              <th className="py-2 pr-3">Date</th>
              <th className="py-2 pr-3">Payment</th>
              <th className="py-2 pr-3 text-right">Lines</th>
              <th className="py-2 pr-3 text-right">Amount</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-b hover:bg-gray-50">
                <td className="py-2 pr-3 font-medium">{t.transaction_number}</td>
                <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(t.created_datetime)}</td>
                <td className="py-2 pr-3">{paymentLabel(t.payment_method)}</td>
                <td className="py-2 pr-3 text-right">{t.items_count ?? '-'}</td>
                <td className="py-2 pr-3 text-right font-medium">{formatCurrency(num(t.total_amount))}</td>
                <td className="py-2 pr-3"><StatusBadge status={t.approval_status} /></td>
                <td className="py-2 text-right whitespace-nowrap">
                  <Button variant="ghost" size="sm" onClick={() => setDetailId(t.id)} aria-label="View">
                    <Eye className="w-4 h-4" />
                  </Button>
                  {isPending(t.approval_status) && (
                    <>
                      {can('lubebays.change_lubebayservicetransaction') && (
                        <Button variant="ghost" size="sm" onClick={() => openEdit(t.id)} aria-label="Edit">
                          <Pencil className="w-4 h-4" />
                        </Button>
                      )}
                      {can('lubebays.delete_lubebayservicetransaction') && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setToDelete({ kind: 'lst', id: t.id, label: t.transaction_number })}
                          aria-label="Delete"
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {lstCount > lsts.length && (
          <p className="text-xs text-gray-500 mt-2">Showing the first {lsts.length} of {lstCount} transactions this month.</p>
        )}
      </div>
    )
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <Button variant="ghost" size="sm" onClick={() => router.push(`/channels/lubebays/${lubebayId}/monthly`)} aria-label="Back">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-gray-900">{lubebay.name}</h1>
                <span className="text-sm text-gray-500">{lubebay.code}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${lubebay.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  {lubebay.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 mt-1">
                {(lubebay.address || lubebay.state_name) && (
                  <span className="flex items-center gap-1"><MapPin className="w-4 h-4" />{[lubebay.address, lubebay.state_name].filter(Boolean).join(', ')}</span>
                )}
                {lubebay.manager_name && <span className="flex items-center gap-1"><User className="w-4 h-4" />{lubebay.manager_name}</span>}
                {lubebay.phone && <span className="flex items-center gap-1"><Phone className="w-4 h-4" />{lubebay.phone}</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push(`/channels/lubebays/${lubebayId}/monthly/${prev.y}/${prev.m}`)} aria-label="Previous month">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="font-semibold min-w-[140px] text-center">{monthLabel}</span>
            <Button variant="outline" size="sm" onClick={() => router.push(`/channels/lubebays/${lubebayId}/monthly/${next.y}/${next.m}`)} aria-label="Next month">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          {can('lubebays.add_lubebayservicetransaction') && (
            <Button onClick={() => setTxnForm({ type: 'lubricant_sales', editing: null })}>
              <ShoppingCart className="w-4 h-4 mr-2" /> Record sale
            </Button>
          )}
          {can('lubebays.add_lubebayservicetransaction') && (
            <Button variant="outline" onClick={() => setTxnForm({ type: 'services', editing: null })}>
              <Wrench className="w-4 h-4 mr-2" /> Record service
            </Button>
          )}
          {can('lubebays.add_lubebayexpense') && (
            <Button variant="outline" onClick={() => setExpenseForm({ editing: null })}>
              <Receipt className="w-4 h-4 mr-2" /> Record expense
            </Button>
          )}
          {can('accounts.add_lodgement') && (
            <Button variant="outline" onClick={() => setLodgementForm({ editing: null })}>
              <Landmark className="w-4 h-4 mr-2" /> Record lodgement
            </Button>
          )}
          <Link href={`/channels/lubebays/${lubebayId}/prices`}>
            <Button variant="outline">
              <Tag className="w-4 h-4 mr-2" /> Prices
            </Button>
          </Link>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <KpiCard label="Confirmed revenue" value={confirmedRevenue} icon={DollarSign} color="text-green-600" sub={`${stats?.confirmed ?? 0} confirmed, ${stats?.pending ?? 0} pending`} />
          <KpiCard label="Services" value={num(stats?.services_value)} icon={Wrench} color="text-blue-600" />
          <KpiCard label="Product sales" value={num(stats?.lubricant_sales_value)} icon={ShoppingCart} color="text-purple-600" />
          <KpiCard label="Approved expenses" value={approvedExpenses} icon={Receipt} color="text-red-600" sub={`${formatCurrency(allExpenses)} recorded`} />
          <KpiCard label="Net (confirmed)" value={netProfit} icon={TrendingUp} color={netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'} />
          <KpiCard label="Lodged" value={lodgedTotal} icon={Landmark} color="text-amber-600" sub={`${lodgements.length} lodgement(s)`} />
        </div>

        {/* Tabs */}
        <div className="border-b overflow-x-auto">
          <nav className="flex gap-1 min-w-max">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t.id ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
              >
                {t.label}
                {t.count !== undefined && <span className="ml-1 text-xs text-gray-500">({t.count})</span>}
              </button>
            ))}
          </nav>
        </div>

        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle>Latest transactions</CardTitle></CardHeader>
              <CardContent>
                {lstQuery.isLoading ? (
                  <LoadingRow />
                ) : lstQuery.error ? (
                  <ErrorRow error={lstQuery.error} />
                ) : recent.length === 0 ? (
                  <EmptyState icon={ClipboardList} title={`Nothing recorded in ${monthLabel}`} hint={year < 2026 ? 'Records before 2026 are in the archive.' : 'Record a sale or service to get started.'} />
                ) : (
                  <div className="divide-y">
                    {recent.map((t) => (
                      <button key={t.id} onClick={() => setDetailId(t.id)} className="w-full flex items-center justify-between py-2 text-left hover:bg-gray-50 px-1">
                        <div>
                          <p className="font-medium text-sm">{t.transaction_number}</p>
                          <p className="text-xs text-gray-500">{t.transaction_type === 'services' ? 'Services' : 'Product sale'} - {formatDateTime(t.created_datetime)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium text-sm">{formatCurrency(num(t.total_amount))}</p>
                          <StatusBadge status={t.approval_status} />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Month at a glance</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between"><span className="text-gray-600">Transactions</span><span className="font-medium">{stats?.total ?? 0}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Pending confirmation</span><span className="font-medium">{stats?.pending ?? 0}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Rejected</span><span className="font-medium">{stats?.rejected ?? 0}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Expenses recorded</span><span className="font-medium">{expenses.length}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Revenue not lodged (month)</span><span className="font-medium">{formatCurrency(Math.max(0, confirmedRevenue - lodgedTotal))}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Stock value</span><span className="font-medium">{formatCurrency(num(inventory?.total_value))}</span></div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Inventory closing</span>
                  {snapshot ? (
                    <Link href={`/channels/lubebays/${lubebayId}/inventory-closing/${snapshot.id}`} className="text-primary-600 hover:underline">
                      {snapshot.status_display || snapshot.status}
                    </Link>
                  ) : (
                    <span className="text-gray-500">Not started</span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'sales' && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Product sales (lubricants &amp; filters)</CardTitle>
              {can('lubebays.add_lubebayservicetransaction') && (
                <Button size="sm" onClick={() => setTxnForm({ type: 'lubricant_sales', editing: null })}><Plus className="w-4 h-4 mr-1" /> Record sale</Button>
              )}
            </CardHeader>
            <CardContent>{renderTxnTable(sales, lstQuery.isLoading, lstQuery.error, 'lubricant_sales')}</CardContent>
          </Card>
        )}

        {tab === 'services' && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Services</CardTitle>
              {can('lubebays.add_lubebayservicetransaction') && (
                <Button size="sm" onClick={() => setTxnForm({ type: 'services', editing: null })}><Plus className="w-4 h-4 mr-1" /> Record service</Button>
              )}
            </CardHeader>
            <CardContent>{renderTxnTable(serviceTxns, lstQuery.isLoading, lstQuery.error, 'services')}</CardContent>
          </Card>
        )}

        {tab === 'expenses' && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Expenses</CardTitle>
              {can('lubebays.add_lubebayexpense') && (
                <Button size="sm" onClick={() => setExpenseForm({ editing: null })}><Plus className="w-4 h-4 mr-1" /> Record expense</Button>
              )}
            </CardHeader>
            <CardContent>
              {expenseQuery.isLoading ? (
                <LoadingRow />
              ) : expenseQuery.error ? (
                <ErrorRow error={expenseQuery.error} />
              ) : expenses.length === 0 ? (
                <EmptyState icon={Receipt} title={`No expenses in ${monthLabel}`} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-600">
                        <th className="py-2 pr-3">Number</th>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Description</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3 text-right">Amount</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenses.map((e) => (
                        <tr key={e.id} className="border-b hover:bg-gray-50">
                          <td className="py-2 pr-3 font-medium">{e.expense_number}</td>
                          <td className="py-2 pr-3 whitespace-nowrap">{formatDate(e.expense_date)}</td>
                          <td className="py-2 pr-3">{e.name}</td>
                          <td className="py-2 pr-3">{e.expense_type_name || '-'}</td>
                          <td className="py-2 pr-3 text-right font-medium">{formatCurrency(num(e.amount))}</td>
                          <td className="py-2 pr-3"><StatusBadge status={e.approval_status} /></td>
                          <td className="py-2 text-right whitespace-nowrap">
                            {e.approval_status === 'pending' ? (
                              <>
                                {can('lubebays.change_lubebayexpense') && (
                                  <Button variant="ghost" size="sm" onClick={() => setExpenseForm({ editing: e })} aria-label="Edit"><Pencil className="w-4 h-4" /></Button>
                                )}
                                {can('lubebays.delete_lubebayexpense') && (
                                  <Button variant="ghost" size="sm" onClick={() => setToDelete({ kind: 'expense', id: e.id, label: e.expense_number })} aria-label="Delete">
                                    <Trash2 className="w-4 h-4 text-red-500" />
                                  </Button>
                                )}
                              </>
                            ) : (
                              <span className="text-xs text-gray-400">Locked</span>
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

        {tab === 'lodgements' && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Lodgements</CardTitle>
              {can('accounts.add_lodgement') && (
                <Button size="sm" onClick={() => setLodgementForm({ editing: null })}><Plus className="w-4 h-4 mr-1" /> Record lodgement</Button>
              )}
            </CardHeader>
            <CardContent>
              {lodgementQuery.isLoading ? (
                <LoadingRow />
              ) : lodgementQuery.error ? (
                <ErrorRow error={lodgementQuery.error} />
              ) : lodgements.length === 0 ? (
                <EmptyState icon={Landmark} title={`No lodgements in ${monthLabel}`} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-600">
                        <th className="py-2 pr-3">Number</th>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Method / bank</th>
                        <th className="py-2 pr-3 text-right">Expected</th>
                        <th className="py-2 pr-3 text-right">Lodged</th>
                        <th className="py-2 pr-3 text-right">Variance</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lodgements.map((l) => (
                        <tr key={l.id} className="border-b hover:bg-gray-50">
                          <td className="py-2 pr-3 font-medium">{l.lodgement_number}</td>
                          <td className="py-2 pr-3 whitespace-nowrap">{formatDate(l.lodgement_date)}</td>
                          <td className="py-2 pr-3">{paymentLabel(l.payment_method)}{l.bank_name ? ` - ${l.bank_name}` : ''}</td>
                          <td className="py-2 pr-3 text-right">{formatCurrency(num(l.expected_amount))}</td>
                          <td className="py-2 pr-3 text-right font-medium">{formatCurrency(num(l.amount_lodged))}</td>
                          <td className={`py-2 pr-3 text-right ${num(l.variance) < 0 ? 'text-red-600' : ''}`}>{formatCurrency(num(l.variance))}</td>
                          <td className="py-2 pr-3"><StatusBadge status={l.approval_status} /></td>
                          <td className="py-2 text-right whitespace-nowrap">
                            {l.approval_status === 'pending' ? (
                              <>
                                {can('accounts.change_lodgement') && (
                                  <Button variant="ghost" size="sm" onClick={() => setLodgementForm({ editing: l })} aria-label="Edit"><Pencil className="w-4 h-4" /></Button>
                                )}
                                {can('accounts.delete_lodgement') && (
                                  <Button variant="ghost" size="sm" onClick={() => setToDelete({ kind: 'lodgement', id: l.id, label: l.lodgement_number })} aria-label="Delete">
                                    <Trash2 className="w-4 h-4 text-red-500" />
                                  </Button>
                                )}
                              </>
                            ) : (
                              <span className="text-xs text-gray-400">Locked</span>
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

        {tab === 'stock' && (
          <div className="space-y-4">
            <Card>
              <CardContent className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <p className="text-sm text-gray-600">Stock warehouse</p>
                  {inventory?.warehouse ? (
                    <p className="font-semibold">
                      {inventory.warehouse.name} ({inventory.warehouse.code})
                      {!inventory.warehouse_linked && (
                        <span className="ml-2 text-xs font-normal text-amber-700 bg-amber-50 px-2 py-0.5 rounded">matched by bay code - not linked on the bay record</span>
                      )}
                    </p>
                  ) : (
                    <p className="font-semibold text-amber-700">No warehouse linked to this lube bay</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1">Current stock on hand (not month-specific).</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {snapshot ? (
                    <Link href={`/channels/lubebays/${lubebayId}/inventory-closing/${snapshot.id}`}>
                      <Button variant="outline" size="sm"><ClipboardList className="w-4 h-4 mr-1" /> {monthLabel} closing: {snapshot.status_display || snapshot.status}</Button>
                    </Link>
                  ) : (
                    <Link href={`/channels/lubebays/${lubebayId}/inventory-closing`}>
                      <Button variant="outline" size="sm"><ClipboardList className="w-4 h-4 mr-1" /> Month-end closing</Button>
                    </Link>
                  )}
                  {inventory?.warehouse && can('inventory.upload_stock_warehouseinventory') && (
                    <Button variant="outline" size="sm" onClick={() => setShowUpload(true)}><Upload className="w-4 h-4 mr-1" /> Upload stock</Button>
                  )}
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard label="Products" value={num(inventory?.total_products)} icon={Package} color="text-blue-600" format="number" />
              <KpiCard label="Stock value" value={num(inventory?.total_value)} icon={DollarSign} color="text-green-600" />
              <KpiCard label="Low stock" value={num(inventory?.low_stock_count)} icon={AlertTriangle} color="text-amber-600" format="number" />
              <KpiCard label="Out of stock" value={num(inventory?.out_of_stock_count)} icon={X} color="text-red-600" format="number" />
            </div>

            <Card>
              <CardContent className="p-4">
                {inventoryQuery.isLoading ? (
                  <LoadingRow />
                ) : inventoryQuery.error ? (
                  <ErrorRow error={inventoryQuery.error} />
                ) : stock.length === 0 ? (
                  <EmptyState
                    icon={Package}
                    title={inventory?.warehouse ? 'No stock on record' : 'No stock warehouse'}
                    hint={inventory?.warehouse ? 'Stock arrives through goods issue / stock transfers into this warehouse.' : 'Link a warehouse to this lube bay to track its stock.'}
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-gray-600">
                          <th className="py-2 pr-3">Product</th>
                          <th className="py-2 pr-3">Category</th>
                          <th className="py-2 pr-3 text-right">On hand</th>
                          <th className="py-2 pr-3 text-right">Available</th>
                          <th className="py-2 pr-3 text-right">Avg cost</th>
                          <th className="py-2 pr-3 text-right">Value</th>
                          <th className="py-2 text-right">Bin card</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stock.map((row) => {
                          const onHand = num(row.quantity_on_hand)
                          const low = row.minimum_level != null && onHand <= num(row.minimum_level)
                          return (
                            <tr key={row.id} className="border-b hover:bg-gray-50">
                              <td className="py-2 pr-3">
                                <p className="font-medium">{row.product_name}</p>
                                {row.product_code && <p className="text-xs text-gray-500">{row.product_code}</p>}
                              </td>
                              <td className="py-2 pr-3 capitalize">{(row.product_category || '-').replace(/_/g, ' ')}</td>
                              <td className={`py-2 pr-3 text-right font-medium ${onHand <= 0 ? 'text-red-600' : low ? 'text-amber-600' : ''}`}>{onHand}</td>
                              <td className="py-2 pr-3 text-right">{num(row.quantity_available)}</td>
                              <td className="py-2 pr-3 text-right">{formatCurrency(num(row.average_cost))}</td>
                              <td className="py-2 pr-3 text-right">{formatCurrency(onHand * num(row.average_cost))}</td>
                              <td className="py-2 text-right">
                                <Button variant="ghost" size="sm" onClick={() => setBinCardRow(row)} aria-label="Bin card"><Eye className="w-4 h-4" /></Button>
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
          </div>
        )}
      </div>

      {txnForm && (
        <TransactionFormModal
          lubebayId={lubebayId}
          type={txnForm.type}
          editing={txnForm.editing}
          stock={stock}
          services={services}
          onClose={() => setTxnForm(null)}
        />
      )}
      {detailId !== null && (
        <TransactionDetailModal
          lubebayId={lubebayId}
          id={detailId}
          onClose={() => setDetailId(null)}
          onEdit={(detail) => {
            setDetailId(null)
            setTxnForm({ type: detail.transaction_type, editing: detail })
          }}
        />
      )}
      {expenseForm && (
        <ExpenseFormModal lubebayId={lubebayId} editing={expenseForm.editing} defaultDate={defaultDate} onClose={() => setExpenseForm(null)} />
      )}
      {lodgementForm && (
        <LodgementFormModal lubebayId={lubebayId} editing={lodgementForm.editing} defaultDate={defaultDate} onClose={() => setLodgementForm(null)} />
      )}
      {binCardRow && inventory?.warehouse && (
        <BinCardModal warehouseId={inventory.warehouse.id} row={binCardRow} onClose={() => setBinCardRow(null)} />
      )}
      {showUpload && inventory?.warehouse && (
        <StockUploadModal lubebayId={lubebayId} warehouseId={inventory.warehouse.id} onClose={() => setShowUpload(false)} />
      )}
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
        title="Delete record"
        message={`Delete ${toDelete?.label}? This cannot be undone.`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </AppLayout>
  )
}
