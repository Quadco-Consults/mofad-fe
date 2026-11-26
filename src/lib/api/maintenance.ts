import apiClient from '@/lib/apiClient'
import { cleanParams, type Paginated } from '@/lib/api/fleet'

// Typed helpers for the maintenance module (backend: modules/maintenance,
// mounted at /api/v1/maintenance/).

type Params = Record<string, string | number | boolean | undefined | null>

export type ProviderCategory =
  | 'general_repairs'
  | 'mechanical'
  | 'electrical'
  | 'auto_body'
  | 'tyres'
  | 'equipment'
  | 'facility'
  | 'plumbing'
  | 'hvac'
  | 'other'

export const PROVIDER_CATEGORY_OPTIONS: { value: ProviderCategory; label: string }[] = [
  { value: 'general_repairs', label: 'General Repairs' },
  { value: 'mechanical', label: 'Mechanical / Engine' },
  { value: 'electrical', label: 'Electrical' },
  { value: 'auto_body', label: 'Auto Body & Paint' },
  { value: 'tyres', label: 'Tyres & Wheels' },
  { value: 'equipment', label: 'Equipment & Machinery' },
  { value: 'facility', label: 'Facility & Building' },
  { value: 'plumbing', label: 'Plumbing' },
  { value: 'hvac', label: 'HVAC / Refrigeration' },
  { value: 'other', label: 'Other' },
]

export type AssetType = 'vehicle' | 'equipment' | 'facility' | 'infrastructure' | 'other'
export const ASSET_TYPE_OPTIONS: { value: AssetType; label: string }[] = [
  { value: 'vehicle', label: 'Vehicle' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'facility', label: 'Facility' },
  { value: 'infrastructure', label: 'Infrastructure' },
  { value: 'other', label: 'Other' },
]

export type MaintenanceType = 'preventive' | 'corrective' | 'emergency' | 'breakdown' | 'inspection'
export const MAINTENANCE_TYPE_OPTIONS: { value: MaintenanceType; label: string }[] = [
  { value: 'corrective', label: 'Corrective' },
  { value: 'preventive', label: 'Preventive' },
  { value: 'emergency', label: 'Emergency' },
  { value: 'breakdown', label: 'Breakdown' },
  { value: 'inspection', label: 'Inspection' },
]

export type Priority = 'low' | 'medium' | 'high' | 'critical'
export const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
]

export type WorkOrderStatus = 'open' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled'
export const WORK_ORDER_STATUS_OPTIONS: { value: WorkOrderStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'on_hold', label: 'On Hold / Awaiting Parts' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
]

export type DueStatus = 'overdue' | 'due_soon' | 'upcoming' | 'inactive'
export const DUE_STATUS_OPTIONS: { value: DueStatus; label: string }[] = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'due_soon', label: 'Due Soon' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'inactive', label: 'Inactive' },
]

export interface ServiceProvider {
  id: number
  name: string
  category: ProviderCategory
  category_display: string
  specialization: string
  contact_person: string
  phone: string
  email: string
  address: string
  rating: string | null
  is_active: boolean
  status: 'active' | 'inactive'
  notes: string
  total_jobs: number
  completed_jobs: number
  open_jobs: number
  total_spend: string
}

export interface ProviderStats {
  total_providers: number
  active_providers: number
  inactive_providers: number
  average_rating: number | string | null
}

export interface MaintenanceSchedule {
  id: number
  name: string
  description: string
  vehicle: number | null
  vehicle_registration: string | null
  vehicle_name: string | null
  vehicle_odometer_km: number | null
  equipment: string
  asset_name: string
  location: string
  interval_days: number | null
  interval_km: number | null
  start_date: string
  start_odometer_km: number | null
  last_done_date: string | null
  last_done_km: number | null
  next_due_date: string | null
  next_due_km: number | null
  days_remaining: number | null
  km_remaining: number | null
  due_status: DueStatus
  provider: number | null
  provider_name: string | null
  priority: Priority
  priority_display: string
  estimated_cost: string
  is_active: boolean
  notes: string
  open_work_order: { id: number; work_order_number: string; status: WorkOrderStatus } | null
}

export interface ScheduleStats {
  total_plans: number
  active_plans: number
  inactive_plans: number
  overdue: number
  due_soon: number
  upcoming: number
  due_this_month: number
  completed_this_year: number
}

export interface WorkOrder {
  id: number
  work_order_number: string
  title: string
  description: string
  asset_type: AssetType
  asset_type_display: string
  vehicle: number | null
  vehicle_registration: string | null
  vehicle_name: string | null
  equipment: string
  asset_name: string
  location: string
  maintenance_type: MaintenanceType
  maintenance_type_display: string
  priority: Priority
  priority_display: string
  status: WorkOrderStatus
  status_display: string
  allowed_transitions: WorkOrderStatus[]
  provider: number | null
  provider_name: string | null
  assigned_to: number | null
  assigned_to_name: string | null
  performed_by: string | null
  schedule: number | null
  schedule_name: string | null
  scheduled_date: string | null
  started_date: string | null
  completed_date: string | null
  duration_days: number | null
  is_overdue: boolean
  estimated_cost: string
  labour_cost: string
  parts_cost: string
  total_cost: string
  odometer_km: number | null
  notes: string
  completion_notes: string
  created_by_name: string | null
  created_datetime: string
}

