import apiClient from '@/lib/apiClient'

// Typed helpers for the budget module (backend: modules/budget).
// Actual spend is computed live from approved/paid expenses (2026+ only);
// decimal amounts arrive as strings or numbers - wrap them in Number().

type Money = string | number

export type BudgetStatus = 'draft' | 'approved' | 'closed'
export type PeriodType = 'annual' | 'quarterly' | 'monthly'
export type Performance = 'on_track' | 'at_risk' | 'over_budget' | 'under_budget'

export interface BudgetTotals {
  total_budgeted: Money
  tracked_budgeted: Money
  total_actual: Money
  variance: Money
  variance_pct: number | null
  pct_used: number | null
  remaining: Money
  line_count: number
  untracked_lines: number
  performance_counts: Record<Performance, number>
}

export interface BudgetLine {
  id?: number
  expense_type: number | null
  expense_type_name?: string | null
  category: string
  label?: string
  period: number | null
  period_label?: string
  budgeted_amount: string
  notes: string
}

export interface BudgetListItem {
  id: number
  name: string
  fiscal_year: number
  period_type: PeriodType
  period_type_display: string
  department: number | null
  department_name: string | null
  category: string
  status: BudgetStatus
  status_display: string
  description: string
  totals: BudgetTotals
  approved_by: number | null
  approved_by_name: string | null
  approved_at: string | null
  closed_at: string | null
  created_by_name: string | null
  created_datetime: string
}

export interface Budget extends BudgetListItem {
  lines: BudgetLine[]
  is_editable: boolean
}

export interface BudgetPayload {
  name: string
  fiscal_year: number
  period_type: PeriodType
  department: number | null
  category: string
  description: string
  lines: BudgetLine[]
}

export interface LineActual {
  id: number
  budget: number
  expense_type: number | null
  expense_type_name: string | null
  category: string
  label: string
  period: number | null
  period_label: string
  period_start: string
  period_end: string
  budgeted: Money
  actual: Money
  actual_tracked: boolean
  variance: Money | null
  variance_pct: number | null
  pct_used: number | null
  performance: Performance | null
  performance_display: string
  notes: string
  // Present on overview rows only.
  budget_name?: string
  budget_status?: BudgetStatus
  department_name?: string | null
  budget_category?: string
}

export interface BudgetVsActual {
  budget: BudgetListItem
  lines: LineActual[]
  totals: BudgetTotals
}

export interface BudgetOverview {
  fiscal_year: number
  budget_count: number
  totals: BudgetTotals
  lines: LineActual[]
  by_category: { name: string; budgeted: Money; actual: Money; variance: Money; lines: number }[]
  monthly: { month: number; label: string; budgeted: Money; actual: Money }[]
}

export interface BudgetTargets {
  fiscal_year: number
  statuses: BudgetStatus[]
  budget_count: number
  annual_budgeted: Money
  annual_actual_expenses: Money
  months: {
    month: number
    label: string
    budgeted: Money
    actual_expenses: Money
    cumulative_budgeted: Money
    cumulative_actual_expenses: Money
  }[]
}

export interface BudgetOptions {
  period_types: { value: PeriodType; label: string }[]
  statuses: { value: BudgetStatus; label: string }[]
  performance: { value: Performance; label: string }[]
  fiscal_years: number[]
  departments: { id: number; name: string }[]
  expense_types: { id: number; name: string; category: string }[]
  expense_categories: { value: string; label: string }[]
}

export interface Paginated<T> {
  results: T[]
  paginator?: { count: number; page: number; page_size: number; total_pages: number }
  count?: number
}

type Params = Record<string, string | number | boolean | undefined>

function clean(params: Params): Params {
  const out: Params = {}
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === '' || value === 'all') return
    out[key] = value
  })
  return out
}

export const budgetApi = {
  list: (params: Params) => apiClient.get<Paginated<BudgetListItem>>('/budgets/', clean(params)),
  get: (id: number) => apiClient.get<Budget>(`/budgets/${id}/`),
  create: (data: BudgetPayload) => apiClient.post<Budget>('/budgets/', data),
  update: (id: number, data: Partial<BudgetPayload>) => apiClient.patch<Budget>(`/budgets/${id}/`, data),
  remove: (id: number) => apiClient.delete(`/budgets/${id}/`),
  approve: (id: number) => apiClient.post<Budget>(`/budgets/${id}/approve/`, {}),
  close: (id: number) => apiClient.post<Budget>(`/budgets/${id}/close/`, {}),
  reopen: (id: number) => apiClient.post<Budget>(`/budgets/${id}/reopen/`, {}),
  budgetVsActual: (id: number) => apiClient.get<BudgetVsActual>(`/budgets/${id}/budget-vs-actual/`),
  overview: (params: Params) => apiClient.get<BudgetOverview>('/budgets/overview/', clean(params)),
  /** Monthly budgeted totals for dashboards (approved + closed budgets by default). */
  targets: (params: { fiscal_year?: number; include_drafts?: boolean; department?: number } = {}) =>
    apiClient.get<BudgetTargets>('/budgets/targets/', clean(params)),
  options: () => apiClient.get<BudgetOptions>('/budgets/options/'),
}

export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  const e = err as { message?: string } | undefined
  return e?.message || fallback
}
