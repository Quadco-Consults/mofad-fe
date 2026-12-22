/**
 * Books of account (owner, 2026-12-02): finance settings, bank accounts, customer invoices and the
 * IFRS statements drawn from the general ledger.
 */
import apiClient from '@/lib/apiClient'

const clean = (params?: Record<string, any>) =>
  Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''))

const unwrap = (data: any) => (data && typeof data === 'object' && 'data' in data && !('results' in data) ? data.data : data)
const list = (data: any): any[] => {
  const d = unwrap(data)
  return Array.isArray(d) ? d : d?.results ?? d?.data?.results ?? []
}

export interface FinanceSettings {
  books_start_date: string | null
  locked_until: string | null
  vat_rate: string
  prices_include_vat: boolean
  vat_on_outlet_sales: boolean
  default_bank: number | null
  default_bank_name: string | null
  invoice_due_days: number
  company_name: string
  company_address: string
  company_tin: string
  company_vat_number: string
  company_email: string
  company_phone: string
  einvoicing_enabled: boolean
  nrs_business_id: string
  nrs_service_id: string
  einvoicing_start_date: string | null
  nrs_invoice_type_code: string
  nrs_credit_note_type_code: string
  company_city: string
  company_state_code: string
  company_lga_code: string
  company_postal_zone: string
  business_description: string
}

export interface NrsConnection {
  base_url: string
  api_key_set: boolean
  api_secret_set: boolean
  crypto_keys: string
  reachable: boolean | null
  authenticated: boolean | null
  message: string
  invoice_types?: { code: string; value: string }[]
}

export interface NrsSendResult { accepted: number; rejected: number; waiting: number; payments_reported: number }

export type NrsStatus = 'not_sent' | 'pending' | 'accepted' | 'rejected'

/** What the NRS (Merchant Buyer Solution) returns for an invoice or credit note. */
export interface NrsFields {
  irn: string
  nrs_status: NrsStatus
  nrs_status_display: string
  nrs_qr: string
  nrs_submitted_at: string | null
  nrs_validated_at: string | null
  nrs_error: string
  nrs_attempts: number
  nrs_last_attempt_at: string | null
  nrs_payment_status: string
  nrs_problems: string[] | null
}

export interface ReadinessList { count: number; items: { id: number; name: string; code: string | null }[] }

export interface EInvoicingReadiness {
  enabled: boolean
  company: string[]
  products_without_hs_code: ReadinessList
  business_customers_without_tin: ReadinessList
  invoiced_customers_without_address: ReadinessList
  invoices_without_irn: number
  business_customers_without_email: ReadinessList
  connection: string[]
  queue: { pending: number; accepted: number; rejected: number }
}

export interface CreditNote extends NrsFields {
  id: number
  credit_note_number: string
  invoice: number
  invoice_number: string
  customer: number
  customer_name: string
  credit_date: string
  reason: string
  subtotal: string
  vat_amount: string
  total: string
  against_revenue: boolean
  lines: { id: number; invoice_line: number; description: string; quantity: string; unit_price: string; net_amount: string; vat_amount: string; total: string }[]
}

export interface BankAccount {
  id: number
  name: string
  bank_name: string
  account_number: string
  account_name: string
  currency: string
  is_active: boolean
  notes: string
  ledger_account: number
  ledger_code: string
  balance: string
}

export interface Invoice extends NrsFields {
  id: number
  invoice_number: string
  customer: number
  customer_name: string
  prf: number | null
  prf_number: string | null
  invoice_date: string
  due_date: string
  status: 'issued' | 'partially_paid' | 'paid' | 'credited' | 'void'
  status_display: string
  subtotal: string
  vat_rate: string
  vat_amount: string
  total: string
  amount_paid: string
  amount_credited: string
  balance_due: string
  is_overdue: boolean
  revenue_recognised: boolean
  void_reason: string
  lines: { id: number; product: number | null; hs_code: string; description: string; quantity: string; credited_quantity: string; unit_price: string; net_amount: string; vat_amount: string; total: string }[]
  payments: { id: number; lodgement_number: string; reference: string; amount: string; payment_date: string }[]
  credit_notes: { id: number; credit_note_number: string; credit_date: string; reason: string; total: string; irn: string; nrs_status: NrsStatus; nrs_error?: string }[]
}

