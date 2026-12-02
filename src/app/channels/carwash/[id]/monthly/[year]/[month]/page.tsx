'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Droplets,
  Eye,
  Landmark,
  Loader2,
  Lock,
  Package,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'

// ---------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------

interface CarWash {
  id: number
  name: string
  code: string
  address?: string | null
  state_name?: string | null
  manager_name?: string | null
  phone?: string | null
  is_active: boolean
  warehouse: number | null
  warehouse_name?: string | null
  warehouse_code?: string | null
}

interface CarWashStats {
  period_transactions?: number
  period_revenue?: number
  period_expenses?: number
  current_balance: number
}

interface CwstStats {
  total: number
  pending: number
  awaiting_confirmation: number
  confirmed: number
  rejected: number
  total_value: number
}

interface CarWashServiceType {
  id: number
  car_wash: number | null
  name: string
  description?: string | null
  default_price: string
  is_active: boolean
}

interface ServiceTransactionRow {
  id: number
  transaction_number: string
  total_amount: string
  payment_method: string
  approval_status: string
  items_count: number
  created_datetime: string
}

interface ServiceTransactionDetail extends ServiceTransactionRow {
  comment?: string | null
  bank_reference?: string | null
  rejection_reason?: string | null
  confirmed_by_name?: string | null
  confirmed_at?: string | null
  created_by_name?: string | null
  is_lodged?: boolean
  items: Array<{
    id: number
    service: number
    service_name: string
    quantity: number
    unit_price: string
    total_price: string
    notes?: string | null
  }>
}

interface Expense {
  id: number
  expense_number: string
  name: string
  expense_type?: string | null
  amount: string
  expense_date: string
  notes?: string | null
  approval_status: 'pending' | 'approved' | 'rejected'
  approved_by_name?: string | null
  rejection_reason?: string | null
}

interface Lodgement {
  id: number
  lodgement_number: string
  amount_lodged: string
  expected_amount: string
  variance: string
  lodgement_date: string
  payment_method: string
  bank_name?: string | null
  deposit_slip_number?: string | null
  description?: string | null
  approval_status: string
  lodged_by_name?: string | null
}

interface InventoryResponse {
  warehouse: { id: number; name: string; code: string } | null
  total_products: number
  total_quantity: number
  total_value: number
  low_stock_count: number
  out_of_stock_count: number
  inventory: Array<{
    id: number
    product: number
    product_name: string
    product_code: string
    quantity_on_hand: string
    average_cost: string
    minimum_level?: string | null
  }>
}

interface SnapshotItem {
  id: number
  product_name: string
  product_code: string
  opening_quantity: string
  receipts_quantity: string
  sales_quantity: string
  adjustments_quantity: string
  system_closing_quantity: string
  physical_count_quantity: string | null
  variance_quantity: string
  is_balanced: boolean
}

interface Snapshot {
  id: number
  snapshot_number: string
  status: string
  status_display: string
  is_balanced: boolean
  total_products_count: number
  products_with_variance: number
  total_opening_value: string
  total_closing_value: string
  total_variance_value: string
  closed_at?: string | null
  closed_by_name?: string | null
  items?: SnapshotItem[]
  balance_summary?: { can_close: boolean; balanced_items: number; unbalanced_items: number }
}

type Tab = 'services' | 'expenses' | 'lodgements' | 'stock'

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'pos', label: 'POS' },
  { value: 'mobile', label: 'Mobile Payment' },
]

const LODGEMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cash', label: 'Cash Deposit' },
  { value: 'pos', label: 'POS' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'mobile_money', label: 'Mobile Money' },
]

const EXPENSE_TYPES = ['Salary', 'Fuel', 'Repairs', 'Supplies', 'Utilities', 'Water', 'Electricity', 'Other']

const STATUS_BADGES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  awaiting_confirmation: 'bg-blue-100 text-blue-800',
  awaiting_approval: 'bg-blue-100 text-blue-800',
  confirmed: 'bg-green-100 text-green-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-700',
  draft: 'bg-gray-100 text-gray-700',
  in_progress: 'bg-blue-100 text-blue-800',
  reconciling: 'bg-amber-100 text-amber-800',
  balanced: 'bg-green-100 text-green-800',
  closed: 'bg-gray-800 text-white',
}

const PAGE_SIZE = 20

const results = <T,>(data: any): T[] => (Array.isArray(data) ? data : data?.results ?? [])
const paginator = (data: any) => ({
  count: data?.paginator?.count ?? data?.count ?? results(data).length,
  totalPages: data?.paginator?.total_pages ?? 1,
})
const num = (v: unknown) => Number(v) || 0
const label = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const errorText = (e: any, fallback: string) => {
  if (e?.errors && typeof e.errors === 'object') {
    const first = Object.values(e.errors)[0]
    if (Array.isArray(first) && first.length) return String(first[0])
  }
  return e?.message && e.message !== 'An error occurred' ? e.message : fallback
}
const todayIso = () => new Date().toISOString().split('T')[0]

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGES[status] || 'bg-gray-100 text-gray-700'}`}>
      {label(status)}
    </span>
  )
}

function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  wide?: boolean
}) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
      <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto rounded-lg bg-white shadow-xl`}>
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

const inputCls = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500'

function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-10 text-center text-sm text-gray-500">{text}</td>
    </tr>
  )
}

function LoadingRow({ colSpan }: { colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-10 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-gray-400" />
      </td>
    </tr>
  )
}

function ErrorRow({ colSpan, error }: { colSpan: number; error: any }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-10 text-center text-sm text-red-600">
        {errorText(error, 'Failed to load data')}
      </td>
    </tr>
  )
}

// ---------------------------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------------------------

type ItemLine = { service: string; quantity: number; unit_price: number; notes: string }
const blankLine = (): ItemLine => ({ service: '', quantity: 1, unit_price: 0, notes: '' })

