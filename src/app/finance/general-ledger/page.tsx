'use client'

import { Fragment, useMemo, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  Search,
  Plus,
  RefreshCw,
  FileText,
  BarChart3,
  Calculator,
  CheckCircle,
  AlertTriangle,
  Loader2,
  X,
  Trash2,
  Send,
  ChevronDown,
  ChevronRight,
  Wallet,
  Building,
  Scale,
  Landmark,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'
import { usePrompt } from '@/components/ui/ConfirmProvider'
import { booksApi } from '@/lib/api/books'
import { financeApi, listResults, listCount, listPages, PERIOD_OPTIONS } from '@/lib/api/finance'

// ---------------------------------------------------------------------------
// Types and constants
// ---------------------------------------------------------------------------

interface Account {
  id: number
  account_code: string
  account_name: string
  account_type: string
  account_category: string
  normal_balance: 'debit' | 'credit'
  parent_account: number | null
  level: number
  description: string | null
  opening_balance: string | number
  current_balance: string | number
  is_active: boolean
  is_system_account: boolean
  updated_at: string
}

interface JournalListRow {
  id: number
  entry_number: string
  entry_date: string
  description: string
  reference_type: string
  reference_number: string | null
  total_debits: string | number
  total_credits: string | number
  status: 'draft' | 'posted' | 'reversed'
  lines_count: number
  created_by_name: string | null
  created_at: string
  posted_at: string | null
}

interface LineDraft {
  key: number
  account: number | null
  description: string
  debit: string
  credit: string
}

const ACCOUNT_TYPES = [
  { value: 'asset', label: 'Asset' },
  { value: 'liability', label: 'Liability' },
  { value: 'equity', label: 'Equity' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'expense', label: 'Expense' },
]

const ACCOUNT_CATEGORIES = [
  { value: 'current_assets', label: 'Current Assets' },
  { value: 'fixed_assets', label: 'Fixed Assets' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'accounts_receivable', label: 'Accounts Receivable' },
  { value: 'cash_bank', label: 'Cash & Bank' },
  { value: 'current_liabilities', label: 'Current Liabilities' },
  { value: 'long_term_liabilities', label: 'Long-term Liabilities' },
  { value: 'accounts_payable', label: 'Accounts Payable' },
  { value: 'owners_equity', label: "Owner's Equity" },
  { value: 'retained_earnings', label: 'Retained Earnings' },
  { value: 'sales_revenue', label: 'Sales Revenue' },
  { value: 'service_revenue', label: 'Service Revenue' },
  { value: 'other_revenue', label: 'Other Revenue' },
  { value: 'cost_of_goods_sold', label: 'Cost of Goods Sold' },
  { value: 'operating_expenses', label: 'Operating Expenses' },
  { value: 'administrative_expenses', label: 'Administrative Expenses' },
]

const REFERENCE_TYPES = [
  { value: 'manual', label: 'Manual Entry' },
  { value: 'sales', label: 'Sales' },
  { value: 'purchase', label: 'Purchase' },
  { value: 'payment', label: 'Payment' },
  { value: 'receipt', label: 'Receipt' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'adjustment', label: 'Adjustment' },
  { value: 'opening_balance', label: 'Opening Balance' },
  { value: 'closing', label: 'Closing Entry' },
]

const TYPE_BADGES: Record<string, string> = {
  asset: 'bg-green-100 text-green-800',
  liability: 'bg-red-100 text-red-800',
  equity: 'bg-purple-100 text-purple-800',
  revenue: 'bg-blue-100 text-blue-800',
  expense: 'bg-orange-100 text-orange-800',
}

const STATUS_BADGES: Record<string, string> = {
  draft: 'bg-yellow-100 text-yellow-800',
  posted: 'bg-green-100 text-green-800',
  reversed: 'bg-gray-200 text-gray-700',
}

const labelOf = (options: { value: string; label: string }[], value: string) =>
  options.find((o) => o.value === value)?.label || value?.replace(/_/g, ' ') || '-'

const num = (v: string | number | null | undefined) => Number(v) || 0
const todayISO = () => new Date().toISOString().split('T')[0]
const newLine = (key: number): LineDraft => ({ key, account: null, description: '', debit: '', credit: '' })

const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm'

function LoadingBlock() {
  return (
    <div className="flex items-center justify-center py-12 text-gray-500">
      <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading...
    </div>
  )
}

function ErrorBlock({ error, onRetry }: { error: any; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <AlertTriangle className="h-8 w-8 text-red-500 mb-2" />
      <p className="text-red-600 font-medium">Could not load data</p>
      <p className="text-sm text-gray-500 mb-3">{error?.message || 'An unexpected error occurred'}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="h-4 w-4 mr-2" /> Retry
        </Button>
      )}
    </div>
  )
}

