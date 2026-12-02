'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  CheckCircle,
  XCircle,
  Banknote,
  X,
  Loader2,
  Clock,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Money } from '@/components/ui/Money'
import { useRouter } from 'next/navigation'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { financeApi, listCount, listPages, listResults } from '@/lib/api/finance'
import { formatCurrency, formatDate } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'

interface ExpenseRow {
  id: number
  expense_number: string
  expense_type: number | null
  expense_type_name: string | null
  description: string | null
  amount: string | number
  expense_date: string | null
  payment_method: string | null
  vendor_name: string | null
  invoice_number: string | null
  status: 'pending' | 'approved' | 'paid' | 'rejected'
  created_by_name: string | null
  approved_by_name: string | null
  created_at: string
}

const PAGE_SIZE = 20


const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card Payment' },
  { value: 'petty_cash', label: 'Petty Cash' },
]

const emptyForm = {
  expense_type: '',
  description: '',
  amount: '',
  expense_date: new Date().toISOString().split('T')[0],
  payment_method: 'cash',
  vendor_name: '',
  invoice_number: '',
  notes: '',
}

type Action = { kind: 'approve' | 'mark_paid' | 'reject'; expense: ExpenseRow }

export default function ExpensesPage() {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()

  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [action, setAction] = useState<Action | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const filters = {
    ...(searchTerm ? { search: searchTerm } : {}),
    ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
    ...(typeFilter !== 'all' ? { expense_type: typeFilter } : {}),
    ...(methodFilter !== 'all' ? { payment_method: methodFilter } : {}),
    ...(dateFrom ? { expense_date__gte: dateFrom } : {}),
    ...(dateTo ? { expense_date__lte: dateTo } : {}),
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ['expenses', 'list', page, filters],
    queryFn: () => apiClient.get('/expenses/', { ...filters, page, size: PAGE_SIZE }),
  })

  // Summary uses the same filters except status, so the status cards stay comparable.
  const { status: _status, ...summaryFilters } = filters as Record<string, any>
  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['expenses', 'summary', summaryFilters],
    queryFn: () => financeApi.expenseSummary(summaryFilters),
  })

  const { data: typesData } = useQuery({
    queryKey: ['expense-types', 'active'],
    queryFn: () => apiClient.get('/expense-types/', { is_active: true, size: 200 }),
  })
  const expenseTypes = listResults<{ id: number; name: string }>(typesData)

  const expenses = listResults<ExpenseRow>(data)
  const totalCount = listCount(data)
  const totalPages = listPages(data, PAGE_SIZE)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['expenses'] })

  const createMutation = useMutation({
    mutationFn: () =>
      apiClient.createExpense({
        amount: Number(form.amount),
        description: form.description.trim(),
        expense_date: form.expense_date || undefined,
        payment_method: form.payment_method || undefined,
        vendor_name: form.vendor_name.trim() || undefined,
        invoice_number: form.invoice_number.trim() || undefined,
        notes: form.notes.trim() || undefined,
        ...(form.expense_type ? { expense_type: Number(form.expense_type) } : {}),
      }),
    onSuccess: () => {
      invalidate()
      setShowAdd(false)
      setForm(emptyForm)
      addToast({ type: 'success', title: 'Expense recorded', message: 'The expense is pending approval.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not save expense', message: err.message || 'Failed to create expense' }),
  })

  const actionMutation = useMutation({
    mutationFn: (a: Action) => {
      if (a.kind === 'approve') return apiClient.approveExpense(a.expense.id)
      if (a.kind === 'mark_paid') return apiClient.markExpensePaid(a.expense.id)
      return apiClient.rejectExpense(a.expense.id, rejectReason.trim() || undefined)
    },
    onSuccess: (_res, a) => {
      invalidate()
      const verb = a.kind === 'approve' ? 'approved' : a.kind === 'mark_paid' ? 'marked as paid' : 'rejected'
      addToast({ type: 'success', title: 'Done', message: `${a.expense.expense_number} ${verb}.` })
      setAction(null)
      setRejectReason('')
    },
    onError: (err: any) => {
      addToast({ type: 'error', title: 'Action failed', message: err.message || 'Could not update the expense' })
      setAction(null)
    },
  })

  const applyFilter = (setter: (v: string) => void) => (v: string) => {
    setter(v)
    setPage(1)
  }

  const submitAdd = () => {
    const amount = Number(form.amount)
    if (!form.description.trim() || !amount || amount <= 0) {
      addToast({ type: 'warning', title: 'Missing details', message: 'Enter a description and an amount greater than zero.' })
      return
    }
    createMutation.mutate()
  }

  const statusCards = [
    { key: 'pending', label: 'Pending approval', icon: Clock, color: 'text-amber-600' },
    { key: 'approved', label: 'Approved, unpaid', icon: CheckCircle, color: 'text-blue-600' },
    { key: 'paid', label: 'Paid', icon: Banknote, color: 'text-green-600' },
    { key: 'rejected', label: 'Rejected', icon: XCircle, color: 'text-red-600' },
  ]

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Expenses"
          subtitle="Record company expenses and move them through approval and payment."
          actions={can('accounts.add_expense') ? (
            <Button onClick={() => setShowAdd(true)}><Plus className="mr-2 h-4 w-4" /> Add expense</Button>
          ) : undefined}
        />

        {/* Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statusCards.map((c) => {
            const s = summary?.by_status?.[c.key]
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => applyFilter(setStatusFilter)(statusFilter === c.key ? 'all' : c.key)}
                className={`text-left rounded-lg border bg-white p-4 hover:shadow transition-shadow ${statusFilter === c.key ? 'ring-2 ring-primary-500' : 'border-gray-200'}`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-600 flex items-center gap-1">{c.label} <StatHint /></p>
                  <c.icon className={`h-5 w-5 ${c.color}`} />
                </div>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {summaryLoading ? <span className="inline-block h-7 w-24 bg-gray-200 rounded animate-pulse" /> : <StatValue value={s?.amount ?? 0} />}
                </p>
                <p className="text-xs text-gray-500">{s?.count ?? 0} expense{s?.count === 1 ? '' : 's'}</p>
              </button>
            )
          })}
        </div>

        <DataTable<ExpenseRow>
          caption="Expenses"
          columns={[
            {
              key: 'description', header: 'Expense', sortable: true,
              render: (e) => (
                <div>
                  <div className="font-medium text-gray-900">{e.description || '-'}</div>
                  <div className="text-xs text-gray-600">{e.expense_number}{e.vendor_name ? ` · ${e.vendor_name}` : ''}</div>
                </div>
              ),
            },
            { key: 'created_by_name', header: 'Requested by', sortable: true },
            { key: 'expense_type_name', header: 'Type', sortable: true },
            { key: 'amount', header: 'Amount', align: 'right', sortable: true, value: (e) => Number(e.amount) || 0, render: (e) => <Money value={e.amount} className="font-semibold" /> },
            { key: 'expense_date', header: 'Date', sortable: true, render: (e) => (e.expense_date ? formatDate(e.expense_date) : '-') },
            { key: 'status', header: 'Status', render: (e) => <StatusBadge status={e.status} /> },
            { key: 'approved_by_name', header: 'Approved by' },
            {
              key: 'actions', header: 'Actions', value: () => '',
              render: (e) => (
                <div className="flex gap-1.5" onClick={(ev) => ev.stopPropagation()}>
                  {e.status === 'pending' && can('accounts.reject_expense') && (
                    <Button variant="outline" size="sm" onClick={() => { setRejectReason(''); setAction({ kind: 'reject', expense: e }) }}>Reject</Button>
                  )}
                  {e.status === 'pending' && can('accounts.approve_expense') && (
                    <Button size="sm" onClick={() => setAction({ kind: 'approve', expense: e })}>Approve</Button>
                  )}
                  {e.status === 'approved' && can('accounts.pay_expense') && (
                    <Button size="sm" onClick={() => setAction({ kind: 'mark_paid', expense: e })}>Mark paid</Button>
                  )}
                </div>
              ),
            },
          ]}
          rows={expenses}
          rowKey={(e) => e.id}
          loading={isLoading}
          error={error ? ((error as any)?.message || 'Could not load expenses.') : null}
          server={{ search: searchTerm, onSearch: applyFilter(setSearchTerm), filter: statusFilter === 'all' ? '' : statusFilter, onFilter: (v) => applyFilter(setStatusFilter)(v || 'all') }}
          searchPlaceholder="Search number, description, vendor, invoice"
          filters={[
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'paid', label: 'Paid' },
            { value: 'rejected', label: 'Rejected' },
          ]}
          toolbar={
            <>
              <select aria-label="Expense type" value={typeFilter} onChange={(e) => applyFilter(setTypeFilter)(e.target.value)} className="h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm">
                <option value="all">All types</option>
                {expenseTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <select aria-label="Payment method" value={methodFilter} onChange={(e) => applyFilter(setMethodFilter)(e.target.value)} className="h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm">
                <option value="all">All methods</option>
                {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
              <input type="date" aria-label="From date" value={dateFrom} onChange={(e) => applyFilter(setDateFrom)(e.target.value)} className="h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm" />
              <input type="date" aria-label="To date" value={dateTo} onChange={(e) => applyFilter(setDateTo)(e.target.value)} className="h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm" />
            </>
          }
          exportName="expenses"
          onRowClick={(e) => router.push(`/accounts/expenses/${e.id}`)}
          emptyTitle="No expenses recorded yet"
          footer={totalPages > 1 ? <Pagination currentPage={page} totalPages={totalPages} totalCount={totalCount} pageSize={PAGE_SIZE} onPageChange={setPage} /> : undefined}
        />
      </div>

      {/* Approve / mark paid */}
      <ConfirmDialog
        open={!!action && action.kind !== 'reject'}
        onClose={() => setAction(null)}
        onConfirm={() => action && actionMutation.mutate(action)}
        title={action?.kind === 'mark_paid' ? 'Mark expense as paid' : 'Approve expense'}
        message={action ? `${action.expense.expense_number} — ${action.expense.description || ''} (${formatCurrency(Number(action.expense.amount))})` : ''}
        confirmText={action?.kind === 'mark_paid' ? 'Mark as paid' : 'Approve'}
        variant="info"
        isLoading={actionMutation.isPending}
      />

      {/* Reject with reason */}
      {action?.kind === 'reject' && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 relative">
            <button type="button" onClick={() => setAction(null)} className="absolute top-4 right-4 p-1 text-gray-400 hover:text-gray-600" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Reject expense</h2>
            <p className="text-gray-600 mb-4 text-sm">
              {action.expense.expense_number} — {action.expense.description} ({formatCurrency(Number(action.expense.amount))})
            </p>
            <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
              placeholder="Why is this expense being rejected?"
            />
            <div className="flex gap-3 mt-6">
              <Button variant="outline" className="flex-1" onClick={() => setAction(null)}>Cancel</Button>
              <Button variant="destructive" className="flex-1" onClick={() => actionMutation.mutate(action)} disabled={actionMutation.isPending}>
                {actionMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Reject'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Add expense */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Add New Expense</h2>
              <button onClick={() => setShowAdd(false)} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
                <input type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" placeholder="What was this expense for?" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₦) *</label>
                <input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                <input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Expense type</label>
                <select value={form.expense_type} onChange={(e) => setForm({ ...form, expense_type: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                  <option value="">Select type</option>
                  {expenseTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Payment method</label>
                <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                  {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Vendor</label>
                <input type="text" value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Invoice number</label>
                <input type="text" value={form.invoice_number} onChange={(e) => setForm({ ...form, invoice_number: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <Button variant="outline" className="flex-1" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button className="flex-1" onClick={submitAdd} disabled={createMutation.isPending}>
                {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add Expense'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
