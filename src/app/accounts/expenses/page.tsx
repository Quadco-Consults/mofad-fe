'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Plus,
  CheckCircle,
  XCircle,
  Banknote,
  Eye,
  X,
  Loader2,
  Clock,
  Receipt,
  AlertTriangle,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Pagination } from '@/components/ui/Pagination'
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

const STATUS_BADGE: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  approved: 'bg-blue-100 text-blue-800 border-blue-200',
  paid: 'bg-green-100 text-green-800 border-green-200',
  rejected: 'bg-red-100 text-red-800 border-red-200',
}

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

  const { data, isLoading, error, refetch } = useQuery({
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
      <div className="space-y-6 p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1">Expenses Management</h1>
            <p className="text-gray-600">Record company expenses and move them through approval and payment</p>
          </div>
          {can('accounts.add_expense') && (
            <Button onClick={() => setShowAdd(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Add Expense
            </Button>
          )}
        </div>

        {/* Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statusCards.map((c) => {
            const s = summary?.by_status?.[c.key]
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => applyFilter(setStatusFilter)(statusFilter === c.key ? 'all' : c.key)}
                className={`text-left rounded-lg border bg-white p-4 hover:shadow transition-shadow ${statusFilter === c.key ? 'ring-2 ring-orange-400' : 'border-gray-200'}`}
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

        {/* Filters */}
        <Card>
          <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search number, description, vendor, invoice..."
                value={searchTerm}
                onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <select value={statusFilter} onChange={(e) => applyFilter(setStatusFilter)(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg">
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="paid">Paid</option>
              <option value="rejected">Rejected</option>
            </select>
            <select value={typeFilter} onChange={(e) => applyFilter(setTypeFilter)(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg">
              <option value="all">All types</option>
              {expenseTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <select value={methodFilter} onChange={(e) => applyFilter(setMethodFilter)(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg">
              <option value="all">All payment methods</option>
              {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            <div className="flex gap-2 lg:col-span-1">
              <input type="date" value={dateFrom} onChange={(e) => applyFilter(setDateFrom)(e.target.value)} className="w-1/2 px-2 py-2 border border-gray-300 rounded-lg text-sm" aria-label="From date" />
              <input type="date" value={dateTo} onChange={(e) => applyFilter(setDateTo)(e.target.value)} className="w-1/2 px-2 py-2 border border-gray-300 rounded-lg text-sm" aria-label="To date" />
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-16 text-gray-500">
                <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading expenses...
              </div>
            ) : error ? (
              <div className="p-6 flex items-center gap-3 text-red-700">
                <AlertTriangle className="h-5 w-5" />
                <span>{(error as any)?.message || 'Failed to load expenses.'}</span>
                <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
              </div>
            ) : expenses.length === 0 ? (
              <div className="py-16 text-center text-gray-500">
                <Receipt className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                {Object.keys(filters).length ? 'No expenses match your filters.' : 'No expenses recorded yet.'}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gradient-to-r from-orange-500 to-amber-500 text-white text-left">
                        <th className="px-4 py-3 font-semibold">Expense</th>
                        <th className="px-4 py-3 font-semibold">Requested by</th>
                        <th className="px-4 py-3 font-semibold">Type</th>
                        <th className="px-4 py-3 font-semibold text-right">Amount</th>
                        <th className="px-4 py-3 font-semibold">Date</th>
                        <th className="px-4 py-3 font-semibold text-center">Status</th>
                        <th className="px-4 py-3 font-semibold">Approved by</th>
                        <th className="px-4 py-3 font-semibold text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {expenses.map((e) => (
                        <tr key={e.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <div className="font-medium text-gray-900">{e.description || '-'}</div>
                            <div className="text-xs text-gray-500">
                              {e.expense_number}{e.vendor_name ? ` · ${e.vendor_name}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-gray-700">{e.created_by_name || '-'}</td>
                          <td className="px-4 py-3">
                            {e.expense_type_name ? (
                              <span className="inline-block px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium">{e.expense_type_name}</span>
                            ) : '-'}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-gray-900 whitespace-nowrap">{formatCurrency(Number(e.amount))}</td>
                          <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{e.expense_date ? formatDate(e.expense_date) : '-'}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium border ${STATUS_BADGE[e.status] || ''}`}>
                              {e.status.charAt(0).toUpperCase() + e.status.slice(1)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-700">{e.approved_by_name || '-'}</td>
                          <td className="px-4 py-3">
                            <div className="flex justify-center gap-1.5">
                              <Link href={`/accounts/expenses/${e.id}`} className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50" title="View">
                                <Eye className="w-4 h-4 text-gray-600" />
                              </Link>
                              {e.status === 'pending' && (
                                <>
                                  {can('accounts.approve_expense') && (
                                    <button onClick={() => setAction({ kind: 'approve', expense: e })} className="p-2 bg-green-500 hover:bg-green-600 text-white rounded-lg" title="Approve">
                                      <CheckCircle className="w-4 h-4" />
                                    </button>
                                  )}
                                  {can('accounts.reject_expense') && (
                                    <button onClick={() => { setRejectReason(''); setAction({ kind: 'reject', expense: e }) }} className="p-2 bg-red-500 hover:bg-red-600 text-white rounded-lg" title="Reject">
                                      <XCircle className="w-4 h-4" />
                                    </button>
                                  )}
                                </>
                              )}
                              {e.status === 'approved' && can('accounts.pay_expense') && (
                                <button onClick={() => setAction({ kind: 'mark_paid', expense: e })} className="p-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg" title="Mark as paid">
                                  <Banknote className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {totalPages > 1 && (
                  <div className="p-4 border-t">
                    <Pagination currentPage={page} totalPages={totalPages} totalCount={totalCount} pageSize={PAGE_SIZE} onPageChange={setPage} />
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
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