function EmptyBlock({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <FileText className="h-10 w-10 text-gray-300 mb-2" />
      <p className="font-medium text-gray-700">{title}</p>
      {description && <p className="text-sm text-gray-500 mt-1">{description}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function GeneralLedgerPage() {
  const can = useCan()
  const [activeTab, setActiveTab] = useState<'accounts' | 'journal' | 'reports'>('accounts')
  const [showEntryModal, setShowEntryModal] = useState(false)
  const [showAccountModal, setShowAccountModal] = useState(false)

  const summaryQuery = useQuery({
    queryKey: ['gl', 'account-summary'],
    queryFn: () => financeApi.accountSummary(),
  })
  const summary = summaryQuery.data

  const kpis = [
    { label: 'Total Assets', value: summary?.by_type?.asset?.total ?? 0, hint: `${summary?.by_type?.asset?.count ?? 0} accounts`, icon: Building, color: 'text-green-600' },
    { label: 'Total Liabilities', value: summary?.by_type?.liability?.total ?? 0, hint: `${summary?.by_type?.liability?.count ?? 0} accounts`, icon: Scale, color: 'text-red-600' },
    { label: 'Total Equity', value: summary?.by_type?.equity?.total ?? 0, hint: `${summary?.by_type?.equity?.count ?? 0} accounts`, icon: Landmark, color: 'text-purple-600' },
    { label: 'Cash & Bank', value: summary?.cash_and_bank ?? 0, hint: 'Cash & bank accounts', icon: Wallet, color: 'text-blue-600' },
  ]

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center">
              <BookOpen className="h-6 w-6 mr-2 text-primary-600" />
              General Ledger
            </h1>
            <p className="text-gray-600">Chart of accounts, journal entries and financial statements</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {can('accounts.add_account') && (
            <Button variant="outline" onClick={() => setShowAccountModal(true)}>
              <Plus className="h-4 w-4 mr-2" />
              New Account
            </Button>
            )}
            {can('accounts.add_journalentry') && (
            <Button onClick={() => setShowEntryModal(true)}>
              <Plus className="h-4 w-4 mr-2" />
              New Journal Entry
            </Button>
            )}
          </div>
        </div>

        {/* KPIs */}
        {summaryQuery.error ? (
          <Card>
            <CardContent className="p-4">
              <ErrorBlock error={summaryQuery.error} onRetry={() => summaryQuery.refetch()} />
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {kpis.map((kpi) => (
              <Card key={kpi.label}>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-500 flex items-center gap-1">
                        {kpi.label} <StatHint />
                      </p>
                      <p className={`text-2xl font-bold ${kpi.color}`}>
                        {summaryQuery.isLoading ? '...' : <StatValue value={kpi.value} />}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">{kpi.hint}</p>
                    </div>
                    <kpi.icon className={`h-9 w-9 ${kpi.color} opacity-60`} />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'accounts', label: 'Chart of Accounts', icon: BookOpen },
            { id: 'journal', label: 'Journal Entries', icon: FileText },
            { id: 'reports', label: 'Financial Reports', icon: BarChart3 },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.id ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'accounts' && <AccountsTab />}
        {activeTab === 'journal' && <JournalTab />}
        {activeTab === 'reports' && <ReportsTab />}
      </div>

      {showEntryModal && <JournalEntryModal onClose={() => setShowEntryModal(false)} />}
      {showAccountModal && <AccountModal onClose={() => setShowAccountModal(false)} />}
    </AppLayout>
  )
}

// ---------------------------------------------------------------------------
// Accounts tab
// ---------------------------------------------------------------------------

function AccountsTab() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [activeFilter, setActiveFilter] = useState('true')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Account | null>(null)
  const pageSize = 20

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gl', 'accounts', page, search, typeFilter, categoryFilter, activeFilter],
    queryFn: () =>
      financeApi.accounts({
        page,
        size: pageSize,
        ordering: 'account_code',
        search: search || undefined,
        account_type: typeFilter !== 'all' ? typeFilter : undefined,
        account_category: categoryFilter !== 'all' ? categoryFilter : undefined,
        is_active: activeFilter !== 'all' ? activeFilter : undefined,
      }),
  })

  const accounts = listResults<Account>(data)
  const totalCount = listCount(data)
  const totalPages = listPages(data, pageSize)

  const apply = (setter: (v: string) => void) => (v: string) => {
    setter(v)
    setPage(1)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Chart of Accounts</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col lg:flex-row gap-3 mb-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search code, name or description..."
              className={`${inputClass} pl-9`}
              value={search}
              onChange={(e) => apply(setSearch)(e.target.value)}
            />
          </div>
          <select className={`${inputClass} lg:w-40`} value={typeFilter} onChange={(e) => apply(setTypeFilter)(e.target.value)}>
            <option value="all">All types</option>
            {ACCOUNT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <select className={`${inputClass} lg:w-52`} value={categoryFilter} onChange={(e) => apply(setCategoryFilter)(e.target.value)}>
            <option value="all">All categories</option>
            {ACCOUNT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          <select className={`${inputClass} lg:w-36`} value={activeFilter} onChange={(e) => apply(setActiveFilter)(e.target.value)}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
            <option value="all">All</option>
          </select>
        </div>

        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock error={error} onRetry={() => refetch()} />
        ) : accounts.length === 0 ? (
          <EmptyBlock
            title="No accounts found"
            description={search || typeFilter !== 'all' || categoryFilter !== 'all' ? 'Try changing the filters.' : 'The chart of accounts is empty.'}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50 text-gray-600">
                    <th className="text-left py-3 px-3 font-semibold">Code</th>
                    <th className="text-left py-3 px-3 font-semibold">Account</th>
                    <th className="text-left py-3 px-3 font-semibold">Type</th>
                    <th className="text-left py-3 px-3 font-semibold">Category</th>
                    <th className="text-left py-3 px-3 font-semibold">Normal</th>
                    <th className="text-right py-3 px-3 font-semibold">Balance</th>
                    <th className="text-center py-3 px-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <tr
                      key={a.id}
                      className="border-b hover:bg-gray-50 cursor-pointer"
                      onClick={() => setSelected(a)}
                      title="View account activity"
                    >
                      <td className="py-3 px-3 font-mono">{a.account_code}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-gray-900">{a.account_name}</div>
                        {a.description && <div className="text-xs text-gray-500 truncate max-w-xs">{a.description}</div>}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_BADGES[a.account_type] || 'bg-gray-100 text-gray-700'}`}>
                          {labelOf(ACCOUNT_TYPES, a.account_type)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-gray-600">{labelOf(ACCOUNT_CATEGORIES, a.account_category)}</td>
                      <td className="py-3 px-3 capitalize text-gray-600">{a.normal_balance}</td>
                      <td className="py-3 px-3 text-right font-semibold">{formatCurrency(num(a.current_balance))}</td>
                      <td className="py-3 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${a.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                          {a.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <Pagination
                className="mt-4"
                currentPage={page}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={pageSize}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </CardContent>

      {selected && <AccountActivityPanel account={selected} onClose={() => setSelected(null)} />}
    </Card>
  )
}

function AccountActivityPanel({ account, onClose }: { account: Account; onClose: () => void }) {
  const [entryType, setEntryType] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gl', 'account-transactions', account.id, entryType, startDate, endDate],
    queryFn: () =>
      financeApi.accountTransactions(account.id, {
        entry_type: entryType !== 'all' ? entryType : undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      }),
  })

  const transactions: any[] = data?.transactions ?? []

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex justify-end" onClick={onClose}>
      <div className="bg-white w-full max-w-3xl h-full overflow-y-auto shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-start justify-between z-10">
          <div>
            <p className="text-xs text-gray-500 font-mono">{account.account_code}</p>
            <h2 className="text-lg font-bold text-gray-900">{account.account_name}</h2>
            <p className="text-sm text-gray-500">
              {labelOf(ACCOUNT_TYPES, account.account_type)} · {labelOf(ACCOUNT_CATEGORIES, account.account_category)} · normal {account.normal_balance}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Current Balance', value: data?.current_balance ?? num(account.current_balance) },
              { label: 'Debits (filtered)', value: data?.total_debits ?? 0 },
              { label: 'Credits (filtered)', value: data?.total_credits ?? 0 },
            ].map((s) => (
              <div key={s.label} className="p-3 bg-gray-50 rounded-lg border">
                <p className="text-xs text-gray-500 flex items-center gap-1">{s.label} <StatHint /></p>
                <p className="text-lg font-bold"><StatValue value={s.value} /></p>
              </div>
            ))}
            <div className="p-3 bg-gray-50 rounded-lg border">
              <p className="text-xs text-gray-500">Transactions</p>
              <p className="text-lg font-bold">{data?.transaction_count ?? 0}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select className={inputClass} value={entryType} onChange={(e) => setEntryType(e.target.value)}>
              <option value="all">Debits & credits</option>
              <option value="debit">Debits only</option>
              <option value="credit">Credits only</option>
            </select>
            <input type="date" className={inputClass} value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-label="From date" />
            <input type="date" className={inputClass} value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-label="To date" />
          </div>

          {isLoading ? (
            <LoadingBlock />
          ) : error ? (
            <ErrorBlock error={error} onRetry={() => refetch()} />
          ) : transactions.length === 0 ? (
            <EmptyBlock title="No transactions" description="No ledger lines match these filters." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-50 text-gray-600">
                      <th className="text-left py-2 px-3">Date</th>
                      <th className="text-left py-2 px-3">Reference</th>
                      <th className="text-left py-2 px-3">Description</th>
                      <th className="text-right py-2 px-3">Debit</th>
                      <th className="text-right py-2 px-3">Credit</th>
                      <th className="text-right py-2 px-3">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((t) => (
                      <tr key={t.id} className="border-b">
                        <td className="py-2 px-3 whitespace-nowrap">{formatDate(t.created_at)}</td>
                        <td className="py-2 px-3">
                          <div className="font-mono text-xs">{t.journal_entry_number || t.transaction_number || '-'}</div>
                          {t.journal_entry_status && (
                            <span className={`px-1.5 py-0.5 rounded text-[10px] ${STATUS_BADGES[t.journal_entry_status] || 'bg-gray-100'}`}>
                              {t.journal_entry_status}
                            </span>
                          )}
                          {!t.journal_entry && t.reference_type && (
                            <div className="text-xs text-gray-500">{String(t.reference_type).replace(/_/g, ' ')}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-gray-700">{t.description || '-'}</td>
                        <td className="py-2 px-3 text-right">{t.entry_type === 'debit' ? formatCurrency(num(t.amount)) : ''}</td>
                        <td className="py-2 px-3 text-right">{t.entry_type === 'credit' ? formatCurrency(num(t.amount)) : ''}</td>
                        <td className="py-2 px-3 text-right text-gray-600">{t.balance !== null && t.balance !== undefined ? formatCurrency(num(t.balance)) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(data?.transaction_count ?? 0) > transactions.length && (
                <p className="text-xs text-gray-500">
                  Showing the latest {transactions.length} of {data.transaction_count} lines. Narrow the date range to see older lines.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Journal entries tab
// ---------------------------------------------------------------------------

function JournalTab() {
  const queryClient = useQueryClient()
  const can = useCan()
  const { addToast } = useToast()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [toPost, setToPost] = useState<JournalListRow | null>(null)
  const [toDelete, setToDelete] = useState<JournalListRow | null>(null)
  const askFor = usePrompt()
  const pageSize = 20

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gl', 'journal-entries', page, search, statusFilter, typeFilter, fromDate, toDate],
    queryFn: () =>
      financeApi.journalEntries({
        page,
        size: pageSize,
        search: search || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        reference_type: typeFilter !== 'all' ? typeFilter : undefined,
        entry_date__gte: fromDate || undefined,
        entry_date__lte: toDate || undefined,
      }),
  })

  const entries = listResults<JournalListRow>(data)
  const totalCount = listCount(data)
  const totalPages = listPages(data, pageSize)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['gl'] })

  const postMutation = useMutation({
    mutationFn: (id: number) => financeApi.postJournalEntry(id),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Posted', message: 'Journal entry posted to the ledger.' })
      setToPost(null)
    },
    onError: (err: any) => {
      addToast({ type: 'error', title: 'Could not post', message: err?.message || 'Failed to post journal entry' })
      setToPost(null)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => financeApi.deleteJournalEntry(id),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Deleted', message: 'Draft journal entry deleted.' })
      setToDelete(null)
    },
    onError: (err: any) => {
      addToast({ type: 'error', title: 'Could not delete', message: err?.message || 'Failed to delete journal entry' })
      setToDelete(null)
    },
  })

  // Posted entries are never edited or deleted; they are reversed with an opposite entry.
  const reverseMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => booksApi.reverseEntry(id, reason),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Reversed', message: 'A reversing entry was posted.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not reverse', message: err?.message || 'Please try again.' }),
  })
  const askReverse = async (entry: JournalListRow) => {
    const reason = await askFor({
      title: 'Reverse journal entry',
      message: `Post an opposite entry that cancels ${(entry as any).entry_number}? The original stays on record.`,
      placeholder: 'Reason',
      required: true,
      confirmText: 'Reverse',
    })
    if (reason) reverseMutation.mutate({ id: entry.id, reason })
  }

  const apply = (setter: (v: string) => void) => (v: string) => {
    setter(v)
    setPage(1)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Journal Entries</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search entry no., description, reference..."
              className={`${inputClass} pl-9`}
              value={search}
              onChange={(e) => apply(setSearch)(e.target.value)}
            />
          </div>
          <select className={inputClass} value={statusFilter} onChange={(e) => apply(setStatusFilter)(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="posted">Posted</option>
            <option value="reversed">Reversed</option>
          </select>
          <select className={inputClass} value={typeFilter} onChange={(e) => apply(setTypeFilter)(e.target.value)}>
            <option value="all">All types</option>
            {REFERENCE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <input type="date" className={inputClass} value={fromDate} onChange={(e) => apply(setFromDate)(e.target.value)} aria-label="From date" />
            <input type="date" className={inputClass} value={toDate} onChange={(e) => apply(setToDate)(e.target.value)} aria-label="To date" />
          </div>
        </div>

        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock error={error} onRetry={() => refetch()} />
        ) : entries.length === 0 ? (
          <EmptyBlock title="No journal entries" description="Create one with “New Journal Entry”, or change the filters." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50 text-gray-600">
                    <th className="w-8" />
                    <th className="text-left py-3 px-3 font-semibold">Entry</th>
                    <th className="text-left py-3 px-3 font-semibold">Date</th>
                    <th className="text-left py-3 px-3 font-semibold">Description</th>
                    <th className="text-left py-3 px-3 font-semibold">Type</th>
                    <th className="text-right py-3 px-3 font-semibold">Debits</th>
                    <th className="text-right py-3 px-3 font-semibold">Credits</th>
                    <th className="text-center py-3 px-3 font-semibold">Status</th>
                    <th className="text-right py-3 px-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <Fragment key={e.id}>
                      <tr className="border-b hover:bg-gray-50">
                        <td className="py-3 px-2">
                          <button
                            onClick={() => setExpanded(expanded === e.id ? null : e.id)}
                            className="p-1 rounded hover:bg-gray-200"
                            aria-label={expanded === e.id ? 'Hide lines' : 'Show lines'}
                          >
                            {expanded === e.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </button>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono text-xs font-semibold">{e.entry_number}</div>
                          {e.reference_number && <div className="text-xs text-gray-500">Ref: {e.reference_number}</div>}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">{formatDate(e.entry_date)}</td>
                        <td className="py-3 px-3">
                          <div className="text-gray-900">{e.description}</div>
                          <div className="text-xs text-gray-500">
                            {e.lines_count} lines{e.created_by_name ? ` · by ${e.created_by_name}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-gray-600">{labelOf(REFERENCE_TYPES, e.reference_type)}</td>
                        <td className="py-3 px-3 text-right">{formatCurrency(num(e.total_debits))}</td>
                        <td className="py-3 px-3 text-right">{formatCurrency(num(e.total_credits))}</td>
                        <td className="py-3 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_BADGES[e.status] || 'bg-gray-100'}`}>
                            {e.status}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex justify-end gap-2">
                            {e.status === 'draft' && (
                              <>
                                {can('accounts.post_journalentry') && (
                                <Button size="sm" onClick={() => setToPost(e)} disabled={num(e.total_debits) !== num(e.total_credits)}>
                                  <Send className="h-3.5 w-3.5 mr-1" /> Post
                                </Button>
                                )}
                                {can('accounts.delete_journalentry') && (
                                <Button size="sm" variant="outline" onClick={() => setToDelete(e)} aria-label="Delete draft">
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                </Button>
                                )}
                              </>
                            )}
                            {e.status === 'posted' && can('accounts.post_journalentry') && (
                              <Button size="sm" variant="outline" onClick={() => askReverse(e)} disabled={reverseMutation.isPending}>
                                Reverse
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {expanded === e.id && (
                        <tr className="border-b bg-gray-50/60">
                          <td colSpan={9} className="px-4 py-3">
                            <JournalEntryLines id={e.id} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <Pagination
                className="mt-4"
                currentPage={page}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={pageSize}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </CardContent>

      <ConfirmDialog
        open={!!toPost}
        onClose={() => setToPost(null)}
        onConfirm={() => toPost && postMutation.mutate(toPost.id)}
        title="Post journal entry"
        message={`Post ${toPost?.entry_number}? Its lines will be applied to the account balances and the entry can no longer be edited.`}
        confirmText="Post entry"
        variant="info"
        isLoading={postMutation.isPending}
      />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
        title="Delete draft entry"
        message={`Delete draft ${toDelete?.entry_number}? This cannot be undone.`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </Card>
  )
}

function JournalEntryLines({ id }: { id: number }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gl', 'journal-entry', id],
    queryFn: () => financeApi.journalEntry(id),
  })

  if (isLoading) return <LoadingBlock />
  if (error) return <ErrorBlock error={error} onRetry={() => refetch()} />
  const lines: any[] = data?.transactions ?? []
  if (lines.length === 0) return <EmptyBlock title="This entry has no lines" />

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm bg-white rounded border">
          <thead>
            <tr className="border-b text-gray-600">
              <th className="text-left py-2 px-3">Account</th>
              <th className="text-left py-2 px-3">Description</th>
              <th className="text-right py-2 px-3">Debit</th>
              <th className="text-right py-2 px-3">Credit</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-b last:border-0">
                <td className="py-2 px-3">
                  <span className="font-mono text-xs mr-2">{l.account_code}</span>
                  {l.account_name}
                </td>
                <td className="py-2 px-3 text-gray-600">{l.description || '-'}</td>
                <td className="py-2 px-3 text-right">{l.entry_type === 'debit' ? formatCurrency(num(l.amount)) : ''}</td>
                <td className="py-2 px-3 text-right">{l.entry_type === 'credit' ? formatCurrency(num(l.amount)) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-gray-500">
        <span className={data?.is_balanced ? 'text-green-700' : 'text-red-600'}>
          {data?.is_balanced ? 'Balanced' : 'Not balanced'}
        </span>
        {data?.created_by_name && <span>Created by {data.created_by_name}</span>}
        {data?.posted_at && <span>Posted {formatDateTime(data.posted_at)}{data?.approved_by_name ? ` by ${data.approved_by_name}` : ''}</span>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// New journal entry modal
// ---------------------------------------------------------------------------

function JournalEntryModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const can = useCan()
  const { addToast } = useToast()
  const [entryDate, setEntryDate] = useState(todayISO())
  const [referenceType, setReferenceType] = useState('manual')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [description, setDescription] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([newLine(1), newLine(2)])
  const [nextKey, setNextKey] = useState(3)
  const [submitting, setSubmitting] = useState<null | 'draft' | 'post'>(null)

  const accountsQuery = useQuery({
    queryKey: ['gl', 'active-accounts'],
    queryFn: () => financeApi.accounts({ is_active: true, size: 500, ordering: 'account_code' }),
  })
  const accountOptions = useMemo(
    () =>
      listResults<Account>(accountsQuery.data).map((a) => ({
        value: a.id,
        label: `${a.account_code} - ${a.account_name}`,
        subtitle: labelOf(ACCOUNT_TYPES, a.account_type),
      })),
    [accountsQuery.data]
  )

  const totalDebit = lines.reduce((s, l) => s + (parseFloat(l.debit) || 0), 0)
  const totalCredit = lines.reduce((s, l) => s + (parseFloat(l.credit) || 0), 0)
  const difference = Math.round((totalDebit - totalCredit) * 100) / 100
  const balanced = totalDebit > 0 && difference === 0

  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const validate = (): string | null => {
    if (!entryDate) return 'Enter the entry date.'
    if (!description.trim()) return 'Enter a description.'
    const used = lines.filter((l) => l.account || parseFloat(l.debit) || parseFloat(l.credit))
    if (used.length < 2) return 'A journal entry needs at least two lines.'
    for (let i = 0; i < used.length; i++) {
      const l = used[i]
      const d = parseFloat(l.debit) || 0
      const c = parseFloat(l.credit) || 0
      if (!l.account) return `Choose an account on line ${i + 1}.`
      if ((d > 0) === (c > 0)) return `Line ${i + 1} needs either a debit or a credit amount (not both).`
      if (d < 0 || c < 0) return `Line ${i + 1} has a negative amount.`
    }
    if (!balanced) return 'Total debits must equal total credits.'
    return null
  }

  const submit = async (mode: 'draft' | 'post') => {
    const problem = validate()
    if (problem) {
      addToast({ type: 'warning', title: 'Check the entry', message: problem })
      return
    }
    setSubmitting(mode)
    try {
      const used = lines.filter((l) => l.account && (parseFloat(l.debit) || parseFloat(l.credit)))
      const created = await financeApi.createJournalEntry({
        entry_date: entryDate,
        description: description.trim(),
        reference_type: referenceType,
        reference_number: referenceNumber.trim() || undefined,
        lines: used.map((l) => {
          const d = parseFloat(l.debit) || 0
          return {
            account: l.account as number,
            entry_type: d > 0 ? 'debit' : 'credit',
            amount: (d > 0 ? d : parseFloat(l.credit) || 0).toFixed(2),
            description: l.description.trim() || undefined,
          }
        }),
      })
      if (mode === 'post') {
        try {
          await financeApi.postJournalEntry(created.id)
          addToast({ type: 'success', title: 'Entry posted', message: `${created.entry_number} was created and posted.` })
        } catch (err: any) {
          addToast({
            type: 'warning',
            title: 'Saved as draft',
            message: `${created.entry_number} was created but could not be posted: ${err?.message || 'unknown error'}`,
          })
        }
      } else {
        addToast({ type: 'success', title: 'Draft saved', message: `${created.entry_number} saved as a draft.` })
      }
      queryClient.invalidateQueries({ queryKey: ['gl'] })
      onClose()
    } catch (err: any) {
      const details = err?.errors ? Object.values(err.errors).flat().join(' ') : ''
      addToast({ type: 'error', title: 'Could not save entry', message: details || err?.message || 'Failed to create journal entry' })
    } finally {
      setSubmitting(null)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl max-h-[95vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b">
          <div>
            <h2 className="text-xl font-bold">New Journal Entry</h2>
            <p className="text-sm text-gray-500">Debits must equal credits. Drafts do not affect balances until posted.</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded" aria-label="Close" disabled={!!submitting}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Entry date *</label>
              <input type="date" className={inputClass} value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type *</label>
              <select className={inputClass} value={referenceType} onChange={(e) => setReferenceType(e.target.value)}>
                {REFERENCE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reference number</label>
              <input className={inputClass} value={referenceNumber} maxLength={50} onChange={(e) => setReferenceNumber(e.target.value)} placeholder="Optional" />
            </div>
            <div className="md:col-span-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
              <input className={inputClass} value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} placeholder="What is this entry for?" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-gray-900">Lines</h3>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setLines((prev) => [...prev, newLine(nextKey)])
                  setNextKey((k) => k + 1)
                }}
              >
                <Plus className="h-4 w-4 mr-1" /> Add line
              </Button>
            </div>

            {accountsQuery.error ? (
              <ErrorBlock error={accountsQuery.error} onRetry={() => accountsQuery.refetch()} />
            ) : (
              <div className="space-y-3">
                {lines.map((line, idx) => (
                  <div key={line.key} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-start p-3 border rounded-lg">
                    <div className="md:col-span-4">
                      <SearchableSelect
                        options={accountOptions}
                        value={line.account}
                        onChange={(v) => updateLine(line.key, { account: Number(v) })}
                        placeholder={accountsQuery.isLoading ? 'Loading accounts...' : `Account for line ${idx + 1}`}
                        disabled={accountsQuery.isLoading}
                      />
                    </div>
                    <input
                      className={`${inputClass} md:col-span-3`}
                      placeholder="Line description (optional)"
                      maxLength={200}
                      value={line.description}
                      onChange={(e) => updateLine(line.key, { description: e.target.value })}
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={`${inputClass} md:col-span-2 text-right`}
                      placeholder="Debit"
                      value={line.debit}
                      onChange={(e) => updateLine(line.key, { debit: e.target.value, credit: e.target.value ? '' : line.credit })}
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={`${inputClass} md:col-span-2 text-right`}
                      placeholder="Credit"
                      value={line.credit}
                      onChange={(e) => updateLine(line.key, { credit: e.target.value, debit: e.target.value ? '' : line.debit })}
                    />
                    <div className="md:col-span-1 flex justify-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                        disabled={lines.length <= 2}
                        aria-label="Remove line"
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </div>
                  </div>
                ))}
                {!accountsQuery.isLoading && accountOptions.length === 0 && (
                  <p className="text-sm text-orange-600">No active accounts exist yet - add accounts to the chart of accounts first.</p>
                )}
              </div>
            )}
          </div>

          <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-lg border ${balanced ? 'bg-green-50 border-green-200' : 'bg-yellow-50 border-yellow-200'}`}>
            <div>
              <p className="text-xs text-gray-600">Total debits</p>
              <p className="font-bold">{formatCurrency(totalDebit)}</p>
            </div>
            <div>
              <p className="text-xs text-gray-600">Total credits</p>
              <p className="font-bold">{formatCurrency(totalCredit)}</p>
            </div>
            <div className="flex items-center gap-2">
              {balanced ? (
                <>
                  <CheckCircle className="h-5 w-5 text-green-600" />
                  <span className="font-semibold text-green-700">Balanced</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-5 w-5 text-yellow-600" />
                  <span className="font-semibold text-yellow-800">
                    {totalDebit === 0 && totalCredit === 0 ? 'Enter amounts' : `Difference ${formatCurrency(Math.abs(difference))}`}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 p-5 border-t">
          <Button variant="outline" onClick={onClose} disabled={!!submitting}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={() => submit('draft')} disabled={!!submitting || !balanced}>
            {submitting === 'draft' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Save as Draft
          </Button>
          {can('accounts.post_journalentry') && (
          <Button onClick={() => submit('post')} disabled={!!submitting || !balanced}>
            {submitting === 'post' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Save & Post
          </Button>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Reports tab
// ---------------------------------------------------------------------------

function ReportsTab() {
  const [report, setReport] = useState<'trial-balance' | 'balance-sheet' | 'income-statement'>('trial-balance')

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: 'trial-balance', title: 'Trial Balance', desc: 'Account balances in debit and credit columns', icon: Calculator },
          { id: 'balance-sheet', title: 'Balance Sheet', desc: 'Assets, liabilities and equity', icon: Scale },
          { id: 'income-statement', title: 'Income Statement', desc: 'Revenue, expenses and net profit', icon: BarChart3 },
        ].map((r) => (
          <button
            key={r.id}
            onClick={() => setReport(r.id as typeof report)}
            className={`text-left p-4 rounded-lg border transition-colors ${
              report === r.id ? 'border-primary-500 bg-primary-50' : 'border-gray-200 bg-white hover:bg-gray-50'
            }`}
          >
            <r.icon className="h-6 w-6 text-primary-600 mb-2" />
            <p className="font-semibold text-gray-900">{r.title}</p>
            <p className="text-xs text-gray-500">{r.desc}</p>
          </button>
        ))}
        <Link href="/finance/cash-flow" className="text-left p-4 rounded-lg border border-gray-200 bg-white hover:bg-gray-50">
          <Wallet className="h-6 w-6 text-primary-600 mb-2" />
          <p className="font-semibold text-gray-900">Cash Flow</p>
          <p className="text-xs text-gray-500">Open the cash flow analysis page</p>
        </Link>
      </div>

      {report === 'trial-balance' && <TrialBalanceReport />}
      {report === 'balance-sheet' && <BalanceSheetReport />}
      {report === 'income-statement' && <IncomeStatementReport />}
    </div>
  )
}

function TrialBalanceReport() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gl', 'trial-balance'],
    queryFn: () => financeApi.trialBalance(),
  })
  const rows: any[] = data?.accounts ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>Trial Balance</span>
          {data?.as_of && <span className="text-sm font-normal text-gray-500">As of {formatDate(data.as_of)}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock error={error} onRetry={() => refetch()} />
        ) : rows.length === 0 ? (
          <EmptyBlock title="No balances yet" description="No account currently carries a balance." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50 text-gray-600">
                    <th className="text-left py-2 px-3">Code</th>
                    <th className="text-left py-2 px-3">Account</th>
                    <th className="text-left py-2 px-3">Type</th>
                    <th className="text-right py-2 px-3">Debit</th>
                    <th className="text-right py-2 px-3">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b">
                      <td className="py-2 px-3 font-mono">{r.account_code}</td>
                      <td className="py-2 px-3">{r.account_name}</td>
                      <td className="py-2 px-3 text-gray-600">{labelOf(ACCOUNT_TYPES, r.account_type)}</td>
                      <td className="py-2 px-3 text-right">{r.debit ? formatCurrency(r.debit) : ''}</td>
                      <td className="py-2 px-3 text-right">{r.credit ? formatCurrency(r.credit) : ''}</td>
                    </tr>
                  ))}
                  <tr className="font-bold bg-gray-50">
                    <td className="py-3 px-3" colSpan={3}>Totals</td>
                    <td className="py-3 px-3 text-right">{formatCurrency(data.total_debit)}</td>
                    <td className="py-3 px-3 text-right">{formatCurrency(data.total_credit)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <BalanceNote balanced={data.is_balanced} difference={data.difference} label="Debits and credits" />
          </>
        )}
      </CardContent>
    </Card>
  )
}

function BalanceNote({ balanced, difference, label }: { balanced: boolean; difference: number; label: string }) {
  return balanced ? (
    <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800 flex items-center gap-2">
      <CheckCircle className="h-4 w-4" /> {label} balance.
    </div>
  ) : (
    <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800 flex items-center gap-2">
      <AlertTriangle className="h-4 w-4" /> {label} are out of balance by {formatCurrency(Math.abs(difference || 0))}.
    </div>
  )
}

function StatementSection({ title, section, color }: { title: string; section: any; color: string }) {
  const categories: any[] = section?.categories ?? []
  return (
    <div>
      <h3 className={`font-bold text-lg mb-3 ${color}`}>{title}</h3>
      {categories.length === 0 ? (
        <p className="text-sm text-gray-500 mb-3">No accounts.</p>
      ) : (
        categories.map((cat) => (
          <div key={cat.category} className="mb-4">
            <h4 className="font-semibold text-gray-800 mb-1">{cat.label}</h4>
            <div className="space-y-1 ml-3">
              {(cat.accounts ?? []).map((a: any) => (
                <div key={a.account_code} className="flex justify-between gap-3 text-sm">
                  <span className="text-gray-700">
                    <span className="font-mono text-xs mr-2">{a.account_code}</span>
                    {a.account_name}
                  </span>
                  <span>{formatCurrency(a.balance)}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-between text-sm font-semibold border-t mt-1 pt-1 ml-3">
              <span>Total {cat.label}</span>
              <span>{formatCurrency(cat.total)}</span>
            </div>
          </div>
        ))
      )}
    </div>
  )
}

function BalanceSheetReport() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gl', 'balance-sheet'],
    queryFn: () => financeApi.balanceSheet(),
  })

  const empty =
    data &&
    (data.assets?.categories?.length ?? 0) === 0 &&
    (data.liabilities?.categories?.length ?? 0) === 0 &&
    (data.equity?.categories?.length ?? 0) === 0

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>Balance Sheet</span>
          {data?.as_of && <span className="text-sm font-normal text-gray-500">As of {formatDate(data.as_of)}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock error={error} onRetry={() => refetch()} />
        ) : empty ? (
          <EmptyBlock title="No balance sheet accounts" description="Add asset, liability and equity accounts to the chart of accounts." />
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div>
                <StatementSection title="ASSETS" section={data.assets} color="text-green-700" />
                <div className="flex justify-between font-bold text-lg border-t-2 pt-2">
                  <span>Total Assets</span>
                  <span>{formatCurrency(data.total_assets)}</span>
                </div>
              </div>
              <div>
                <StatementSection title="LIABILITIES" section={data.liabilities} color="text-red-700" />
                <div className="flex justify-between font-semibold border-t pt-2 mb-6">
                  <span>Total Liabilities</span>
                  <span>{formatCurrency(data.total_liabilities)}</span>
                </div>
                <StatementSection title="EQUITY" section={data.equity} color="text-purple-700" />
                <div className="flex justify-between text-sm ml-3 mb-1">
                  <span className="text-gray-700">Current period earnings (revenue less expenses)</span>
                  <span>{formatCurrency(data.current_period_earnings)}</span>
                </div>
                <div className="flex justify-between font-semibold border-t pt-2">
                  <span>Total Equity</span>
                  <span>{formatCurrency(data.total_equity)}</span>
                </div>
                <div className="flex justify-between font-bold text-lg border-t-2 pt-2 mt-4">
                  <span>Total Liabilities & Equity</span>
                  <span>{formatCurrency(data.total_liabilities_and_equity)}</span>
                </div>
              </div>
            </div>
            <BalanceNote balanced={data.is_balanced} difference={data.difference} label="Assets and liabilities + equity" />
          </>
        )}
      </CardContent>
    </Card>
  )
}

function IncomeStatementReport() {
  const [period, setPeriod] = useState<string>('ytd')
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gl', 'income-statement', period],
    queryFn: () => financeApi.profitLoss({ period }),
  })

  const Row = ({ label, value, bold, negative }: { label: string; value: number; bold?: boolean; negative?: boolean }) => (
    <div className={`flex justify-between gap-3 py-1 ${bold ? 'font-semibold border-t pt-2' : 'text-sm ml-3'}`}>
      <span>{label}</span>
      <span className={negative ? 'text-red-700' : ''}>{formatCurrency(value || 0)}</span>
    </div>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>Income Statement</span>
          <select className={`${inputClass} w-auto`} value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIOD_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock error={error} onRetry={() => refetch()} />
        ) : !data ? (
          <EmptyBlock title="No data for this period" />
        ) : (
          <div className="max-w-2xl space-y-5">
            {data.period?.start && (
              <p className="text-sm text-gray-500">
                {formatDate(data.period.start)} - {formatDate(data.period.end)}
              </p>
            )}
            <div>
              <h3 className="font-bold text-blue-700 mb-1">REVENUE</h3>
              <Row label="Direct sales (customer PRFs)" value={data.revenue?.direct_sales ?? data.revenue?.substore_sales} />
              <Row label="Lube bay lubricants & filters" value={data.revenue?.lubebay_products ?? 0} />
              <Row label="Lube bay services" value={data.revenue?.lubebay_services} />
              <Row label="Car wash" value={data.revenue?.car_wash ?? 0} />
              <Row label="Total revenue" value={data.revenue?.total} bold />
            </div>
            <div>
              <Row label="Cost of goods sold" value={data.cost_of_goods_sold} negative />
              <Row label="Gross profit" value={data.gross_profit} bold />
            </div>
            <div>
              <h3 className="font-bold text-orange-700 mb-1">OPERATING EXPENSES</h3>
              <Row label="Salaries" value={data.operating_expenses?.salaries} />
              <Row label="Rent & service charge" value={data.operating_expenses?.rent} />
              <Row label="Utilities" value={data.operating_expenses?.utilities} />
              <Row label="Marketing" value={data.operating_expenses?.marketing} />
              <Row label="Other" value={data.operating_expenses?.other} />
              <Row label="Lube bay expenses" value={data.operating_expenses?.lubebay} />
              <Row label="Car wash expenses" value={data.operating_expenses?.car_wash ?? 0} />
              <Row label="Fleet fuel" value={data.operating_expenses?.fleet_fuel ?? 0} />
              <Row label="Trip expenses" value={data.operating_expenses?.fleet_trips ?? 0} />
              <Row label="Maintenance" value={data.operating_expenses?.maintenance ?? 0} />
              <Row label="Total operating expenses" value={data.operating_expenses?.total} bold />
            </div>
            <div>
              <Row label="Operating income" value={data.operating_income} bold />
              <div className={`flex justify-between font-bold text-lg border-t-2 pt-2 mt-2 ${data.net_profit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                <span>Net profit</span>
                <span>{formatCurrency(data.net_profit || 0)}</span>
              </div>
              <p className="text-sm text-gray-500 mt-1">Net margin {(data.profit_margin || 0).toFixed(1)}%</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}


// ---------------------------------------------------------------------------
// New account (chart of accounts)
// ---------------------------------------------------------------------------

const CATEGORY_TYPES: Record<string, string[]> = {
  asset: ['current_assets', 'fixed_assets', 'inventory', 'accounts_receivable', 'cash_bank'],
  liability: ['current_liabilities', 'long_term_liabilities', 'accounts_payable'],
  equity: ['owners_equity', 'retained_earnings'],
  revenue: ['sales_revenue', 'service_revenue', 'other_revenue'],
  expense: ['cost_of_goods_sold', 'operating_expenses', 'administrative_expenses'],
}

function AccountModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [form, setForm] = useState({
    account_code: '',
    account_name: '',
    account_type: 'asset',
    account_category: 'cash_bank',
    description: '',
    opening_balance: '',
  })
  const normalBalance = ['asset', 'expense'].includes(form.account_type) ? 'debit' : 'credit'

  const createMutation = useMutation({
    mutationFn: () => {
      const opening = form.opening_balance ? Number(form.opening_balance) : 0
      return apiClient.post('/accounts/', {
        account_code: form.account_code.trim(),
        account_name: form.account_name.trim(),
        account_type: form.account_type,
        account_category: form.account_category,
        normal_balance: normalBalance,
        description: form.description.trim() || null,
        opening_balance: opening,
        current_balance: opening,
        is_active: true,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gl'] })
      queryClient.invalidateQueries({ queryKey: ['finance'] })
      addToast({ type: 'success', title: 'Account created', message: `${form.account_code} - ${form.account_name}` })
      onClose()
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not create account', message: err?.message || 'Failed to create account' }),
  })

  const submit = () => {
    if (!form.account_code.trim() || !form.account_name.trim()) {
      addToast({ type: 'warning', title: 'Missing details', message: 'Enter an account code and name.' })
      return
    }
    if (form.opening_balance && Number.isNaN(Number(form.opening_balance))) {
      addToast({ type: 'warning', title: 'Invalid amount', message: 'Opening balance must be a number.' })
      return
    }
    createMutation.mutate()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900">New Account</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Account code *</label>
            <input className={inputClass} value={form.account_code} onChange={(e) => setForm({ ...form, account_code: e.target.value })} placeholder="e.g. 1010" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Account name *</label>
            <input className={inputClass} value={form.account_name} onChange={(e) => setForm({ ...form, account_name: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <select
              className={inputClass}
              value={form.account_type}
              onChange={(e) => setForm({ ...form, account_type: e.target.value, account_category: CATEGORY_TYPES[e.target.value][0] })}
            >
              {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select className={inputClass} value={form.account_category} onChange={(e) => setForm({ ...form, account_category: e.target.value })}>
              {ACCOUNT_CATEGORIES.filter((c) => CATEGORY_TYPES[form.account_type].includes(c.value)).map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Opening balance (₦)</label>
            <input type="number" step="0.01" className={inputClass} value={form.opening_balance} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} placeholder="0.00" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Normal balance</label>
            <p className="px-3 py-2 text-sm text-gray-700 bg-gray-50 rounded-md capitalize">{normalBalance}</p>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea rows={2} className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button className="flex-1" onClick={submit} disabled={createMutation.isPending}>
            {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create Account'}
          </Button>
        </div>
      </div>
    </div>
  )
}