export default function CarWashMonthlyDetailPage() {
  const params = useParams()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()

  const carWashId = Number(params.id)
  const year = parseInt(params.year as string)
  const month = parseInt(params.month as string)
  const validPeriod = Number.isFinite(year) && month >= 1 && month <= 12

  const mm = String(month).padStart(2, '0')
  const startDate = `${year}-${mm}-01`
  const endDate = `${year}-${mm}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`
  const monthLabel = validPeriod ? `${MONTHS[month - 1]} ${year}` : 'Invalid month'
  const now = new Date()
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() + 1 === month
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 }
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 }
  const isFuture = new Date(year, month - 1, 1) > now

  const [tab, setTab] = useState<Tab>('services')
  const [txnPage, setTxnPage] = useState(1)
  const [txnStatus, setTxnStatus] = useState('all')
  const [expensePage, setExpensePage] = useState(1)

  // modals
  const [serviceForm, setServiceForm] = useState<null | {
    id?: number
    payment_method: string
    bank_reference: string
    comment: string
    items: ItemLine[]
  }>(null)
  const [viewTxnId, setViewTxnId] = useState<number | null>(null)
  const [rejectTarget, setRejectTarget] = useState<null | { kind: 'txn' | 'expense'; id: number; number: string }>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<null | { kind: 'txn' | 'expense' | 'lodgement'; id: number; number: string }>(null)
  const [expenseForm, setExpenseForm] = useState<null | {
    id?: number
    name: string
    expense_type: string
    amount: string
    expense_date: string
    notes: string
  }>(null)
  const [lodgementForm, setLodgementForm] = useState<null | {
    id?: number
    amount_lodged: string
    lodgement_date: string
    payment_method: string
    bank_name: string
    deposit_slip_number: string
    description: string
  }>(null)
  const [counts, setCounts] = useState<Record<number, string>>({})
  const [closeNotes, setCloseNotes] = useState('')
  const [showCloseDialog, setShowCloseDialog] = useState(false)

  const defaultEntryDate = isCurrentMonth ? todayIso() : endDate

  // ----- queries -----------------------------------------------------------------------------

  const carWashQuery = useQuery<CarWash>({
    queryKey: ['carwash', carWashId],
    queryFn: () => apiClient.get(`/carwashes/${carWashId}/`),
    enabled: !!carWashId,
  })
  const carWash = carWashQuery.data

  const statsQuery = useQuery<CarWashStats>({
    queryKey: ['carwash', carWashId, 'stats', year, month],
    queryFn: () => apiClient.get(`/carwashes/${carWashId}/stats/`, { year, month }),
    enabled: !!carWashId && validPeriod,
  })

  const cwstStatsQuery = useQuery<CwstStats>({
    queryKey: ['carwash', carWashId, 'cwst-stats', year, month],
    queryFn: () => apiClient.get('/carwash-service-transactions/stats/', { car_wash: carWashId, year, month }),
    enabled: !!carWashId && validPeriod,
  })

  const catalogueQuery = useQuery({
    queryKey: ['carwash', carWashId, 'services-catalogue'],
    queryFn: () => apiClient.get('/carwash-services/', { is_active: true, size: 200 }),
    enabled: !!carWashId,
  })
  const catalogue = results<CarWashServiceType>(catalogueQuery.data).filter(
    (s) => s.car_wash === null || s.car_wash === carWashId
  )

  const txnQuery = useQuery({
    queryKey: ['carwash', carWashId, 'cwst', year, month, txnPage, txnStatus],
    queryFn: () =>
      apiClient.get('/carwash-service-transactions/', {
        car_wash: carWashId,
        created_datetime__gte: `${startDate}T00:00:00`,
        created_datetime__lte: `${endDate}T23:59:59`,
        page: txnPage,
        size: PAGE_SIZE,
        ...(txnStatus !== 'all' ? { approval_status: txnStatus } : {}),
      }),
    enabled: !!carWashId && validPeriod,
  })
  const transactions = results<ServiceTransactionRow>(txnQuery.data)
  const txnPaging = paginator(txnQuery.data)

  const txnDetailQuery = useQuery<ServiceTransactionDetail>({
    queryKey: ['carwash', 'cwst-detail', viewTxnId],
    queryFn: () => apiClient.get(`/carwash-service-transactions/${viewTxnId}/`),
    enabled: !!viewTxnId,
  })

  const expensesQuery = useQuery({
    queryKey: ['carwash', carWashId, 'expenses', year, month, expensePage],
    queryFn: () =>
      apiClient.get('/carwash-expenses/', {
        car_wash: carWashId,
        expense_date__gte: startDate,
        expense_date__lte: endDate,
        page: expensePage,
        size: PAGE_SIZE,
      }),
    enabled: !!carWashId && validPeriod,
  })
  const expenses = results<Expense>(expensesQuery.data)
  const expensePaging = paginator(expensesQuery.data)

  const lodgementsQuery = useQuery({
    queryKey: ['carwash', carWashId, 'lodgements', year, month],
    queryFn: () =>
      apiClient.get('/lodgements/', {
        carwash: carWashId,
        lodgement_type: 'carwash',
        lodgement_date__gte: startDate,
        lodgement_date__lte: endDate,
        size: 100,
      }),
    enabled: !!carWashId && validPeriod,
  })
  const lodgements = results<Lodgement>(lodgementsQuery.data)
  const lodgedTotal = lodgements
    .filter((l) => !['rejected', 'cancelled'].includes(l.approval_status))
    .reduce((sum, l) => sum + num(l.amount_lodged), 0)

  const inventoryQuery = useQuery<InventoryResponse>({
    queryKey: ['carwash', carWashId, 'inventory'],
    queryFn: () => apiClient.get(`/carwashes/${carWashId}/inventory/`),
    enabled: !!carWashId && tab === 'stock',
  })

  const snapshotListQuery = useQuery({
    queryKey: ['carwash', carWashId, 'snapshots', year, month],
    queryFn: () => apiClient.get('/carwash-monthly-inventory-snapshots/', { carwash: carWashId, year, month }),
    enabled: !!carWashId && validPeriod && tab === 'stock',
  })
  const snapshotId = results<Snapshot>(snapshotListQuery.data)[0]?.id

  const snapshotQuery = useQuery<Snapshot>({
    queryKey: ['carwash', 'snapshot', snapshotId],
    queryFn: () => apiClient.get(`/carwash-monthly-inventory-snapshots/${snapshotId}/`),
    enabled: !!snapshotId,
  })
  const snapshot = snapshotQuery.data

  // ----- mutations ---------------------------------------------------------------------------

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['carwash'] })
  const fail = (title: string) => (e: any) => addToast({ type: 'error', title, message: errorText(e, title) })

  const saveTxn = useMutation({
    mutationFn: (form: NonNullable<typeof serviceForm>) => {
      const body = {
        payment_method: form.payment_method,
        bank_reference: form.bank_reference || null,
        comment: form.comment || null,
        items: form.items.map((i) => ({
          service: Number(i.service),
          quantity: i.quantity,
          unit_price: i.unit_price,
          notes: i.notes || null,
        })),
      }
      return form.id
        ? apiClient.patch(`/carwash-service-transactions/${form.id}/`, body)
        : apiClient.post('/carwash-service-transactions/', { ...body, car_wash: carWashId })
    },
    onSuccess: (_d, form) => {
      invalidate()
      setServiceForm(null)
      addToast({ type: 'success', title: form.id ? 'Transaction updated' : 'Service recorded' })
    },
    onError: fail('Could not save the transaction'),
  })

  const confirmTxn = useMutation({
    mutationFn: (id: number) => apiClient.post(`/carwash-service-transactions/${id}/confirm/`, {}),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Transaction confirmed' })
    },
    onError: fail('Could not confirm the transaction'),
  })

  const rejectMutation = useMutation({
    mutationFn: ({ kind, id, reason }: { kind: 'txn' | 'expense'; id: number; reason: string }) =>
      apiClient.post(
        kind === 'txn' ? `/carwash-service-transactions/${id}/reject/` : `/carwash-expenses/${id}/reject/`,
        { reason }
      ),
    onSuccess: () => {
      invalidate()
      setRejectTarget(null)
      setRejectReason('')
      addToast({ type: 'success', title: 'Rejected' })
    },
    onError: fail('Could not reject'),
  })

  const deleteMutation = useMutation({
    mutationFn: ({ kind, id }: { kind: 'txn' | 'expense' | 'lodgement'; id: number }) =>
      apiClient.delete(
        kind === 'txn'
          ? `/carwash-service-transactions/${id}/`
          : kind === 'expense'
            ? `/carwash-expenses/${id}/`
            : `/lodgements/${id}/`
      ),
    onSuccess: () => {
      invalidate()
      setDeleteTarget(null)
      addToast({ type: 'success', title: 'Deleted' })
    },
    onError: fail('Could not delete'),
  })

  const saveExpense = useMutation({
    mutationFn: (form: NonNullable<typeof expenseForm>) => {
      const body = {
        name: form.name,
        expense_type: form.expense_type || null,
        amount: form.amount,
        expense_date: form.expense_date,
        notes: form.notes || null,
      }
      return form.id
        ? apiClient.patch(`/carwash-expenses/${form.id}/`, body)
        : apiClient.post('/carwash-expenses/', { ...body, car_wash: carWashId })
    },
    onSuccess: (_d, form) => {
      invalidate()
      setExpenseForm(null)
      addToast({ type: 'success', title: form.id ? 'Expense updated' : 'Expense recorded' })
    },
    onError: fail('Could not save the expense'),
  })

  const approveExpense = useMutation({
    mutationFn: (id: number) => apiClient.post(`/carwash-expenses/${id}/approve/`, {}),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Expense approved' })
    },
    onError: fail('Could not approve the expense'),
  })

  const saveLodgement = useMutation({
    mutationFn: (form: NonNullable<typeof lodgementForm>) => {
      const body = {
        amount_lodged: form.amount_lodged,
        lodgement_date: form.lodgement_date,
        payment_method: form.payment_method,
        bank_name: form.bank_name || null,
        deposit_slip_number: form.deposit_slip_number || null,
        description: form.description || null,
      }
      return form.id
        ? apiClient.patch(`/lodgements/${form.id}/`, body)
        : apiClient.post('/lodgements/', { ...body, lodgement_type: 'carwash', carwash: carWashId })
    },
    onSuccess: (_d, form) => {
      invalidate()
      setLodgementForm(null)
      addToast({ type: 'success', title: form.id ? 'Lodgement updated' : 'Lodgement recorded' })
    },
    onError: fail('Could not save the lodgement'),
  })

  const initiateClosing = useMutation({
    mutationFn: () =>
      apiClient.post('/carwash-monthly-inventory-snapshots/initiate-closing/', { carwash: carWashId, year, month }),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Month-end closing started', message: 'Enter the physical counts below.' })
    },
    onError: fail('Could not start month-end closing'),
  })

  const saveCounts = useMutation({
    mutationFn: () =>
      apiClient.patch(`/carwash-monthly-inventory-snapshots/${snapshotId}/update-physical-counts/`, {
        items: Object.entries(counts)
          .filter(([, v]) => v !== '')
          .map(([id, v]) => ({ id: Number(id), physical_count_quantity: Number(v) })),
      }),
    onSuccess: () => {
      invalidate()
      setCounts({})
      addToast({ type: 'success', title: 'Physical counts saved' })
    },
    onError: fail('Could not save the counts'),
  })

  const closePeriod = useMutation({
    mutationFn: () =>
      apiClient.post(`/carwash-monthly-inventory-snapshots/${snapshotId}/close-period/`, { closing_notes: closeNotes }),
    onSuccess: () => {
      invalidate()
      setShowCloseDialog(false)
      setCloseNotes('')
      addToast({ type: 'success', title: `${monthLabel} stock closed` })
    },
    onError: fail('Could not close the period'),
  })

  // ----- derived -----------------------------------------------------------------------------

  const revenue = num(statsQuery.data?.period_revenue)
  const expenseTotal = num(statsQuery.data?.period_expenses)
  const formTotal = useMemo(
    () => (serviceForm ? serviceForm.items.reduce((s, i) => s + i.quantity * i.unit_price, 0) : 0),
    [serviceForm]
  )

  const openEditTxn = async (id: number) => {
    try {
      const d: ServiceTransactionDetail = await apiClient.get(`/carwash-service-transactions/${id}/`)
      setServiceForm({
        id,
        payment_method: d.payment_method,
        bank_reference: d.bank_reference || '',
        comment: d.comment || '',
        items: d.items.length
          ? d.items.map((i) => ({
              service: String(i.service),
              quantity: i.quantity,
              unit_price: num(i.unit_price),
              notes: i.notes || '',
            }))
          : [blankLine()],
      })
    } catch (e) {
      fail('Could not load the transaction')(e)
    }
  }

  const submitServiceForm = (e: React.FormEvent) => {
    e.preventDefault()
    if (!serviceForm) return
    if (serviceForm.items.some((i) => !i.service || i.quantity < 1)) {
      addToast({ type: 'warning', title: 'Choose a service and a quantity for every line' })
      return
    }
    saveTxn.mutate(serviceForm)
  }

  // ----- render ------------------------------------------------------------------------------

  if (!validPeriod) {
    return (
      <AppLayout>
        <Card>
          <CardContent className="p-8 text-center text-gray-600">
            That month does not exist.{' '}
            <Link href={`/channels/carwash/${carWashId}/monthly`} className="text-primary-600 underline">
              Pick a month
            </Link>
          </CardContent>
        </Card>
      </AppLayout>
    )
  }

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
    { label: 'Revenue (confirmed)', value: revenue, icon: TrendingUp, color: 'text-green-600', money: true },
    { label: 'Transactions', value: num(cwstStatsQuery.data?.total), icon: ClipboardList, color: 'text-blue-600', money: false, hint: `${num(cwstStatsQuery.data?.pending) + num(cwstStatsQuery.data?.awaiting_confirmation)} awaiting confirmation` },
    { label: 'Expenses (approved)', value: expenseTotal, icon: Receipt, color: 'text-red-600', money: true },
    { label: 'Net', value: revenue - expenseTotal, icon: Wallet, color: revenue - expenseTotal >= 0 ? 'text-green-600' : 'text-red-600', money: true },
    { label: 'Lodged', value: lodgedTotal, icon: Landmark, color: 'text-purple-600', money: true },
  ]

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
              <Link href="/channels/carwash" className="hover:text-gray-900">Car Washes</Link>
              <span>/</span>
              <Link href={`/channels/carwash/${carWashId}`} className="hover:text-gray-900">{carWash.name}</Link>
              <span>/</span>
              <Link href={`/channels/carwash/${carWashId}/monthly`} className="hover:text-gray-900">Monthly</Link>
            </div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
              <Droplets className="h-6 w-6 text-primary-600" />
              {carWash.name} - {monthLabel}
            </h1>
            <p className="text-sm text-gray-500">
              {carWash.code}
              {carWash.address ? ` · ${carWash.address}` : ''}
              {carWash.manager_name ? ` · Manager: ${carWash.manager_name}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/channels/carwash/${carWashId}/monthly`}>
              <Button variant="ghost" size="sm"><ArrowLeft className="mr-1 h-4 w-4" />Months</Button>
            </Link>
            <Link href={`/channels/carwash/${carWashId}/monthly/${prev.y}/${prev.m}`}>
              <Button variant="outline" size="sm"><ChevronLeft className="mr-1 h-4 w-4" />{MONTHS[prev.m - 1].slice(0, 3)}</Button>
            </Link>
            <Link href={`/channels/carwash/${carWashId}/monthly/${next.y}/${next.m}`}>
              <Button variant="outline" size="sm">{MONTHS[next.m - 1].slice(0, 3)}<ChevronRight className="ml-1 h-4 w-4" /></Button>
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
                    <p className="flex items-center gap-1 text-xs font-medium text-gray-500">
                      {k.label} <StatHint />
                    </p>
                    <p className={`mt-1 text-xl font-bold ${k.color}`}>
                      {statsQuery.isLoading || cwstStatsQuery.isLoading ? (
                        <Loader2 className="h-5 w-5 animate-spin text-gray-300" />
                      ) : (
                        <StatValue value={k.value} format={k.money ? 'currency' : 'number'} />
                      )}
                    </p>
                    {k.hint && <p className="mt-0.5 text-xs text-gray-500">{k.hint}</p>}
                  </div>
                  <k.icon className={`h-6 w-6 shrink-0 ${k.color} opacity-60`} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        {statsQuery.error && (
          <p className="text-sm text-red-600">{errorText(statsQuery.error, 'Could not load the month figures.')}</p>
        )}

        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b">
          {([
            ['services', 'Service Transactions'],
            ['expenses', 'Expenses'],
            ['lodgements', 'Lodgements'],
            ['stock', 'Stock & Closing'],
          ] as Array<[Tab, string]>).map(([key, text]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium ${
                tab === key ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              {text}
            </button>
          ))}
        </div>

        {/* ---------------- Service transactions ---------------- */}
        {tab === 'services' && (
          <Card>
            <CardContent className="p-4">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <select
                  className={`${inputCls} sm:w-56`}
                  value={txnStatus}
                  onChange={(e) => { setTxnStatus(e.target.value); setTxnPage(1) }}
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="awaiting_confirmation">Awaiting confirmation</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="rejected">Rejected</option>
                </select>
                {can('carwash.add_carwashservicetransaction') && (
                  <Button
                    onClick={() =>
                      setServiceForm({ payment_method: 'cash', bank_reference: '', comment: '', items: [blankLine()] })
                    }
                    disabled={isFuture}
                  >
                    <Plus className="mr-2 h-4 w-4" />Record Service
                  </Button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-50 text-left text-gray-600">
                      <th className="px-3 py-2">Number</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2 text-center">Lines</th>
                      <th className="px-3 py-2">Payment</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {txnQuery.isLoading ? (
                      <LoadingRow colSpan={7} />
                    ) : txnQuery.error ? (
                      <ErrorRow colSpan={7} error={txnQuery.error} />
                    ) : transactions.length === 0 ? (
                      <EmptyRow colSpan={7} text={`No service transactions recorded for ${monthLabel}.`} />
                    ) : (
                      transactions.map((t) => {
                        const open = ['pending', 'awaiting_confirmation'].includes(t.approval_status)
                        return (
                          <tr key={t.id} className="hover:bg-gray-50">
                            <td className="px-3 py-2 font-medium">{t.transaction_number}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(t.created_datetime)}</td>
                            <td className="px-3 py-2 text-center">{t.items_count}</td>
                            <td className="px-3 py-2">{label(t.payment_method)}</td>
                            <td className="px-3 py-2 text-right font-medium">{formatCurrency(num(t.total_amount))}</td>
                            <td className="px-3 py-2"><StatusBadge status={t.approval_status} /></td>
                            <td className="px-3 py-2">
                              <div className="flex justify-end gap-1">
                                <button className="p-1 text-blue-600 hover:text-blue-800" title="View" onClick={() => setViewTxnId(t.id)}>
                                  <Eye className="h-4 w-4" />
                                </button>
                                {open && (
                                  <>
                                    {can('carwash.approve_cwst_l1') && (
                                      <button
                                        className="p-1 text-green-600 hover:text-green-800 disabled:opacity-40"
                                        title="Confirm"
                                        disabled={confirmTxn.isPending}
                                        onClick={() => confirmTxn.mutate(t.id)}
                                      >
                                        <Check className="h-4 w-4" />
                                      </button>
                                    )}
                                    {can('carwash.approve_cwst_l1') && (
                                      <button className="p-1 text-amber-600 hover:text-amber-800" title="Reject"
                                        onClick={() => setRejectTarget({ kind: 'txn', id: t.id, number: t.transaction_number })}>
                                        <Ban className="h-4 w-4" />
                                      </button>
                                    )}
                                    {can('carwash.change_carwashservicetransaction') && (
                                      <button className="p-1 text-gray-600 hover:text-gray-900" title="Edit" onClick={() => openEditTxn(t.id)}>
                                        <Pencil className="h-4 w-4" />
                                      </button>
                                    )}
                                  </>
                                )}
                                {(open || t.approval_status === 'rejected') && can('carwash.delete_carwashservicetransaction') && (
                                  <button className="p-1 text-red-600 hover:text-red-800" title="Delete"
                                    onClick={() => setDeleteTarget({ kind: 'txn', id: t.id, number: t.transaction_number })}>
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {txnPaging.totalPages > 1 && (
                <Pagination
                  className="mt-4"
                  currentPage={txnPage}
                  totalPages={txnPaging.totalPages}
                  totalCount={txnPaging.count}
                  pageSize={PAGE_SIZE}
                  onPageChange={setTxnPage}
                />
              )}
            </CardContent>
          </Card>
        )}

        {/* ---------------- Expenses ---------------- */}
        {tab === 'expenses' && (
          <Card>
            <CardContent className="p-4">
              <div className="mb-4 flex justify-end">
                {can('carwash.add_carwashexpense') && (
                  <Button
                    onClick={() =>
                      setExpenseForm({ name: '', expense_type: '', amount: '', expense_date: defaultEntryDate, notes: '' })
                    }
                    disabled={isFuture}
                  >
                    <Plus className="mr-2 h-4 w-4" />Record Expense
                  </Button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-50 text-left text-gray-600">
                      <th className="px-3 py-2">Number</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Description</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {expensesQuery.isLoading ? (
                      <LoadingRow colSpan={7} />
                    ) : expensesQuery.error ? (
                      <ErrorRow colSpan={7} error={expensesQuery.error} />
                    ) : expenses.length === 0 ? (
                      <EmptyRow colSpan={7} text={`No expenses recorded for ${monthLabel}.`} />
                    ) : (
                      expenses.map((x) => (
                        <tr key={x.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2 font-medium">{x.expense_number}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatDate(x.expense_date)}</td>
                          <td className="px-3 py-2">
                            {x.name}
                            {x.rejection_reason && <p className="text-xs text-red-600">Rejected: {x.rejection_reason}</p>}
                          </td>
                          <td className="px-3 py-2">{x.expense_type || '-'}</td>
                          <td className="px-3 py-2 text-right font-medium">{formatCurrency(num(x.amount))}</td>
                          <td className="px-3 py-2"><StatusBadge status={x.approval_status} /></td>
                          <td className="px-3 py-2">
                            {x.approval_status === 'pending' && (
                              <div className="flex justify-end gap-1">
                                {can('carwash.change_carwashexpense') && (
                                  <button className="p-1 text-green-600 hover:text-green-800 disabled:opacity-40" title="Approve"
                                    disabled={approveExpense.isPending} onClick={() => approveExpense.mutate(x.id)}>
                                    <Check className="h-4 w-4" />
                                  </button>
                                )}
                                {can('carwash.change_carwashexpense') && (
                                  <button className="p-1 text-amber-600 hover:text-amber-800" title="Reject"
                                    onClick={() => setRejectTarget({ kind: 'expense', id: x.id, number: x.expense_number })}>
                                    <Ban className="h-4 w-4" />
                                  </button>
                                )}
                                {can('carwash.change_carwashexpense') && (
                                  <button className="p-1 text-gray-600 hover:text-gray-900" title="Edit"
                                    onClick={() => setExpenseForm({
                                      id: x.id, name: x.name, expense_type: x.expense_type || '', amount: x.amount,
                                      expense_date: x.expense_date, notes: x.notes || '',
                                    })}>
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                )}
                                {can('carwash.delete_carwashexpense') && (
                                  <button className="p-1 text-red-600 hover:text-red-800" title="Delete"
                                    onClick={() => setDeleteTarget({ kind: 'expense', id: x.id, number: x.expense_number })}>
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {expensePaging.totalPages > 1 && (
                <Pagination
                  className="mt-4"
                  currentPage={expensePage}
                  totalPages={expensePaging.totalPages}
                  totalCount={expensePaging.count}
                  pageSize={PAGE_SIZE}
                  onPageChange={setExpensePage}
                />
              )}
            </CardContent>
          </Card>
        )}

        {/* ---------------- Lodgements ---------------- */}
        {tab === 'lodgements' && (
          <Card>
            <CardContent className="p-4">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-600">
                  Confirmed revenue {formatCurrency(revenue)} · lodged {formatCurrency(lodgedTotal)} ·{' '}
                  <span className={revenue - lodgedTotal > 0 ? 'text-red-600' : 'text-green-600'}>
                    {revenue - lodgedTotal > 0 ? 'not yet lodged ' : 'over-lodged '}
                    {formatCurrency(Math.abs(revenue - lodgedTotal))}
                  </span>
                </p>
                {can('accounts.add_lodgement') && (
                  <Button
                    onClick={() =>
                      setLodgementForm({
                        amount_lodged: '', lodgement_date: defaultEntryDate, payment_method: 'bank_transfer',
                        bank_name: '', deposit_slip_number: '', description: '',
                      })
                    }
                    disabled={isFuture}
                  >
                    <Plus className="mr-2 h-4 w-4" />Record Lodgement
                  </Button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-50 text-left text-gray-600">
                      <th className="px-3 py-2">Number</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Method / Bank</th>
                      <th className="px-3 py-2">Slip</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {lodgementsQuery.isLoading ? (
                      <LoadingRow colSpan={7} />
                    ) : lodgementsQuery.error ? (
                      <ErrorRow colSpan={7} error={lodgementsQuery.error} />
                    ) : lodgements.length === 0 ? (
                      <EmptyRow colSpan={7} text={`No lodgements recorded for ${monthLabel}.`} />
                    ) : (
                      lodgements.map((l) => (
                        <tr key={l.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2 font-medium">{l.lodgement_number}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatDate(l.lodgement_date)}</td>
                          <td className="px-3 py-2">
                            {label(l.payment_method)}
                            {l.bank_name ? <span className="text-gray-500"> · {l.bank_name}</span> : null}
                          </td>
                          <td className="px-3 py-2">{l.deposit_slip_number || '-'}</td>
                          <td className="px-3 py-2 text-right font-medium">{formatCurrency(num(l.amount_lodged))}</td>
                          <td className="px-3 py-2"><StatusBadge status={l.approval_status} /></td>
                          <td className="px-3 py-2">
                            {l.approval_status === 'pending' && (
                              <div className="flex justify-end gap-1">
                                {can('accounts.change_lodgement') && (
                                  <button className="p-1 text-gray-600 hover:text-gray-900" title="Edit"
                                    onClick={() => setLodgementForm({
                                      id: l.id, amount_lodged: l.amount_lodged, lodgement_date: l.lodgement_date,
                                      payment_method: l.payment_method, bank_name: l.bank_name || '',
                                      deposit_slip_number: l.deposit_slip_number || '', description: l.description || '',
                                    })}>
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                )}
                                {can('accounts.delete_lodgement') && (
                                  <button className="p-1 text-red-600 hover:text-red-800" title="Delete"
                                    onClick={() => setDeleteTarget({ kind: 'lodgement', id: l.id, number: l.lodgement_number })}>
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-gray-500">
                Lodgements are approved from the finance lodgements page.
              </p>
            </CardContent>
          </Card>
        )}

        {/* ---------------- Stock & monthly closing ---------------- */}
        {tab === 'stock' && (
          <div className="space-y-6">
            <Card>
              <CardContent className="p-4">
                <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-900">
                  <Package className="h-5 w-5 text-primary-600" />Current stock
                  {inventoryQuery.data?.warehouse && (
                    <span className="text-sm font-normal text-gray-500">
                      · {inventoryQuery.data.warehouse.name} ({inventoryQuery.data.warehouse.code})
                    </span>
                  )}
                </h3>
                {inventoryQuery.isLoading ? (
                  <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-gray-400" />
                ) : inventoryQuery.error ? (
                  <p className="py-6 text-center text-sm text-red-600">{errorText(inventoryQuery.error, 'Could not load stock.')}</p>
                ) : !inventoryQuery.data?.warehouse ? (
                  <div className="rounded-md border border-dashed p-6 text-center text-sm text-gray-600">
                    No warehouse is linked to this car wash, so it has no stock records.{' '}
                    <Link href={`/channels/carwash/${carWashId}`} className="text-primary-600 underline">
                      Link a warehouse on the car wash page
                    </Link>
                    .
                  </div>
                ) : (
                  <>
                    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                      <div className="rounded-md bg-gray-50 p-3">
                        <p className="text-xs text-gray-500">Products</p>
                        <p className="text-lg font-bold"><StatValue value={inventoryQuery.data.total_products} format="number" /></p>
                      </div>
                      <div className="rounded-md bg-gray-50 p-3">
                        <p className="flex items-center gap-1 text-xs text-gray-500">Stock value <StatHint /></p>
                        <p className="text-lg font-bold"><StatValue value={inventoryQuery.data.total_value} /></p>
                      </div>
                      <div className="rounded-md bg-amber-50 p-3">
                        <p className="text-xs text-amber-700">Low stock</p>
                        <p className="text-lg font-bold text-amber-700">{inventoryQuery.data.low_stock_count}</p>
                      </div>
                      <div className="rounded-md bg-red-50 p-3">
                        <p className="text-xs text-red-700">Out of stock</p>
                        <p className="text-lg font-bold text-red-700">{inventoryQuery.data.out_of_stock_count}</p>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-gray-50 text-left text-gray-600">
                            <th className="px-3 py-2">Code</th>
                            <th className="px-3 py-2">Product</th>
                            <th className="px-3 py-2 text-right">On hand</th>
                            <th className="px-3 py-2 text-right">Avg cost</th>
                            <th className="px-3 py-2 text-right">Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {inventoryQuery.data.inventory.length === 0 ? (
                            <EmptyRow colSpan={5} text="The warehouse holds no products yet." />
                          ) : (
                            inventoryQuery.data.inventory.map((row) => (
                              <tr key={row.id}>
                                <td className="px-3 py-2">{row.product_code}</td>
                                <td className="px-3 py-2">{row.product_name}</td>
                                <td className={`px-3 py-2 text-right ${num(row.quantity_on_hand) <= 0 ? 'text-red-600' : ''}`}>
                                  {num(row.quantity_on_hand).toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right">{formatCurrency(num(row.average_cost))}</td>
                                <td className="px-3 py-2 text-right">
                                  {formatCurrency(num(row.quantity_on_hand) * num(row.average_cost))}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="flex items-center gap-2 font-semibold text-gray-900">
                    <Lock className="h-5 w-5 text-primary-600" />Month-end stock closing - {monthLabel}
                  </h3>
                  {snapshot && <StatusBadge status={snapshot.status} />}
                </div>
                {snapshotListQuery.isLoading || (snapshotId && snapshotQuery.isLoading) ? (
                  <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-gray-400" />
                ) : snapshotListQuery.error ? (
                  <p className="py-6 text-center text-sm text-red-600">
                    {errorText(snapshotListQuery.error, 'Could not load the month-end closing.')}
                  </p>
                ) : !snapshot ? (
                  <div className="rounded-md border border-dashed p-6 text-center text-sm text-gray-600">
                    <p className="mb-3">
                      No closing has been started for {monthLabel}. Starting one takes the opening balance, receipts,
                      stock issued and adjustments from the warehouse records; you then enter the physical count.
                    </p>
                    {can('carwash.manage_carwash') && (
                      <Button
                        onClick={() => initiateClosing.mutate()}
                        disabled={initiateClosing.isPending || !carWash.warehouse || isFuture}
                      >
                        {initiateClosing.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Start month-end closing
                      </Button>
                    )}
                    {!carWash.warehouse && (
                      <p className="mt-2 text-xs text-amber-700">Link a warehouse to the car wash first.</p>
                    )}
                  </div>
                ) : (
                  <>
                    <p className="mb-3 text-sm text-gray-600">
                      {snapshot.snapshot_number} · {snapshot.total_products_count} products ·{' '}
                      {snapshot.products_with_variance} with a variance
                      {snapshot.closed_at ? ` · closed ${formatDateTime(snapshot.closed_at)}${snapshot.closed_by_name ? ` by ${snapshot.closed_by_name}` : ''}` : ''}
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-gray-50 text-left text-gray-600">
                            <th className="px-3 py-2">Product</th>
                            <th className="px-3 py-2 text-right">Opening</th>
                            <th className="px-3 py-2 text-right">Received</th>
                            <th className="px-3 py-2 text-right">Issued</th>
                            <th className="px-3 py-2 text-right">Adjusted</th>
                            <th className="px-3 py-2 text-right">System closing</th>
                            <th className="px-3 py-2 text-right">Physical count</th>
                            <th className="px-3 py-2 text-right">Variance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {(snapshot.items || []).length === 0 ? (
                            <EmptyRow colSpan={8} text="The warehouse held no products when the closing started." />
                          ) : (
                            (snapshot.items || []).map((item) => (
                              <tr key={item.id}>
                                <td className="px-3 py-2">
                                  {item.product_name}
                                  <span className="block text-xs text-gray-500">{item.product_code}</span>
                                </td>
                                <td className="px-3 py-2 text-right">{num(item.opening_quantity)}</td>
                                <td className="px-3 py-2 text-right">{num(item.receipts_quantity)}</td>
                                <td className="px-3 py-2 text-right">{num(item.sales_quantity)}</td>
                                <td className="px-3 py-2 text-right">{num(item.adjustments_quantity)}</td>
                                <td className="px-3 py-2 text-right font-medium">{num(item.system_closing_quantity)}</td>
                                <td className="px-3 py-2 text-right">
                                  {snapshot.status === 'closed' ? (
                                    item.physical_count_quantity ?? '-'
                                  ) : (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      className="w-24 rounded border border-gray-300 px-2 py-1 text-right"
                                      value={counts[item.id] ?? (item.physical_count_quantity ?? '')}
                                      onChange={(e) => setCounts((c) => ({ ...c, [item.id]: e.target.value }))}
                                    />
                                  )}
                                </td>
                                <td className={`px-3 py-2 text-right ${item.is_balanced ? 'text-green-600' : 'text-red-600'}`}>
                                  {item.physical_count_quantity === null ? '-' : num(item.variance_quantity)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                    {snapshot.status !== 'closed' && can('carwash.manage_carwash') && (
                      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                        <Button
                          variant="outline"
                          onClick={() => saveCounts.mutate()}
                          disabled={saveCounts.isPending || Object.values(counts).every((v) => v === '')}
                        >
                          {saveCounts.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Save counts
                        </Button>
                        <Button
                          onClick={() => setShowCloseDialog(true)}
                          disabled={!snapshot.balance_summary?.can_close || Object.keys(counts).length > 0}
                          title={snapshot.balance_summary?.can_close ? undefined : 'Every product must be counted with no variance'}
                        >
                          <CheckCircle className="mr-2 h-4 w-4" />Close period
                        </Button>
                      </div>
                    )}
                    {snapshot.status !== 'closed' && !snapshot.balance_summary?.can_close && (
                      <p className="mt-2 text-right text-xs text-gray-500">
                        The period can be closed once every product has been counted and matches the system balance.
                      </p>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* ---------------- Record / edit service transaction ---------------- */}
      {serviceForm && (
        <Modal title={serviceForm.id ? 'Edit Service Transaction' : 'Record Service Transaction'} onClose={() => setServiceForm(null)} wide>
          <form onSubmit={submitServiceForm} className="space-y-4">
            {!serviceForm.id && !isCurrentMonth && (
              <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                Transactions are dated when they are recorded, so this one will appear under the current month, not {monthLabel}.
              </div>
            )}
            {catalogue.length === 0 && !catalogueQuery.isLoading && (
              <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                This car wash has no active services yet. Add them on the{' '}
                <Link href={`/channels/carwash/${carWashId}`} className="underline">car wash page</Link>.
              </div>
            )}
            <div className="space-y-2">
              {serviceForm.items.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 items-end gap-2 rounded-md border p-2">
                  <div className="col-span-12 sm:col-span-5">
                    <label className="mb-1 block text-xs text-gray-600">Service *</label>
                    <select
                      required
                      className={inputCls}
                      value={line.service}
                      onChange={(e) => {
                        const svc = catalogue.find((s) => String(s.id) === e.target.value)
                        setServiceForm((f) => f && {
                          ...f,
                          items: f.items.map((l, i) => i === idx
                            ? { ...l, service: e.target.value, unit_price: svc ? num(svc.default_price) : l.unit_price }
                            : l),
                        })
                      }}
                    >
                      <option value="">Select service</option>
                      {catalogue.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} - {formatCurrency(num(s.default_price))}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <label className="mb-1 block text-xs text-gray-600">Qty *</label>
                    <input type="number" min={1} required className={inputCls} value={line.quantity}
                      onChange={(e) => setServiceForm((f) => f && {
                        ...f, items: f.items.map((l, i) => i === idx ? { ...l, quantity: Math.max(1, parseInt(e.target.value) || 1) } : l),
                      })} />
                  </div>
                  <div className="col-span-6 sm:col-span-3">
                    <label className="mb-1 block text-xs text-gray-600">Unit price *</label>
                    <input type="number" min={0} step="0.01" required className={inputCls} value={line.unit_price}
                      onChange={(e) => setServiceForm((f) => f && {
                        ...f, items: f.items.map((l, i) => i === idx ? { ...l, unit_price: parseFloat(e.target.value) || 0 } : l),
                      })} />
                  </div>
                  <div className="col-span-2 flex justify-end sm:col-span-2">
                    <button type="button" className="p-2 text-red-600 disabled:opacity-30" disabled={serviceForm.items.length === 1}
                      onClick={() => setServiceForm((f) => f && { ...f, items: f.items.filter((_, i) => i !== idx) })}
                      aria-label="Remove line">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm"
                onClick={() => setServiceForm((f) => f && { ...f, items: [...f.items, blankLine()] })}>
                <Plus className="mr-1 h-4 w-4" />Add line
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium">Payment method</label>
                <select className={inputCls} value={serviceForm.payment_method}
                  onChange={(e) => setServiceForm((f) => f && { ...f, payment_method: e.target.value })}>
                  {PAYMENT_METHODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Bank reference</label>
                <input className={inputCls} value={serviceForm.bank_reference}
                  onChange={(e) => setServiceForm((f) => f && { ...f, bank_reference: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Comment</label>
              <textarea rows={2} maxLength={220} className={inputCls} value={serviceForm.comment}
                onChange={(e) => setServiceForm((f) => f && { ...f, comment: e.target.value })} />
            </div>
            <div className="flex items-center justify-between border-t pt-3">
              <p className="font-semibold">Total: {formatCurrency(formTotal)}</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setServiceForm(null)}>Cancel</Button>
                <Button type="submit" disabled={saveTxn.isPending}>
                  {saveTxn.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {serviceForm.id ? 'Save changes' : 'Record'}
                </Button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------- Transaction detail ---------------- */}
      {viewTxnId && (
        <Modal title="Transaction Details" onClose={() => setViewTxnId(null)} wide>
          {txnDetailQuery.isLoading ? (
            <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-gray-400" />
          ) : txnDetailQuery.error || !txnDetailQuery.data ? (
            <p className="py-6 text-center text-sm text-red-600">{errorText(txnDetailQuery.error, 'Could not load the transaction.')}</p>
          ) : (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <div><p className="text-gray-500">Number</p><p className="font-medium">{txnDetailQuery.data.transaction_number}</p></div>
                <div><p className="text-gray-500">Recorded</p><p>{formatDateTime(txnDetailQuery.data.created_datetime)}</p></div>
                <div><p className="text-gray-500">Status</p><StatusBadge status={txnDetailQuery.data.approval_status} /></div>
                <div><p className="text-gray-500">Payment</p><p>{label(txnDetailQuery.data.payment_method)}</p></div>
                <div><p className="text-gray-500">Bank reference</p><p>{txnDetailQuery.data.bank_reference || '-'}</p></div>
                <div><p className="text-gray-500">Lodged</p><p>{txnDetailQuery.data.is_lodged ? 'Yes' : 'No'}</p></div>
                <div><p className="text-gray-500">Recorded by</p><p>{txnDetailQuery.data.created_by_name || '-'}</p></div>
                {txnDetailQuery.data.confirmed_by_name && (
                  <div><p className="text-gray-500">Confirmed / rejected by</p><p>{txnDetailQuery.data.confirmed_by_name}</p></div>
                )}
              </div>
              {txnDetailQuery.data.rejection_reason && (
                <p className="rounded bg-red-50 p-2 text-red-700">Rejected: {txnDetailQuery.data.rejection_reason}</p>
              )}
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-gray-600">
                    <th className="py-2">Service</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Unit price</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {txnDetailQuery.data.items.length === 0 ? (
                    <EmptyRow colSpan={4} text="No lines." />
                  ) : (
                    txnDetailQuery.data.items.map((i) => (
                      <tr key={i.id}>
                        <td className="py-2">{i.service_name}{i.notes ? <span className="block text-xs text-gray-500">{i.notes}</span> : null}</td>
                        <td className="py-2 text-right">{i.quantity}</td>
                        <td className="py-2 text-right">{formatCurrency(num(i.unit_price))}</td>
                        <td className="py-2 text-right">{formatCurrency(num(i.total_price))}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t font-semibold">
                    <td className="py-2" colSpan={3}>Total</td>
                    <td className="py-2 text-right">{formatCurrency(num(txnDetailQuery.data.total_amount))}</td>
                  </tr>
                </tfoot>
              </table>
              {txnDetailQuery.data.comment && <p className="text-gray-600">Comment: {txnDetailQuery.data.comment}</p>}
            </div>
          )}
        </Modal>
      )}

      {/* ---------------- Expense form ---------------- */}
      {expenseForm && (
        <Modal title={expenseForm.id ? 'Edit Expense' : 'Record Expense'} onClose={() => setExpenseForm(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => { e.preventDefault(); saveExpense.mutate(expenseForm) }}
          >
            <div>
              <label className="mb-1 block text-sm font-medium">Description *</label>
              <input required className={inputCls} value={expenseForm.name}
                onChange={(e) => setExpenseForm((f) => f && { ...f, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium">Type</label>
                <input list="carwash-expense-types" className={inputCls} value={expenseForm.expense_type}
                  onChange={(e) => setExpenseForm((f) => f && { ...f, expense_type: e.target.value })} />
                <datalist id="carwash-expense-types">
                  {EXPENSE_TYPES.map((t) => <option key={t} value={t} />)}
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Amount *</label>
                <input required type="number" min="0.01" step="0.01" className={inputCls} value={expenseForm.amount}
                  onChange={(e) => setExpenseForm((f) => f && { ...f, amount: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Date *</label>
              <input required type="date" className={inputCls} value={expenseForm.expense_date}
                onChange={(e) => setExpenseForm((f) => f && { ...f, expense_date: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Notes</label>
              <textarea rows={2} className={inputCls} value={expenseForm.notes}
                onChange={(e) => setExpenseForm((f) => f && { ...f, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setExpenseForm(null)}>Cancel</Button>
              <Button type="submit" disabled={saveExpense.isPending}>
                {saveExpense.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {expenseForm.id ? 'Save changes' : 'Record expense'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------- Lodgement form ---------------- */}
      {lodgementForm && (
        <Modal title={lodgementForm.id ? 'Edit Lodgement' : 'Record Lodgement'} onClose={() => setLodgementForm(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => { e.preventDefault(); saveLodgement.mutate(lodgementForm) }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium">Amount lodged *</label>
                <input required type="number" min="0.01" step="0.01" className={inputCls} value={lodgementForm.amount_lodged}
                  onChange={(e) => setLodgementForm((f) => f && { ...f, amount_lodged: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Date *</label>
                <input required type="date" className={inputCls} value={lodgementForm.lodgement_date}
                  onChange={(e) => setLodgementForm((f) => f && { ...f, lodgement_date: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Method</label>
                <select className={inputCls} value={lodgementForm.payment_method}
                  onChange={(e) => setLodgementForm((f) => f && { ...f, payment_method: e.target.value })}>
                  {LODGEMENT_METHODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Bank</label>
                <input className={inputCls} value={lodgementForm.bank_name}
                  onChange={(e) => setLodgementForm((f) => f && { ...f, bank_name: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Deposit slip / teller number</label>
              <input className={inputCls} value={lodgementForm.deposit_slip_number}
                onChange={(e) => setLodgementForm((f) => f && { ...f, deposit_slip_number: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Description</label>
              <textarea rows={2} className={inputCls} value={lodgementForm.description}
                onChange={(e) => setLodgementForm((f) => f && { ...f, description: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setLodgementForm(null)}>Cancel</Button>
              <Button type="submit" disabled={saveLodgement.isPending}>
                {saveLodgement.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {lodgementForm.id ? 'Save changes' : 'Record lodgement'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ---------------- Reject ---------------- */}
      {rejectTarget && (
        <Modal title={`Reject ${rejectTarget.number}`} onClose={() => { setRejectTarget(null); setRejectReason('') }}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              rejectMutation.mutate({ kind: rejectTarget.kind, id: rejectTarget.id, reason: rejectReason.trim() })
            }}
          >
            <label className="block text-sm font-medium">Reason *</label>
            <textarea required rows={3} className={inputCls} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => { setRejectTarget(null); setRejectReason('') }}>Cancel</Button>
              <Button type="submit" variant="destructive" disabled={!rejectReason.trim() || rejectMutation.isPending}>
                {rejectMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Reject
              </Button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate({ kind: deleteTarget.kind, id: deleteTarget.id })}
        title="Delete record"
        message={`Delete ${deleteTarget?.number}? This cannot be undone.`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />

      {showCloseDialog && (
        <Modal title={`Close ${monthLabel} stock`} onClose={() => setShowCloseDialog(false)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Closing locks the month: counts can no longer be changed and the closing balance becomes next month&apos;s opening.
            </p>
            <label className="block text-sm font-medium">Closing notes</label>
            <textarea rows={3} className={inputCls} value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCloseDialog(false)}>Cancel</Button>
              <Button onClick={() => closePeriod.mutate()} disabled={closePeriod.isPending}>
                {closePeriod.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Close period
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </AppLayout>
  )
}