export interface WorkOrderStats {
  total: number
  by_status: Record<string, number>
  open: number
  in_progress: number
  on_hold: number
  completed: number
  cancelled: number
  unfinished: number
  overdue: number
  completed_cost: number | string
  average_completed_cost: number | string
  open_estimated_cost: number | string
}

export interface MaintenanceSummary {
  as_of: string
  fleet_only: boolean
  total_work_orders: number
  by_status: Record<string, number>
  by_type: Record<string, number>
  open_work_orders: number
  in_progress: number
  on_hold: number
  overdue_work_orders: number
  urgent_open: number
  completed_this_month: number
  completed_ytd: number
  spend_this_month: number
  spend_ytd: number
  open_estimated_cost: number
  average_completion_days: number | null
  preventive_ratio_ytd: number | null
  active_plans: number
  plans_overdue: number
  plans_due_soon: number
  active_providers: number
  upcoming_plans: MaintenanceSchedule[]
}

export interface CompleteWorkOrderPayload {
  completed_date?: string
  labour_cost?: string
  parts_cost?: string
  odometer_km?: number | null
  completion_notes?: string
}

const BASE = '/maintenance'

export const maintenanceApi = {
  // Providers
  listProviders: (params: Params = {}) =>
    apiClient.get<Paginated<ServiceProvider>>(`${BASE}/providers/`, cleanParams(params)),
  providerStats: (params: Params = {}) =>
    apiClient.get<ProviderStats>(`${BASE}/providers/stats/`, cleanParams(params)),
  createProvider: (body: Record<string, unknown>) =>
    apiClient.post<ServiceProvider>(`${BASE}/providers/`, body),
  updateProvider: (id: number, body: Record<string, unknown>) =>
    apiClient.patch<ServiceProvider>(`${BASE}/providers/${id}/`, body),
  deleteProvider: (id: number) => apiClient.delete(`${BASE}/providers/${id}/`),

  // Preventive plans
  listSchedules: (params: Params = {}) =>
    apiClient.get<Paginated<MaintenanceSchedule>>(`${BASE}/schedules/`, cleanParams(params)),
  scheduleStats: (params: Params = {}) =>
    apiClient.get<ScheduleStats>(`${BASE}/schedules/stats/`, cleanParams(params)),
  createSchedule: (body: Record<string, unknown>) =>
    apiClient.post<MaintenanceSchedule>(`${BASE}/schedules/`, body),
  updateSchedule: (id: number, body: Record<string, unknown>) =>
    apiClient.patch<MaintenanceSchedule>(`${BASE}/schedules/${id}/`, body),
  deleteSchedule: (id: number) => apiClient.delete(`${BASE}/schedules/${id}/`),
  raiseWorkOrder: (id: number, body: { scheduled_date?: string; assigned_to?: number | null; notes?: string } = {}) =>
    apiClient.post<WorkOrder>(`${BASE}/schedules/${id}/create-work-order/`, body),

  // Work orders
  listWorkOrders: (params: Params = {}) =>
    apiClient.get<Paginated<WorkOrder>>(`${BASE}/work-orders/`, cleanParams(params)),
  workOrderStats: (params: Params = {}) =>
    apiClient.get<WorkOrderStats>(`${BASE}/work-orders/stats/`, cleanParams(params)),
  createWorkOrder: (body: Record<string, unknown>) =>
    apiClient.post<WorkOrder>(`${BASE}/work-orders/`, body),
  updateWorkOrder: (id: number, body: Record<string, unknown>) =>
    apiClient.patch<WorkOrder>(`${BASE}/work-orders/${id}/`, body),
  deleteWorkOrder: (id: number) => apiClient.delete(`${BASE}/work-orders/${id}/`),
  startWorkOrder: (id: number, body: { started_date?: string } = {}) =>
    apiClient.post<WorkOrder>(`${BASE}/work-orders/${id}/start/`, body),
  holdWorkOrder: (id: number, body: { notes?: string } = {}) =>
    apiClient.post<WorkOrder>(`${BASE}/work-orders/${id}/hold/`, body),
  completeWorkOrder: (id: number, body: CompleteWorkOrderPayload = {}) =>
    apiClient.post<WorkOrder>(`${BASE}/work-orders/${id}/complete/`, body),
  cancelWorkOrder: (id: number, body: { reason?: string } = {}) =>
    apiClient.post<WorkOrder>(`${BASE}/work-orders/${id}/cancel/`, body),

  // Overview
  summary: (params: { fleet?: boolean } = {}) =>
    apiClient.get<MaintenanceSummary>(`${BASE}/summary/`, cleanParams(params)),
}
