import apiClient from '@/lib/apiClient'

// Typed helpers for the admin inventory module (backend: modules/assets).
// Covers fixed assets, office consumables with their stock ledger, and staff
// requisitions. Decimal amounts arrive as strings - wrap them in Number().

export interface Paginated<T> {
  results: T[]
  paginator?: {
    count: number
    page: number
    page_size: number
    total_pages: number
  }
  count?: number
}

export interface Choice {
  value: string
  label: string
}

export interface DepartmentOption {
  id: number
  name: string
}

export interface EmployeeOption {
  id: number
  employee_number: string
  name: string
  department: number | null
  department_name: string | null
}

type Params = Record<string, string | number | boolean | undefined>

/** Drop empty filter values so the backend never sees `status=` or `status=all`. */
export function cleanParams(params: Params): Params {
  const out: Params = {}
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === '' || value === 'all') return
    out[key] = value
  })
  return out
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

export interface Asset {
  id: number
  asset_tag: string
  name: string
  description: string
  category: string
  category_display: string
  serial_number: string
  model: string
  manufacturer: string
  location: string
  department: number | null
  department_name: string | null
  assigned_to: number | null
  assigned_to_name: string | null
  assigned_to_number: string | null
  purchase_date: string
  purchase_cost: string
  supplier: string
  warranty_expiry: string | null
  warranty_active: boolean
  depreciation_method: string
  depreciation_method_display: string
  useful_life_years: number
  salvage_value: string
  book_value: string
  accumulated_depreciation: string
  condition: string
  condition_display: string
  status: string
  status_display: string
  disposed_date: string | null
  disposal_notes: string
  notes: string
  created_datetime: string
  created_by_name: string | null
}

export type AssetPayload = Partial<
  Pick<
    Asset,
    | 'asset_tag'
    | 'name'
    | 'description'
    | 'category'
    | 'serial_number'
    | 'model'
    | 'manufacturer'
    | 'location'
    | 'department'
    | 'assigned_to'
    | 'purchase_date'
    | 'purchase_cost'
    | 'supplier'
    | 'warranty_expiry'
    | 'depreciation_method'
    | 'useful_life_years'
    | 'salvage_value'
    | 'condition'
    | 'status'
    | 'notes'
  >
>

export interface AssetSummary {
  total_assets: number
  held_assets: number
  in_use: number
  in_store: number
  under_repair: number
  disposed: number
  unassigned: number
  warranty_expiring_30_days: number
  total_cost: string | number
  total_book_value: string | number
  by_category: { category: string; label: string; count: number; cost: string; book_value: string }[]
}

export interface AssetOptions {
  categories: Choice[]
  statuses: Choice[]
  conditions: Choice[]
  depreciation_methods: Choice[]
  locations: string[]
  departments: DepartmentOption[]
  employees: EmployeeOption[]
}

export const assetsApi = {
  list: (params: Params) => apiClient.get<Paginated<Asset>>('/assets/', cleanParams(params)),
  summary: () => apiClient.get<AssetSummary>('/assets/summary/'),
  options: () => apiClient.get<AssetOptions>('/assets/options/'),
  create: (data: AssetPayload) => apiClient.post<Asset>('/assets/', data),
  update: (id: number, data: AssetPayload) => apiClient.patch<Asset>(`/assets/${id}/`, data),
  remove: (id: number) => apiClient.delete(`/assets/${id}/`),
  dispose: (id: number, data: { disposed_date?: string; disposal_notes?: string }) =>
    apiClient.post<Asset>(`/assets/${id}/dispose/`, data),
}

// ---------------------------------------------------------------------------
// Consumables and their stock ledger
// ---------------------------------------------------------------------------

export interface Consumable {
  id: number
  item_code: string
  name: string
  description: string
  brand: string
  category: string
  category_display: string
  unit: string
  quantity_on_hand: number
  reorder_level: number
  max_stock: number | null
  unit_cost: string
  stock_value: string
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock' | 'expired' | 'discontinued'
  stock_status_display: string
  location: string
  supplier: string
  expiry_date: string | null
  is_active: boolean
  notes: string
  ytd_consumption_qty: number
  ytd_consumption_value: string
  last_issue_date: string | null
  last_receipt_date: string | null
}

export interface ConsumablePayload {
  item_code?: string
  name?: string
  description?: string
  brand?: string
  category?: string
  unit?: string
  reorder_level?: number
  max_stock?: number | null
  unit_cost?: string
  location?: string
  supplier?: string
  expiry_date?: string | null
  is_active?: boolean
  notes?: string
  opening_quantity?: number
}

export interface ConsumableSummary {
  total_items: number
  stock_value: string | number
  in_stock: number
  low_stock: number
  out_of_stock: number
  expired: number
  discontinued: number
  year: number
  ytd_consumption_qty: number
  ytd_consumption_value: string | number
}

export interface ConsumableOptions {
  categories: Choice[]
  stock_statuses: Choice[]
  movement_types: Choice[]
  locations: string[]
  departments: DepartmentOption[]
  employees: EmployeeOption[]
}

