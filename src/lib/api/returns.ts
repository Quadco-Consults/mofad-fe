import apiClient from '@/lib/apiClient'

// Typed helpers for customer returns (modules/returns) and PRF reversal requests
// (modules/orders, served at /prf-reversal-requests/).

export interface Paginated<T> {
  results: T[]
  paginator: {
    count: number
    page: number
    page_size: number
    total_pages: number
  }
}

// ---------------------------------------------------------------- customer returns

export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'received' | 'refunded' | 'closed'
export type ReturnCondition = 'resellable' | 'damaged'
export type RefundMethod = 'account_credit' | 'cash' | 'bank_transfer'

export const RETURN_REASONS: { value: string; label: string }[] = [
  { value: 'defective', label: 'Product defective' },
  { value: 'wrong_item', label: 'Wrong item delivered' },
  { value: 'excess_quantity', label: 'Excess quantity' },
  { value: 'changed_mind', label: 'Customer changed mind' },
  { value: 'damaged_delivery', label: 'Damaged during delivery' },
  { value: 'expired', label: 'Product expired' },
  { value: 'other', label: 'Other' },
]

export const REFUND_METHODS: { value: RefundMethod; label: string }[] = [
  { value: 'account_credit', label: 'Credit to customer account' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
]

export interface CustomerReturnItem {
  id: number
  prf_item: number
  product: number
  product_name: string
  product_code: string | null
  unit_of_measure: string | null
  quantity: string
  quantity_issued: string
  unit_price: string
  line_total: string
  condition: ReturnCondition
  notes: string
  stock_transaction: number | null
  restocked: boolean
}

export interface CustomerReturn {
  id: number
  return_number: string
  customer: number
  customer_name: string
  customer_code: string
  source_prf: number
  prf_number: string
  invoice_number: string | null
  reason: string
  reason_display: string
  reason_details: string
  status: ReturnStatus
  status_display: string
  total_value: string
  total_quantity: string
  has_damaged_items: boolean
  items: CustomerReturnItem[]
  warehouse: number | null
  warehouse_name: string | null
  requested_by_name: string | null
  approved_by_name: string | null
  approved_at: string | null
  rejected_at: string | null
  rejection_reason: string
  received_by_name: string | null
  received_at: string | null
  refund_method: RefundMethod | ''
  refund_method_display: string
  refund_amount: string | null
  refund_reference: string
  refunded_at: string | null
  closed_at: string | null
  notes: string
  created_at: string
  // detail only
  refunded_by_name?: string | null
  closed_by_name?: string | null
  rejected_by_name?: string | null
  customer_transaction_reference?: string | null
}

export interface CustomerReturnSummary {
  total: number
  total_value: number
  total_refunded: number
  this_month: number
  refunded_this_month: number
  awaiting_action: number
  by_status: Record<ReturnStatus, { count: number; value: number }>
}

export interface EligiblePrf {
  id: number
  prf_number: string
  title: string | null
  invoice_number: string | null
  status: string
  is_reversed: boolean
  estimated_total: number
  customer_name: string | null
  delivery_location: number | null
  delivery_location_name: string | null
}

export interface PrfReturnLine {
  prf_item: number
  product: number
  product_name: string | null
  unit_price: number
  quantity_issued: number
  quantity_returned: number
  quantity_returnable: number
}

export interface PrfReturnLines {
  prf: number
  prf_number: string
  is_reversed: boolean
  customer: number | null
  customer_name: string | null
  delivery_location: number | null
  lines: PrfReturnLine[]
}

export interface CreateCustomerReturn {
  source_prf: number
  reason: string
  reason_details?: string
  notes?: string
  warehouse?: number | null
  items: { product: number; quantity: number; condition: ReturnCondition; notes?: string }[]
}

const RETURNS = '/customer-returns/'

export const returnsApi = {
  list: (params: Record<string, any>) => apiClient.get<Paginated<CustomerReturn>>(RETURNS, params),
  get: (id: number) => apiClient.get<CustomerReturn>(`${RETURNS}${id}/`),
  summary: () => apiClient.get<CustomerReturnSummary>(`${RETURNS}summary/`),
  eligiblePrfs: (search?: string) =>
    apiClient.get<EligiblePrf[]>(`${RETURNS}eligible-prfs/`, search ? { search } : undefined),
  prfLines: (prf: number) => apiClient.get<PrfReturnLines>(`${RETURNS}prf-lines/`, { prf }),
  create: (body: CreateCustomerReturn) => apiClient.post<CustomerReturn>(RETURNS, body),
  remove: (id: number) => apiClient.delete(`${RETURNS}${id}/`),
  approve: (id: number, notes?: string) => apiClient.post<CustomerReturn>(`${RETURNS}${id}/approve/`, { notes: notes || '' }),
  reject: (id: number, reason: string) => apiClient.post<CustomerReturn>(`${RETURNS}${id}/reject/`, { reason }),
  receive: (id: number, body: { warehouse?: number | null; notes?: string }) =>
    apiClient.post<CustomerReturn>(`${RETURNS}${id}/receive/`, body),
  refund: (
    id: number,
    body: { refund_method: RefundMethod; refund_amount?: number | null; refund_reference?: string; notes?: string },
  ) => apiClient.post<CustomerReturn>(`${RETURNS}${id}/refund/`, body),
  close: (id: number, notes?: string) => apiClient.post<CustomerReturn>(`${RETURNS}${id}/close/`, { notes: notes || '' }),
}

// ---------------------------------------------------------------- reversal requests

export type ReversalStatus = 'pending' | 'approved' | 'declined'

export interface PrfReversalRequest {
  id: number
  request_number: string
  prf: number
  prf_number: string
  prf_title: string | null
  prf_status: string
  prf_is_reversed: boolean
  prf_goods_issued: boolean
  reversal_type: 'standard' | 'manager_approval' | 'admin_override' | null
  customer_name: string | null
  amount: string
  reason: string
  notes: string
  status: ReversalStatus
  requested_by: number | null
  requested_by_name: string | null
  requested_by_department: string | null
  requested_at: string
  decided_by: number | null
  decided_by_name: string | null
  decided_at: string | null
  decision_notes: string
}

interface CountAmount {
  count: number
  amount: number
}

interface MonthWindow {
  requested_count: number
  requested_amount: number
  approved_count: number
  approved_amount: number
}

export interface ReversalSummary {
  total: CountAmount
  pending: CountAmount
  approved: CountAmount
  declined: CountAmount
  this_month: MonthWindow
  last_month: MonthWindow
  approved_amount_trend_pct: number | null
  approved_today: number
  declined_today: number
  can_decide: boolean
}

const REVERSALS = '/prf-reversal-requests/'

export const reversalsApi = {
  list: (params: Record<string, any>) => apiClient.get<Paginated<PrfReversalRequest>>(REVERSALS, params),
  summary: () => apiClient.get<ReversalSummary>(`${REVERSALS}summary/`),
  create: (body: { prf: number; reason: string; notes?: string }) =>
    apiClient.post<PrfReversalRequest>(REVERSALS, body),
  approve: (id: number, notes?: string) =>
    apiClient.post<PrfReversalRequest>(`${REVERSALS}${id}/approve/`, { notes: notes || '' }),
  decline: (id: number, reason: string) =>
    apiClient.post<PrfReversalRequest>(`${REVERSALS}${id}/decline/`, { reason }),
}
