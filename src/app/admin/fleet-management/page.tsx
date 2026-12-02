'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
  Truck,
  Fuel,
  Wrench,
  FileText,
  AlertTriangle,
  CheckCircle,
  DollarSign,
  BarChart3,
  Edit,
  Plus,
  Search,
  RefreshCw,
  Settings,
  Route,
  UserCheck,
  Gauge,
  MapPin,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { StatValue } from '@/components/ui/StatValue'
import { VEHICLE_STATUS_OPTIONS, VEHICLE_TYPE_OPTIONS, fleetApi, type Vehicle } from '@/lib/api/fleet'
import { formatNumber } from '@/lib/utils'
import { VehicleFormDialog } from './_components/VehicleFormDialog'
import {
  DOCUMENT_BADGE,
  Pill,
  StatCard,
  TableState,
  VEHICLE_STATUS_BADGE,
  filterClass,
  fmtDate,
  num,
} from './_components/shared'

const PAGE_SIZE = 10

export default function FleetManagementPage() {
  const can = useCan()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Vehicle | null>(null)

  const filters = { search: searchTerm, status: statusFilter, vehicle_type: typeFilter }

  const summaryQuery = useQuery({ queryKey: ['fleet', 'summary'], queryFn: () => fleetApi.summary() })
  const vehiclesQuery = useQuery({
    queryKey: ['fleet', 'vehicles', 'overview', page, filters],
    queryFn: () => fleetApi.listVehicles({ ...filters, page, size: PAGE_SIZE }),
  })

  const summary = summaryQuery.data
  const vehicles = vehiclesQuery.data?.results ?? []
  const totalCount = vehiclesQuery.data?.paginator?.count ?? 0
  const totalPages = vehiclesQuery.data?.paginator?.total_pages ?? 1

  const applyFilter = (setter: (v: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }

  const refresh = () => {
    summaryQuery.refetch()
    vehiclesQuery.refetch()
  }

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1">Fleet Management</h1>
            <p className="text-gray-600">Monitor and manage company vehicle fleet operations</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {can('fleet.add_vehicle') && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4 mr-2" />
                Add Vehicle
              </Button>
            )}
            <Link href="/admin/fleet-management/reports">
              <Button variant="outline">
                <BarChart3 className="h-4 w-4 mr-2" />
                Fleet Reports
              </Button>
            </Link>
            <Button variant="outline" onClick={refresh} aria-label="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {summaryQuery.error ? (
          <Card>
            <CardContent className="p-4 text-sm text-red-600">
              Could not load fleet summary: {(summaryQuery.error as { message?: string }).message || 'unknown error'}
            </CardContent>
          </Card>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Vehicles" icon={Truck} value={summary?.total_vehicles ?? 0}
            sub={summary ? `${summary.assigned_vehicles} assigned to drivers` : undefined} />
          <StatCard label="Active Vehicles" icon={CheckCircle} color="text-green-600" value={summary?.active ?? 0}
            sub="Currently operational" />
          <StatCard label="Fuel Cost" hint icon={Fuel} color="text-red-600"
            value={<StatValue value={summary?.fuel_cost_this_month ?? 0} />}
            sub={summary ? `This month · ${formatNumber(num(summary.fuel_litres_this_month))} L` : 'This month'} />
          <StatCard label="Fuel Efficiency" icon={Gauge} color="text-blue-600"
            value={summary?.km_per_litre_ytd != null ? `${formatNumber(num(summary.km_per_litre_ytd))} km/L` : '-'}
            sub="Year to date (km driven / litres bought)" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="In Maintenance / Repair" icon={Wrench} color="text-yellow-600" value={summary?.in_maintenance ?? 0} />
          <StatCard label="Documents Expiring" icon={FileText} color="text-orange-600" value={summary?.documents_expiring ?? 0}
            sub={summary ? `${summary.documents_expired} expired` : undefined} />
          <StatCard label="Kilometres This Month" hint icon={Route} color="text-purple-600"
            value={<StatValue value={summary?.km_this_month ?? 0} format="number" suffix=" km" />}
            sub={summary ? `${summary.trips_this_month} trips` : undefined} />
          <StatCard label="Maintenance Cost" hint icon={DollarSign} color="text-purple-600"
            value={<StatValue value={summary?.maintenance_cost_this_month ?? 0} />}
            sub={summary?.cost_per_km_ytd != null ? `This month · YTD cost/km ₦${formatNumber(num(summary.cost_per_km_ytd))}` : 'This month'} />
        </div>

        {summary && summary.accident > 0 && (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-4 flex items-center gap-2 text-sm text-red-800">
              <AlertTriangle className="h-4 w-4" />
              {summary.accident} vehicle(s) are marked as in an accident.
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by registration, make, model, driver or location..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green"
                />
              </div>
              <select className={filterClass} value={statusFilter} onChange={(e) => applyFilter(setStatusFilter)(e.target.value)}>
                <option value="all">All statuses</option>
                {VEHICLE_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={typeFilter} onChange={(e) => applyFilter(setTypeFilter)(e.target.value)}>
                <option value="all">All types</option>
                {VEHICLE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Truck className="h-5 w-5 mr-2" />
                Fleet Vehicles
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <TableState
                isLoading={vehiclesQuery.isLoading}
                error={vehiclesQuery.error}
                isEmpty={vehicles.length === 0}
                emptyIcon={Truck}
                emptyTitle="No vehicles found"
                emptyText={searchTerm || statusFilter !== 'all' || typeFilter !== 'all' ? 'Try adjusting your filters.' : 'Add your first vehicle to get started.'}
                action={can('fleet.add_vehicle') && <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Add Vehicle</Button>}
              />
              {!vehiclesQuery.isLoading && !vehiclesQuery.error && vehicles.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        {['Vehicle', 'Type', 'Driver', 'Odometer', 'Status', ''].map((h, i) => (
                          <th key={`${h}-${i}`} className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {vehicles.map((v) => (
                        <tr key={v.id} className="hover:bg-gray-50">
                          <td className="py-3 px-4">
                            <p className="font-medium text-gray-900">{v.registration_number}</p>
                            <p className="text-sm text-gray-500">{v.display_name}{v.year ? ` (${v.year})` : ''}</p>
                            {v.capacity_litres && <p className="text-xs text-orange-600">{formatNumber(num(v.capacity_litres))}L capacity</p>}
                            {v.location && <p className="text-xs text-gray-500 flex items-center gap-1"><MapPin className="h-3 w-3" />{v.location}</p>}
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-700">{v.vehicle_type_display}</td>
                          <td className="py-3 px-4">
                            <p className="text-sm text-gray-900">{v.assigned_driver_name || 'Unassigned'}</p>
                            {v.assigned_driver_phone && <p className="text-xs text-gray-500">{v.assigned_driver_phone}</p>}
                          </td>
                          <td className="py-3 px-4 text-sm font-medium whitespace-nowrap">{formatNumber(v.odometer_km)} km</td>
                          <td className="py-3 px-4">
                            <Pill className={VEHICLE_STATUS_BADGE[v.status] || VEHICLE_STATUS_BADGE.inactive}>{v.status_display}</Pill>
                          </td>
                          <td className="py-3 px-4">
                            {can('fleet.change_vehicle') && (
                            <Button variant="ghost" size="sm" aria-label={`Edit ${v.registration_number}`}
                              onClick={() => { setEditing(v); setFormOpen(true) }}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {totalPages > 1 && (
                <div className="p-4">
                  <Pagination currentPage={page} totalPages={totalPages} totalCount={totalCount} pageSize={PAGE_SIZE} onPageChange={setPage} />
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <FileText className="h-5 w-5 mr-2" />
                Documents Needing Attention
              </CardTitle>
            </CardHeader>
            <CardContent>
              {summaryQuery.isLoading ? (
                <p className="text-sm text-gray-500">Loading...</p>
              ) : !summary || summary.documents_attention.length === 0 ? (
                <div className="text-center py-6">
                  <CheckCircle className="h-8 w-8 text-green-500 mx-auto mb-2" />
                  <p className="text-sm text-gray-600">No insurance or licence expiring in the next 30 days.</p>
                </div>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {summary.documents_attention.map((d) => (
                    <li key={`${d.vehicle}-${d.document}`} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-gray-900">{d.registration_number}</p>
                        <p className="text-xs text-gray-500">{d.document} - {fmtDate(d.expiry_date)}</p>
                      </div>
                      <Pill className={DOCUMENT_BADGE[d.state]}>{d.state === 'expired' ? 'Expired' : 'Expiring'}</Pill>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Settings className="h-5 w-5 mr-2" />
              Fleet Management Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { href: '/admin/maintenance/schedule', label: 'Schedule Service', icon: Wrench },
                { href: '/admin/fleet-management/assignments', label: 'Assign Vehicle', icon: UserCheck },
                { href: '/admin/fleet-management/trips', label: 'Log Trip', icon: Route },
                { href: '/admin/fleet-management/fuel', label: 'Record Fuel', icon: Fuel },
              ].map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href}
                  className="h-20 flex flex-col items-center justify-center rounded-md border border-gray-300 bg-white hover:bg-gray-50 text-sm font-medium text-gray-700">
                  <Icon className="h-6 w-6 mb-2" />
                  {label}
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <VehicleFormDialog open={formOpen} vehicle={editing} onClose={() => setFormOpen(false)} />
    </AppLayout>
  )
}
