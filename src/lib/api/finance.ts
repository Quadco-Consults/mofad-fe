/**
 * Typed helpers for the finance, accounts and reports endpoints.
 *
 * These go through the generic apiClient.get/post so errors reach the caller
 * (the older typed report methods in apiClient swallow errors and return zeros).
 */
import apiClient from '@/lib/apiClient'

export type ReportPeriod =
  | 'monthly'
  | 'last_month'
  | 'quarterly'
  | 'last_quarter'
  | 'half_year'
  | 'ytd'
  | 'annual'
  | 'last_30_days'
  | 'last_90_days'

export const PERIOD_OPTIONS: { value: ReportPeriod; label: string }[] = [
  { value: 'monthly', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'quarterly', label: 'This quarter' },
  { value: 'last_quarter', label: 'Last quarter' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'last_90_days', label: 'Last 90 days' },
]

/** Query params understood by every /reports/* endpoint. */
export interface ReportRangeParams {
  period?: ReportPeriod | string
  start_date?: string
  end_date?: string
  year?: number
  month?: number
}

function clean(params?: Record<string, any>) {
  if (!params) return undefined
  const out: Record<string, any> = {}
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') out[k] = v
  })
  return out
}

export function listResults<T = any>(data: any): T[] {
  if (!data) return []
  if (Array.isArray(data)) return data
  if (Array.isArray(data.results)) return data.results
  return []
}

export function listCount(data: any): number {
  return data?.paginator?.count ?? data?.count ?? listResults(data).length
}

