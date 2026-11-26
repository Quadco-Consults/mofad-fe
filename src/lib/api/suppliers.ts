import apiClient from '@/lib/apiClient'

// Typed helpers for the supplier ledger endpoints (modules/suppliers/views.py).
// Suppliers are matched to PROs / payments / vouchers by normalised name - see
// modules/suppliers/matching.py in the backend.

export interface Paginator {
  count: number
  page: number
  page_size: number
  total_pages: number
  next_page_number: number | null
  previous_page_number: number | null
}

export interface SupplierLedgerFigures {
  purchase_count: number
  payment_count: number
  transaction_count: number
  total_ordered: number
  ytd_ordered: number
  total_paid: number
  ytd_paid: number
  outstanding: number
  pending_order_count: number
  pending_order_value: number
  last_transaction_date: string | null
}

export interface SupplierLedgerRow extends SupplierLedgerFigures {
  id: number
  name: string
  contact_person: string | null
  email: string | null
  phone: string | null
  supplier_type: string
  status: string
}

export interface SupplierLedgerTotals {
  supplier_count: number
  total_ordered: number
  ytd_ordered: number
  total_paid: number
  ytd_paid: number
  outstanding: number
  pending_order_value: number
  transaction_count: number
  pending_order_count: number
}

export interface SupplierLedgerUnmatched {
  names: string[]
  purchase_count: number
  payment_count: number
  total_ordered: number
  total_paid: number
  outstanding: number
}

export interface SupplierLedgerSummaryResponse {
  paginator: Paginator
  results: SupplierLedgerRow[]
  totals: SupplierLedgerTotals
  unmatched: SupplierLedgerUnmatched[]
}

export type SupplierLedgerEntryType = 'purchase' | 'payment' | 'payment_voucher' | 'pro_payment'

export interface SupplierLedgerEntry {
  id: string
  entry_type: SupplierLedgerEntryType
  date: string | null
  reference: string | null
  description: string | null
  pro_id?: number | null
  pro_number?: string | null
  memo_id?: number | null
  memo_number?: string | null
  status: string | null
  payment_method?: string | null
  transaction_reference?: string | null
  recorded_name: string | null
  debit: number
  credit: number
  balance: number
}

export interface SupplierLedgerResponse {
  supplier: {
    id: number
    name: string
    contact_person: string | null
    email: string | null
    phone: string | null
    supplier_type: string
    status: string
    payment_terms: string
    credit_limit: number
  }
  summary: SupplierLedgerFigures
  opening_balance: number
  closing_balance: number
  paginator: Paginator
  results: SupplierLedgerEntry[]
}

export function getSupplierLedgerSummary(params: {
  search?: string
  status?: string
  supplier_type?: string
  has_activity?: boolean
  ordering?: string
  page?: number
  size?: number
}): Promise<SupplierLedgerSummaryResponse> {
  return apiClient.get<SupplierLedgerSummaryResponse>('/suppliers/ledger-summary/', {
    ...params,
    search: params.search || undefined,
    status: params.status && params.status !== 'all' ? params.status : undefined,
    supplier_type: params.supplier_type && params.supplier_type !== 'all' ? params.supplier_type : undefined,
    has_activity: params.has_activity ? 'true' : undefined,
  })
}

export function getSupplierLedger(
  supplierId: number | string,
  params: {
    start_date?: string
    end_date?: string
    entry_type?: SupplierLedgerEntryType | ''
    search?: string
    page?: number
    size?: number
  } = {}
): Promise<SupplierLedgerResponse> {
  return apiClient.get<SupplierLedgerResponse>(`/suppliers/${supplierId}/ledger/`, {
    ...params,
    start_date: params.start_date || undefined,
    end_date: params.end_date || undefined,
    entry_type: params.entry_type || undefined,
    search: params.search || undefined,
  })
}

export const LEDGER_ENTRY_LABELS: Record<SupplierLedgerEntryType, string> = {
  purchase: 'Purchase (PRO)',
  payment: 'Payment',
  payment_voucher: 'Payment Voucher',
  pro_payment: 'Paid on PRO',
}
