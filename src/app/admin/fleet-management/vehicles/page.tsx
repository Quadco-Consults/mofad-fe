'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Truck,
  Plus,
  Search,
  Edit,
  Trash2,
  Download,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Wrench,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import {
  VEHICLE_STATUS_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
  fleetApi,
  type Vehicle,
} from '@/lib/api/fleet'
import { formatNumber } from '@/lib/utils'
import { VehicleFormDialog } from '../_components/VehicleFormDialog'
import {
  DOCUMENT_BADGE,
  Pill,
  StatCard,
  TableState,
  VEHICLE_STATUS_BADGE,
  downloadCsv,
  errorMessage,
  filterClass,
  fmtDate,
} from '../_components/shared'

const PAGE_SIZE = 20

export default function VehicleRegistryPage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [documentsFilter, setDocumentsFilter] = useState('all')
  const [page, setPage] = useState(1)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Vehicle | null>(null)
  const [toDelete, setToDelete] = useState<Vehicle | null>(null)
  const [exporting, setExporting] = useState(false)

  const filters = {
    search: searchTerm,
    status: statusFilter,
    vehicle_type: typeFilter,
    documents: documentsFilter,
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ['fleet', 'vehicles', page, filters],
    queryFn: () => fleetApi.listVehicles({ ...filters, page, size: PAGE_SIZE }),
  })

  const { data: summary } = useQuery({
    queryKey: ['fleet', 'summary'],
    queryFn: () => fleetApi.summary(),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => fleetApi.deleteVehicle(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: 'Vehicle removed', message: `${toDelete?.registration_number} was removed from the registry.` })
      setToDelete(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Could not remove vehicle', message: errorMessage(err) })
      setToDelete(null)
    },
  })

  const vehicles = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1

  const applyFilter = (setter: (v: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const all = await fleetApi.listVehicles({ ...filters, size: 1000 })
      downloadCsv(
        'vehicles.csv',
        ['Registration', 'Make', 'Model', 'Year', 'Type', 'Fuel', 'Status', 'Driver', 'Location', 'Odometer (km)',
          'Insurance expiry', 'Licence expiry', 'Next service'],
        all.results.map((v) => [
          v.registration_number, v.make, v.model, v.year, v.vehicle_type_display, v.fuel_type_display,
          v.status_display, v.assigned_driver_name, v.location, v.odometer_km, v.insurance_expiry,
          v.licence_expiry, v.next_service_date,
        ])
      )
    } catch (err) {
      addToast({ type: 'error', title: 'Export failed', message: errorMessage(err) })
    } finally {
      setExporting(false)
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Vehicle Registry</h1>
            <p className="text-gray-600">Manage company vehicles and their details</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
              <Download className="w-4 h-4 mr-2" aria-hidden="true" />
              Export
            </Button>
            {can('fleet.add_vehicle') && (
            <Button className="bg-mofad-green hover:bg-mofad-green/90 text-white" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" aria-hidden="true" />
              Add Vehicle
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Vehicles" value={summary?.total_vehicles ?? 0} icon={Truck} />
          <StatCard label="Active" value={summary?.active ?? 0} icon={CheckCircle} color="text-green-600" />
          <StatCard label="In Maintenance / Repair" value={summary?.in_maintenance ?? 0} icon={Wrench} color="text-yellow-600" />
          <StatCard
            label="Documents Expiring"
            value={summary?.documents_expiring ?? 0}
            sub={summary ? `${summary.documents_expired} already expired` : undefined}
            icon={AlertTriangle}
            color="text-red-600"
          />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by registration, make, model, driver..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                  aria-label="Search vehicles"
                />
              </div>
              <select className={filterClass} value={statusFilter} onChange={(e) => applyFilter(setStatusFilter)(e.target.value)} aria-label="Status">
                <option value="all">All statuses</option>
                {VEHICLE_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={typeFilter} onChange={(e) => applyFilter(setTypeFilter)(e.target.value)} aria-label="Type">
                <option value="all">All types</option>
                {VEHICLE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={documentsFilter} onChange={(e) => applyFilter(setDocumentsFilter)(e.target.value)} aria-label="Documents">
                <option value="all">All documents</option>
                <option value="expiring">Expired or expiring</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>All Vehicles</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={vehicles.length === 0}
              emptyIcon={Truck}
              emptyTitle="No vehicles found"
              emptyText={searchTerm || statusFilter !== 'all' || typeFilter !== 'all' || documentsFilter !== 'all'
                ? 'Try adjusting your filters.' : 'Add your first vehicle to start tracking the fleet.'}
              action={can('fleet.add_vehicle') && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />Add Vehicle</Button>}
            />
            {!isLoading && !error && vehicles.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full" aria-label="Vehicles list">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Registration', 'Vehicle', 'Type', 'Status', 'Assigned To', 'Odometer', 'Documents', 'Next Service', 'Actions'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {vehicles.map((v) => (
                      <tr key={v.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="text-sm font-semibold text-gray-900">{v.registration_number}</div>
                          {v.location && <div className="text-xs text-gray-500">{v.location}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sm text-gray-900">{v.display_name}</div>
                          <div className="text-xs text-gray-500">
                            {v.year ? `Year: ${v.year}` : ''}
                            {v.capacity_litres ? ` · ${formatNumber(Number(v.capacity_litres))}L` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{v.vehicle_type_display}</td>
                        <td className="px-4 py-3">
                          <Pill className={VEHICLE_STATUS_BADGE[v.status] || VEHICLE_STATUS_BADGE.inactive}>
                            {v.status === 'active' ? <CheckCircle className="w-3 h-3" /> : v.status === 'retired' || v.status === 'inactive' ? <XCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                            {v.status_display}
                          </Pill>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{v.assigned_driver_name || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatNumber(v.odometer_km)} km</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            {v.insurance_status && (
                              <Pill className={DOCUMENT_BADGE[v.insurance_status]}>Insurance {fmtDate(v.insurance_expiry)}</Pill>
                            )}
                            {v.licence_status && (
                              <Pill className={DOCUMENT_BADGE[v.licence_status]}>Licence {fmtDate(v.licence_expiry)}</Pill>
                            )}
                            {!v.insurance_status && !v.licence_status && <span className="text-sm text-gray-400">-</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                          {fmtDate(v.next_service_date)}
                          {v.next_service_km != null && <div className="text-xs text-gray-500">at {formatNumber(v.next_service_km)} km</div>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            {can('fleet.change_vehicle') && (
                            <Button variant="ghost" size="sm" aria-label={`Edit ${v.registration_number}`}
                              onClick={() => { setEditing(v); setFormOpen(true) }}>
                              <Edit className="w-4 h-4" aria-hidden="true" />
                            </Button>
                            )}
                            {can('fleet.delete_vehicle') && (
                            <Button variant="ghost" size="sm" aria-label={`Delete ${v.registration_number}`} onClick={() => setToDelete(v)}>
                              <Trash2 className="w-4 h-4 text-red-600" aria-hidden="true" />
                            </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {totalPages > 1 && (
          <Pagination currentPage={page} totalPages={totalPages} totalCount={totalCount} pageSize={PAGE_SIZE} onPageChange={setPage} />
        )}
      </div>

      <VehicleFormDialog open={formOpen} vehicle={editing} onClose={() => setFormOpen(false)} />

      <ConfirmDialog
        open={toDelete !== null}
        title="Remove vehicle"
        message={`Remove ${toDelete?.registration_number} from the registry? Its trips, fuel and maintenance history are kept.`}
        confirmText="Remove"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </AppLayout>
  )
}