export function listPages(data: any, pageSize: number): number {
  return data?.paginator?.total_pages ?? Math.max(1, Math.ceil(listCount(data) / pageSize))
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export interface ProfitLoss {
  period: { start: string; end: string }
  /** Sales only - customer payments are cash collection (see the cash-flow report), not revenue. */
  revenue: { substore_sales: number; lubebay_services: number; total: number; direct_sales?: number; lubebay_products?: number; car_wash?: number }
  cost_of_goods_sold: number
  gross_profit: number
  operating_expenses: {
    salaries: number
    rent: number
    utilities: number
    marketing: number
    other: number
    /** Approved lube-bay expenses (LubebayExpense register). */
    lubebay: number
    car_wash?: number
    fleet_fuel?: number
    fleet_trips?: number
    maintenance?: number
    total: number
  }
  operating_income: number
  other_expenses: number
  net_profit: number
  profit_margin: number
  monthly_breakdown: { month: string; month_key: string; revenue: number; expenses: number; profit: number }[]
}

export interface CashFlowReport {
  period: string
  date_range: { start: string; end: string }
  cash_inflows: { total: number; count: number }
  cash_outflows: { total: number; count: number }
  net_cash_flow: number
  monthly_trend: { month: string; payment_type: string; total: number }[]
  monthly: { month_key: string; month: string; inflow: number; outflow: number; net: number }[]
  by_reference: { payment_type: string; reference_type: string; total: number; count: number }[]
  cash_balance: number
  cash_account_count: number
}

export interface AgingBucket {
  key: string
  label: string
  amount: number
  count: number
}

export interface ARCustomerRow {
  customer_id: number
  customer_code: string
  name: string
  phone: string | null
  email: string | null
  payment_terms: string | null
  credit_limit: number
  current_balance: number
  outstanding: number
  oldest_days: number
  document_count: number
  buckets: Record<string, number>
}

export interface ARDocument {
  type: 'prf' | 'opening_balance'
  id: number | null
  reference: string
  prf_number: string | null
  description: string
  date: string | null
  document_total: number
  outstanding: number
  age_days: number
  bucket: string
  days_overdue: number | null
  customer_id: number
  customer_name: string
}

export interface ARAging {
  as_of: string
  basis: string
  total_outstanding: number
  overdue_over_30: number
  customer_count: number
  document_count: number
  buckets: AgingBucket[]
  sales_last_90_days: number
  dso_days: number | null
  collected_last_30_days: number
  customers: ARCustomerRow[]
  documents: ARDocument[]
}

export interface APSupplierRow {
  supplier_name: string
  supplier_id: number | null
  contact_person: string | null
  phone: string | null
  email: string | null
  outstanding: number
  in_payment: number
  buckets: Record<string, number>
  document_count: number
  next_due_date: string | null
}

export interface APDocument {
  id: number
  pro_number: string
  title: string
  supplier_name: string
  status: string
  delivery_status: string
  date: string
  payment_terms: string
  terms_days: number | null
  due_date: string
  days_overdue: number
  days_until_due: number
  bucket: string
  total_amount: number
  paid_amount: number
  outstanding: number
  in_payment: number
}

export interface APAging {
  as_of: string
  basis: string
  total_outstanding: number
  overdue: number
  in_payment: number
  supplier_count: number
  document_count: number
  buckets: AgingBucket[]
  paid_this_month: number
  purchases_last_90_days: number
  dpo_days: number | null
  suppliers: APSupplierRow[]
  documents: APDocument[]
  recent_payments: {
    id: number
    payment_number: string
    supplier_name: string | null
    pro_number: string | null
    amount: number
    payment_date: string | null
    payment_method: string
    status: string
  }[]
}

export const financeApi = {
  profitLoss: (params?: ReportRangeParams) =>
    apiClient.get<ProfitLoss>('/reports/profit-loss/', clean(params)),
  cashFlow: (params?: ReportRangeParams) =>
    apiClient.get<CashFlowReport>('/reports/cash-flow/', clean(params)),
  arAging: (params?: { search?: string; customer?: number }) =>
    apiClient.get<ARAging>('/reports/ar-aging/', clean(params)),
  apAging: (params?: { search?: string }) =>
    apiClient.get<APAging>('/reports/ap-aging/', clean(params)),
  report: (path: string, params?: ReportRangeParams & Record<string, any>) =>
    apiClient.get<any>(`/reports/${path.replace(/^\/|\/$/g, '')}/`, clean(params)),

  // Chart of accounts and statements
  accounts: (params?: Record<string, any>) => apiClient.get<any>('/accounts/', clean(params)),
  accountSummary: () =>
    apiClient.get<{
      by_type: Record<string, { total: number; count: number }>
      cash_and_bank: number
      accounts_receivable: number
      accounts_payable: number
      account_count: number
    }>('/accounts/summary/'),
  trialBalance: () => apiClient.get<any>('/accounts/trial-balance/'),
  balanceSheet: () => apiClient.get<any>('/accounts/balance-sheet/'),
  accountTransactions: (id: number, params?: Record<string, any>) =>
    apiClient.get<any>(`/accounts/${id}/transactions/`, clean(params)),
  sageAccount: () => apiClient.get<{ account: any | null; summary: any | null }>('/accounts/sage/'),

  // Journal entries
  journalEntries: (params?: Record<string, any>) => apiClient.get<any>('/journal-entries/', clean(params)),
  journalEntry: (id: number) => apiClient.get<any>(`/journal-entries/${id}/`),
  createJournalEntry: (body: {
    entry_date: string
    description: string
    reference_type: string
    reference_number?: string
    lines: { account: number; entry_type: 'debit' | 'credit'; amount: string; description?: string }[]
  }) => apiClient.post<any>('/journal-entries/', body),
  postJournalEntry: (id: number) => apiClient.post<any>(`/journal-entries/${id}/post/`),
  deleteJournalEntry: (id: number) => apiClient.delete<any>(`/journal-entries/${id}/`),

  // Expenses
  expenseSummary: (params?: Record<string, any>) => apiClient.get<any>('/expenses/summary/', clean(params)),
}

/** Month index -> short label, used where the backend gives YYYY-MM keys. */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  if (!y || !m) return key
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
}

export function pctChange(current: number, previous: number): number | null {
  if (!previous) return null
  return ((current - previous) / Math.abs(previous)) * 100
}