export const booksApi = {
  settings: async (): Promise<FinanceSettings> => unwrap(await apiClient.get('/finance-settings/')),
  updateSettings: async (data: Partial<FinanceSettings>): Promise<FinanceSettings> =>
    unwrap(await apiClient.patch('/finance-settings/update/', data)),
  syncLedger: async (): Promise<{ posted: Record<string, number> }> => unwrap(await apiClient.post('/finance-settings/sync-ledger/', {})),

  bankAccounts: async (): Promise<BankAccount[]> => list(await apiClient.get('/bank-accounts/', { page_size: 200 })),
  createBankAccount: async (data: Partial<BankAccount>) => unwrap(await apiClient.post('/bank-accounts/', data)),
  updateBankAccount: async (id: number, data: Partial<BankAccount>) => unwrap(await apiClient.patch(`/bank-accounts/${id}/`, data)),

  invoices: async (params?: Record<string, any>) => {
    const d = unwrap(await apiClient.get('/invoices/', clean(params)))
    return { results: list(d) as Invoice[], count: d?.paginator?.count ?? d?.count ?? list(d).length }
  },
  invoice: async (id: number | string): Promise<Invoice> => unwrap(await apiClient.get(`/invoices/${id}/`)),
  invoiceSummary: async () => unwrap(await apiClient.get('/invoices/summary/')),
  nrsConnection: async (): Promise<NrsConnection> => unwrap(await apiClient.get('/finance-settings/nrs-connection/')),
  nrsSend: async (includeRejected = false): Promise<NrsSendResult> =>
    unwrap(await apiClient.post('/finance-settings/nrs-send/', { include_rejected: includeRejected })),
  sendInvoiceToNrs: async (id: number): Promise<Invoice> => unwrap(await apiClient.post(`/invoices/${id}/send-to-nrs/`, {})),
  sendCreditNoteToNrs: async (id: number): Promise<CreditNote> => unwrap(await apiClient.post(`/credit-notes/${id}/send-to-nrs/`, {})),
  einvoicingReadiness: async (): Promise<EInvoicingReadiness> => unwrap(await apiClient.get('/finance-settings/einvoicing-readiness/')),
  creditNote: async (invoiceId: number, data: { reason: string; credit_date?: string; lines?: Record<string, number> }): Promise<CreditNote> =>
    unwrap(await apiClient.post(`/invoices/${invoiceId}/credit-note/`, data)),
  creditNotePdf: (note: { id: number; credit_note_number: string }) =>
    apiClient.downloadPdf(`/credit-notes/${note.id}/pdf/`, note.credit_note_number),
  voidInvoice: async (id: number, reason: string) => unwrap(await apiClient.post(`/invoices/${id}/void/`, { reason })),
  invoicePdf: (invoice: Invoice) => apiClient.downloadPdf(`/invoices/${invoice.id}/pdf/`, invoice.invoice_number),
  statement: async (params: Record<string, any>) => unwrap(await apiClient.get('/invoices/statement/', clean(params))),

  profitOrLoss: async (params?: Record<string, any>) => unwrap(await apiClient.get('/ledger/profit-or-loss/', clean(params))),
  financialPosition: async (params?: Record<string, any>) => unwrap(await apiClient.get('/ledger/financial-position/', clean(params))),
  trialBalance: async (params?: Record<string, any>) => unwrap(await apiClient.get('/ledger/trial-balance/', clean(params))),
  generalLedger: async (params: Record<string, any>) => unwrap(await apiClient.get('/ledger/general-ledger/', clean(params))),
  vatReturn: async (params?: Record<string, any>) => unwrap(await apiClient.get('/ledger/vat-return/', clean(params))),
  accounts: async (): Promise<any[]> => list(await apiClient.get('/accounts/', { page_size: 500 })),
  openingBalances: async () => unwrap(await apiClient.get('/finance-settings/opening-balances/')),
  postOpeningBalances: async (banks: Record<string, string>) =>
    unwrap(await apiClient.post('/finance-settings/opening-balances/', { banks })),
  cashFlow: async (params?: Record<string, any>) => unwrap(await apiClient.get('/ledger/cash-flow/', clean(params))),
  runDepreciation: async (year: number, month: number) =>
    unwrap(await apiClient.post('/finance-settings/run-depreciation/', { year, month })),
  reverseEntry: async (id: number, reason: string) => unwrap(await apiClient.post(`/journal-entries/${id}/reverse/`, { reason })),
}
