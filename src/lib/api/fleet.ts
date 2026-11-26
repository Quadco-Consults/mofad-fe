import apiClient from '@/lib/apiClient'

// Typed helpers for the fleet module (backend: modules/fleet, mounted at /api/v1/fleet/).
// apiClient already unwraps the { status, message, data } envelope.

export interface Paginated<T> {
  paginator?: {
    count: number
    page: number
    page_size: number
    total_pages: number
    next_page_number: number | null
    previous_page_number: number | null
  }
  results: T[]
}

type Params = Record<string, string | number | boolean | undefined | null>

/** Drops empty / "all" filter values so they are not sent as query params. */
export function cleanParams(params: Params): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || value === 'all') return
    out[key] = value
  })
  return out
}

export type VehicleType = 'tanker' | 'truck' | 'van' | 'car' | 'pickup' | 'bus' | 'motorcycle' | 'other'
export type FuelType = 'petrol' | 'diesel' | 'gas' | 'electric'
export type VehicleStatus = 'active' | 'maintenance' | 'repair' | 'accident' | 'inactive' | 'retired'
export type DocumentState = 'valid' | 'expiring' | 'expired' | null

export const VEHICLE_TYPE_OPTIONS: { value: VehicleType; label: string }[] = [
  { value: 'tanker', label: 'Tanker' },
  { value: 'truck', label: 'Truck' },
  { value: 'van', label: 'Van' },
  { value: 'car', label: 'Car' },
  { value: 'pickup', label: 'Pickup' },
  { value: 'bus', label: 'Bus' },
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'other', label: 'Other' },
]

export const FUEL_TYPE_OPTIONS: { value: FuelType; label: string }[] = [
  { value: 'diesel', label: 'Diesel (AGO)' },
  { value: 'petrol', label: 'Petrol (PMS)' },
  { value: 'gas', label: 'Gas (CNG/LPG)' },
  { value: 'electric', label: 'Electric' },
]

export const VEHICLE_STATUS_OPTIONS: { value: VehicleStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'maintenance', label: 'In Maintenance' },
  { value: 'repair', label: 'Under Repair' },
  { value: 'accident', label: 'Accident' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'retired', label: 'Retired' },
]

export interface Vehicle {
  id: number
  registration_number: string
  make: string
  model: string
  display_name: string
  year: number | null
  vehicle_type: VehicleType
  vehicle_type_display: string
  fuel_type: FuelType
  fuel_type_display: string
  status: VehicleStatus
  status_display: string
  capacity_litres: string | null
  chassis_number: string
  colour: string
  location: string
  odometer_km: number
  assigned_driver: number | null
  assigned_driver_name: string | null
  assigned_driver_phone: string | null
  insurance_provider: string
  insurance_policy_number: string
  insurance_expiry: string | null
  insurance_status: DocumentState
  licence_expiry: string | null
  licence_status: DocumentState
  documents_need_attention: boolean
  purchase_date: string | null
  next_service_date: string | null
  next_service_km: number | null
  notes: string
  created_datetime: string
  created_by_name: string | null
}

export type VehiclePayload = Partial<
  Pick<
    Vehicle,
    | 'registration_number'
    | 'make'
    | 'model'
    | 'year'
    | 'vehicle_type'
    | 'fuel_type'
    | 'status'
    | 'capacity_litres'
    | 'chassis_number'
    | 'colour'
    | 'location'
    | 'odometer_km'
    | 'assigned_driver'
    | 'insurance_provider'
    | 'insurance_policy_number'
    | 'insurance_expiry'
    | 'licence_expiry'
    | 'purchase_date'
    | 'notes'
  >
>

export type AssignmentStatus = 'active' | 'completed' | 'cancelled'

export interface VehicleAssignment {
  id: number
  vehicle: number
  vehicle_registration: string
  vehicle_name: string
  employee: number
  employee_name: string | null
  employee_number: string
  start_date: string
  end_date: string | null
  purpose: string
  status: AssignmentStatus
  status_display: string
  notes: string
  assigned_by_name: string | null
  created_datetime: string
}

export interface AssignmentStats {
  total: number
  active: number
  completed: number
  cancelled: number
  assigned_vehicles: number
  assigned_employees: number
}

export interface TripLog {
  id: number
  vehicle: number
  vehicle_registration: string
  vehicle_name: string
  driver: number | null
  driver_name: string | null
  trip_date: string
  origin: string
  destination: string
  start_odometer: number
  end_odometer: number
  distance_km: number
  purpose: string
  fuel_used_litres: string | null
  cost: string
  notes: string
  created_by_name: string | null
}

export interface TripStats {
  total_trips: number
  total_distance_km: number
  average_distance_km: number
  total_cost: number | string
  total_fuel_used_litres: number | string
}

export interface FuelRecord {
  id: number
  vehicle: number
  vehicle_registration: string
  vehicle_name: string
  date: string
  fuel_type: FuelType | ''
  fuel_type_display: string
  litres: string
  price_per_litre: string
  total_cost: string
  odometer_km: number | null
  station: string
  receipt_number: string
  filled_by: number | null
  filled_by_name: string | null
  notes: string
}

export interface FuelStats {
  total_records: number
  total_litres: number | string
  total_cost: number | string
  average_price_per_litre: number | string
}

export interface DocumentAttention {
  vehicle: number
  registration_number: string
  document: 'Insurance' | 'Licence'
  expiry_date: string
  state: 'expired' | 'expiring'
}

