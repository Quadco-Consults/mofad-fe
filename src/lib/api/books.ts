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

export interface Invoice {
  id: number
  invoice_number: string
  customer: number
  customer_name: string
  prf: number | null
  prf_number: string | null
  invoice_date: string
  due_date: string
  status: 'issued' | 'partially_paid' | 'paid' | 'void'
  status_display: string
  subtotal: string
  vat_rate: string
  vat_amount: string
  total: string
  amount_paid: string
  balance_due: string
  is_overdue: boolean
  revenue_recognised: boolean
  void_reason: string
  lines: { id: number; description: string; quantity: string; unit_price: string; net_amount: string; vat_amount: string; total: string }[]
  payments: { id: number; lodgement_number: string; reference: string; amount: string; payment_date: string }[]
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