export interface ConsumableMovement {
  id: number
  consumable: number
  consumable_name: string
  consumable_code: string
  unit: string
  movement_type: string
  movement_type_display: string
  quantity: number
  quantity_change: number
  quantity_before: number
  quantity_after: number
  unit_cost: string
  total_cost: string
  movement_date: string
  issued_to: number | null
  issued_to_name: string | null
  department: number | null
  department_name: string | null
  requisition: number | null
  requisition_number: string | null
  reference: string
  supplier: string
  notes: string
  created_by_name: string | null
  created_datetime: string
}

export interface MovementPayload {
  consumable: number
  movement_type: 'receive' | 'issue' | 'adjustment_in' | 'adjustment_out'
  quantity: number
  unit_cost?: string | null
  movement_date?: string
  issued_to?: number | null
  department?: number | null
  reference?: string
  supplier?: string
  notes?: string
}

export const consumablesApi = {
  list: (params: Params) => apiClient.get<Paginated<Consumable>>('/consumables/', cleanParams(params)),
  summary: () => apiClient.get<ConsumableSummary>('/consumables/summary/'),
  options: () => apiClient.get<ConsumableOptions>('/consumables/options/'),
  create: (data: ConsumablePayload) => apiClient.post<Consumable>('/consumables/', data),
  update: (id: number, data: ConsumablePayload) => apiClient.patch<Consumable>(`/consumables/${id}/`, data),
  remove: (id: number) => apiClient.delete(`/consumables/${id}/`),
  movements: (params: Params) =>
    apiClient.get<Paginated<ConsumableMovement>>('/consumable-movements/', cleanParams(params)),
  recordMovement: (data: MovementPayload) =>
    apiClient.post<ConsumableMovement>('/consumable-movements/', data),
}

// ---------------------------------------------------------------------------
// Requisitions
// ---------------------------------------------------------------------------

export type RequisitionStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'fulfilled' | 'cancelled'

export interface RequisitionItem {
  id?: number
  item_type: 'consumable' | 'asset' | 'other'
  item_type_display?: string
  consumable: number | null
  consumable_code?: string | null
  quantity_on_hand?: number | null
  item_name: string
  category: string
  quantity: number
  unit: string
  estimated_unit_cost: string
  estimated_total?: string
  urgency: string
  urgency_display?: string
  justification: string
  quantity_issued?: number
}

export interface RequisitionListItem {
  id: number
  requisition_number: string
  title: string
  requested_by: number
  requested_by_name: string | null
  employee: number | null
  employee_name: string | null
  department: number | null
  department_name: string | null
  request_date: string
  date_needed: string | null
  purpose: string
  priority: string
  priority_display: string
  status: RequisitionStatus
  status_display: string
  total_estimated_cost: string
  item_count: number
  item_names: string[]
  approver: number | null
  approver_name: string | null
  decided_at: string | null
  approval_notes: string
  fulfilled_at: string | null
  created_datetime: string
}

export interface Requisition extends RequisitionListItem {
  justification: string
  items: RequisitionItem[]
  submitted_at: string | null
  fulfilled_by: number | null
  fulfilled_by_name: string | null
  is_editable: boolean
}

export interface RequisitionPayload {
  title: string
  department: number | null
  employee?: number | null
  priority: string
  date_needed: string | null
  purpose: string
  justification: string
  items: RequisitionItem[]
  submit?: boolean
}

export interface RequisitionSummary {
  total_requisitions: number
  draft: number
  pending: number
  approved: number
  rejected: number
  fulfilled: number
  cancelled: number
  critical_open: number
  total_value: string | number
  pending_value: string | number
}

export interface ConsumableOption {
  id: number
  item_code: string
  name: string
  category: string
  unit: string
  unit_cost: string
  quantity_on_hand: number
}

export interface RequisitionOptions {
  statuses: Choice[]
  priorities: Choice[]
  item_types: Choice[]
  departments: DepartmentOption[]
  employees: EmployeeOption[]
  consumables: ConsumableOption[]
}

export const requisitionsApi = {
  list: (params: Params) =>
    apiClient.get<Paginated<RequisitionListItem>>('/requisitions/', cleanParams(params)),
  get: (id: number | string) => apiClient.get<Requisition>(`/requisitions/${id}/`),
  summary: () => apiClient.get<RequisitionSummary>('/requisitions/summary/'),
  options: () => apiClient.get<RequisitionOptions>('/requisitions/options/'),
  create: (data: RequisitionPayload) => apiClient.post<Requisition>('/requisitions/', data),
  update: (id: number, data: Partial<RequisitionPayload>) =>
    apiClient.patch<Requisition>(`/requisitions/${id}/`, data),
  remove: (id: number) => apiClient.delete(`/requisitions/${id}/`),
  submit: (id: number) => apiClient.post<Requisition>(`/requisitions/${id}/submit/`, {}),
  approve: (id: number, notes = '') => apiClient.post<Requisition>(`/requisitions/${id}/approve/`, { notes }),
  reject: (id: number, reason: string) => apiClient.post<Requisition>(`/requisitions/${id}/reject/`, { reason }),
  cancel: (id: number) => apiClient.post<Requisition>(`/requisitions/${id}/cancel/`, {}),
  fulfil: (id: number) => apiClient.post<Requisition>(`/requisitions/${id}/fulfil/`, {}),
}

/** Best message from an apiClient error. */
export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  const e = err as { message?: string } | undefined
  return e?.message || fallback
}