export interface FleetSummary {
  as_of: string
  total_vehicles: number
  by_status: Record<string, number>
  by_type: Record<string, number>
  active: number
  in_maintenance: number
  accident: number
  inactive: number
  retired: number
  assigned_vehicles: number
  active_assignments: number
  documents_expiring: number
  documents_expired: number
  documents_attention: DocumentAttention[]
  trips_this_month: number
  trips_ytd: number
  km_this_month: number
  km_ytd: number
  fuel_litres_this_month: number
  fuel_litres_ytd: number
  fuel_cost_this_month: number
  fuel_cost_ytd: number
  trip_cost_this_month: number
  trip_cost_ytd: number
  maintenance_cost_this_month: number
  maintenance_cost_ytd: number
  operating_cost_ytd: number
  cost_per_km_ytd: number | null
  km_per_litre_ytd: number | null
}

export interface VehicleReportFigures {
  trips: number
  distance_km: number
  fuel_fills: number
  fuel_litres: number
  fuel_cost: number
  trip_cost: number
  maintenance_jobs: number
  maintenance_cost: number
  total_cost: number
  cost_per_km: number | null
  km_per_litre: number | null
}

export interface VehicleReportRow extends VehicleReportFigures {
  vehicle: number
  registration_number: string
  name: string
  vehicle_type: VehicleType
  vehicle_type_display: string
  status: VehicleStatus
  status_display: string
  odometer_km: number
}

export interface VehicleReportMonth {
  month: string
  trips: number
  distance_km: number
  fuel_litres: number
  fuel_cost: number
  trip_cost: number
  maintenance_cost: number
  total_cost: number
}

export interface VehicleReport {
  date_from: string
  date_to: string
  totals: VehicleReportFigures & { vehicles: number; active_vehicles: number }
  vehicles: VehicleReportRow[]
  monthly: VehicleReportMonth[]
}

const BASE = '/fleet'

export const fleetApi = {
  // Vehicles
  listVehicles: (params: Params = {}) =>
    apiClient.get<Paginated<Vehicle>>(`${BASE}/vehicles/`, cleanParams(params)),
  getVehicle: (id: number) => apiClient.get<Vehicle>(`${BASE}/vehicles/${id}/`),
  createVehicle: (body: VehiclePayload) => apiClient.post<Vehicle>(`${BASE}/vehicles/`, body),
  updateVehicle: (id: number, body: VehiclePayload) =>
    apiClient.patch<Vehicle>(`${BASE}/vehicles/${id}/`, body),
  deleteVehicle: (id: number) => apiClient.delete(`${BASE}/vehicles/${id}/`),

  // Assignments
  listAssignments: (params: Params = {}) =>
    apiClient.get<Paginated<VehicleAssignment>>(`${BASE}/assignments/`, cleanParams(params)),
  assignmentStats: (params: Params = {}) =>
    apiClient.get<AssignmentStats>(`${BASE}/assignments/stats/`, cleanParams(params)),
  createAssignment: (body: Record<string, unknown>) =>
    apiClient.post<VehicleAssignment>(`${BASE}/assignments/`, body),
  updateAssignment: (id: number, body: Record<string, unknown>) =>
    apiClient.patch<VehicleAssignment>(`${BASE}/assignments/${id}/`, body),
  completeAssignment: (id: number, body: { end_date?: string; notes?: string } = {}) =>
    apiClient.post<VehicleAssignment>(`${BASE}/assignments/${id}/complete/`, body),
  cancelAssignment: (id: number, body: { end_date?: string; notes?: string } = {}) =>
    apiClient.post<VehicleAssignment>(`${BASE}/assignments/${id}/cancel/`, body),
  deleteAssignment: (id: number) => apiClient.delete(`${BASE}/assignments/${id}/`),

  // Trips
  listTrips: (params: Params = {}) =>
    apiClient.get<Paginated<TripLog>>(`${BASE}/trips/`, cleanParams(params)),
  tripStats: (params: Params = {}) => apiClient.get<TripStats>(`${BASE}/trips/stats/`, cleanParams(params)),
  createTrip: (body: Record<string, unknown>) => apiClient.post<TripLog>(`${BASE}/trips/`, body),
  updateTrip: (id: number, body: Record<string, unknown>) =>
    apiClient.patch<TripLog>(`${BASE}/trips/${id}/`, body),
  deleteTrip: (id: number) => apiClient.delete(`${BASE}/trips/${id}/`),

  // Fuel
  listFuel: (params: Params = {}) =>
    apiClient.get<Paginated<FuelRecord>>(`${BASE}/fuel-records/`, cleanParams(params)),
  fuelStats: (params: Params = {}) =>
    apiClient.get<FuelStats>(`${BASE}/fuel-records/stats/`, cleanParams(params)),
  createFuel: (body: Record<string, unknown>) => apiClient.post<FuelRecord>(`${BASE}/fuel-records/`, body),
  updateFuel: (id: number, body: Record<string, unknown>) =>
    apiClient.patch<FuelRecord>(`${BASE}/fuel-records/${id}/`, body),
  deleteFuel: (id: number) => apiClient.delete(`${BASE}/fuel-records/${id}/`),

  // Dashboard
  summary: () => apiClient.get<FleetSummary>(`${BASE}/summary/`),
  vehicleReport: (params: Params = {}) =>
    apiClient.get<VehicleReport>(`${BASE}/vehicle-report/`, cleanParams(params)),
}

/** Local-date helpers (YYYY-MM-DD) for default filter ranges. */
export function isoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function monthStart(d = new Date()): string {
  return isoDate(new Date(d.getFullYear(), d.getMonth(), 1))
}

export function yearStart(d = new Date()): string {
  return isoDate(new Date(d.getFullYear(), 0, 1))
}

export function today(): string {
  return isoDate(new Date())
}
