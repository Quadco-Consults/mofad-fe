'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin, Plus, Search, Download, Calendar, TrendingUp, Edit, Trash2, Route, DollarSign } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { StatValue } from '@/components/ui/StatValue'
import { useToast } from '@/components/ui/Toast'
import { fleetApi, today, type TripLog } from '@/lib/api/fleet'
import { formatCurrency, formatNumber } from '@/lib/utils'
import {
  FormField,
  StatCard,
  TableState,
  downloadCsv,
  errorMessage,
  filterClass,
  fmtDate,
  inputClass,
  num,
  useEmployeeOptions,
  useVehicleOptions,
} from '../_components/shared'

const PAGE_SIZE = 20

const EMPTY_FORM = {
  vehicle: 0,
  driver: 0,
  trip_date: '',
  origin: '',
  destination: '',
  start_odometer: '',
  end_odometer: '',
  purpose: '',
  fuel_used_litres: '',
  cost: '',
  notes: '',
}

function TripFormDialog({ open, trip, onClose }: { open: boolean; trip: TripLog | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const { data: vehicles = [] } = useVehicleOptions(open)
  const { data: employees = [] } = useEmployeeOptions(open)
  const [form, setForm] = useState(EMPTY_FORM)

  useEffect(() => {
    if (!open) return
    setForm(
      trip
        ? {
            vehicle: trip.vehicle,
            driver: trip.driver ?? 0,
            trip_date: trip.trip_date,
            origin: trip.origin,
            destination: trip.destination,
            start_odometer: String(trip.start_odometer),
            end_odometer: String(trip.end_odometer),
            purpose: trip.purpose,
            fuel_used_litres: trip.fuel_used_litres ?? '',
            cost: trip.cost,
            notes: trip.notes,
          }
        : { ...EMPTY_FORM, trip_date: today() }
    )
  }, [open, trip])

  const set = (field: keyof typeof EMPTY_FORM) => (value: string | number) => setForm((f) => ({ ...f, [field]: value }))

  // New trip: start from the vehicle's current odometer and its assigned driver.
  const pickVehicle = (value: string | number) => {
    const id = Number(value) || 0
    const option = vehicles.find((v) => v.value === id)
    setForm((f) => ({
      ...f,
      vehicle: id,
      start_odometer: !trip && option ? String(option.odometer) : f.start_odometer,
      driver: !trip && option?.driver && !f.driver ? option.driver : f.driver,
    }))
  }

  const distance = Math.max(num(form.end_odometer) - num(form.start_odometer), 0)

  const mutation = useMutation({
    mutationFn: () => {
      const body = {
        vehicle: form.vehicle,
        driver: form.driver || null,
        trip_date: form.trip_date,
        origin: form.origin,
        destination: form.destination,
        start_odometer: Number(form.start_odometer),
        end_odometer: Number(form.end_odometer),
        purpose: form.purpose,
        fuel_used_litres: form.fuel_used_litres || null,
        cost: form.cost || '0',
        notes: form.notes,
      }
      return trip ? fleetApi.updateTrip(trip.id, body) : fleetApi.createTrip(body)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: trip ? 'Trip updated' : 'Trip logged', message: `${saved.vehicle_registration}: ${formatNumber(saved.distance_km)} km` })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save trip', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.vehicle) {
      addToast({ type: 'error', title: 'Missing vehicle', message: 'Choose the vehicle for this trip.' })
      return
    }
    mutation.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{trip ? 'Edit Trip' : 'Log Trip'}</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Vehicle" required>
              <SearchableSelect options={vehicles} value={form.vehicle || null} onChange={pickVehicle} placeholder="Select vehicle" />
            </FormField>
            <FormField label="Driver">
              <SearchableSelect options={employees} value={form.driver || null}
                onChange={(v) => set('driver')(Number(v) || 0)} placeholder="Select driver" />
            </FormField>
            <FormField label="Trip date" required>
              <input type="date" required className={inputClass} value={form.trip_date} onChange={(e) => set('trip_date')(e.target.value)} />
            </FormField>
            <FormField label="Purpose">
              <input className={inputClass} value={form.purpose} onChange={(e) => set('purpose')(e.target.value)} placeholder="e.g. Client delivery" />
            </FormField>
            <FormField label="From" required>
              <input required className={inputClass} value={form.origin} onChange={(e) => set('origin')(e.target.value)} />
            </FormField>
            <FormField label="To" required>
              <input required className={inputClass} value={form.destination} onChange={(e) => set('destination')(e.target.value)} />
            </FormField>
            <FormField label="Start odometer (km)" required>
              <input type="number" min={0} required className={inputClass} value={form.start_odometer}
                onChange={(e) => set('start_odometer')(e.target.value)} />
            </FormField>
            <FormField label="End odometer (km)" required hint={`Distance: ${formatNumber(distance)} km`}>
              <input type="number" min={0} required className={inputClass} value={form.end_odometer}
                onChange={(e) => set('end_odometer')(e.target.value)} />
            </FormField>
            <FormField label="Fuel used (litres)">
              <input type="number" min={0} step="0.01" className={inputClass} value={form.fuel_used_litres}
                onChange={(e) => set('fuel_used_litres')(e.target.value)} />
            </FormField>
            <FormField label="Trip expenses (₦)" hint="Tolls, allowances... Fuel purchases go on the Fuel page.">
              <input type="number" min={0} step="0.01" className={inputClass} value={form.cost}
                onChange={(e) => set('cost')(e.target.value)} />
            </FormField>
            <FormField label="Notes" className="sm:col-span-2">
              <textarea rows={2} className={inputClass} value={form.notes} onChange={(e) => set('notes')(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-mofad-green hover:bg-mofad-green/90 text-white">
              {trip ? 'Save changes' : 'Log trip'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function TripLogsPage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TripLog | null>(null)
  const [toDelete, setToDelete] = useState<TripLog | null>(null)
  const [exporting, setExporting] = useState(false)
  const { data: vehicleOptions = [] } = useVehicleOptions()

  const filters = { search: searchTerm, vehicle: vehicleFilter, date_from: dateFrom, date_to: dateTo }

  const { data, isLoading, error } = useQuery({
    queryKey: ['fleet', 'trips', page, filters],
    queryFn: () => fleetApi.listTrips({ ...filters, page, size: PAGE_SIZE }),
  })
  const { data: stats } = useQuery({
    queryKey: ['fleet', 'trip-stats', filters],
    queryFn: () => fleetApi.tripStats(filters),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => fleetApi.deleteTrip(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: 'Trip deleted', message: 'The vehicle odometer is not rolled back.' })
      setToDelete(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Could not delete trip', message: errorMessage(err) })
      setToDelete(null)
    },
  })

  const trips = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1
  const filtered = Boolean(searchTerm || vehicleFilter !== 'all' || dateFrom || dateTo)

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
      const all = await fleetApi.listTrips({ ...filters, size: 1000 })
      downloadCsv(
        'trip-logs.csv',
        ['Date', 'Vehicle', 'Driver', 'From', 'To', 'Start km', 'End km', 'Distance km', 'Fuel used (L)', 'Expenses', 'Purpose'],
        all.results.map((t) => [t.trip_date, t.vehicle_registration, t.driver_name, t.origin, t.destination,
          t.start_odometer, t.end_odometer, t.distance_km, t.fuel_used_litres, t.cost, t.purpose])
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
            <h1 className="text-2xl font-bold text-gray-900">Trip Logs</h1>
            <p className="text-gray-600">Track vehicle trips and journeys</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
            {can('fleet.add_triplog') && (
            <Button className="bg-mofad-green hover:bg-mofad-green/90 text-white" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              Log Trip
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Trips" value={stats?.total_trips ?? 0} icon={Calendar} sub={filtered ? 'Matching filters' : 'All time'} />
          <StatCard label="Total Distance" hint icon={TrendingUp}
            value={<StatValue value={stats?.total_distance_km ?? 0} format="number" suffix=" km" />} />
          <StatCard label="Avg Distance / Trip" icon={MapPin} value={`${formatNumber(num(stats?.average_distance_km))} km`} />
          <StatCard label="Trip Expenses" hint icon={DollarSign} value={<StatValue value={stats?.total_cost ?? 0} />} />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by vehicle, driver, place or purpose..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                />
              </div>
              <select className={filterClass} value={vehicleFilter} onChange={(e) => applyFilter(setVehicleFilter)(e.target.value)} aria-label="Vehicle">
                <option value="all">All vehicles</option>
                {vehicleOptions.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
              <input type="date" className={filterClass} value={dateFrom} onChange={(e) => applyFilter(setDateFrom)(e.target.value)} aria-label="From date" />
              <input type="date" className={filterClass} value={dateTo} onChange={(e) => applyFilter(setDateTo)(e.target.value)} aria-label="To date" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>All Trips</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={trips.length === 0}
              emptyIcon={Route}
              emptyTitle="No trips found"
              emptyText={filtered ? 'Try adjusting your filters.' : 'Log a trip to start tracking distance.'}
              action={can('fleet.add_triplog') && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />Log Trip</Button>}
            />
            {!isLoading && !error && trips.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Date', 'Vehicle', 'Driver', 'From', 'To', 'Distance', 'Fuel Used', 'Expenses', 'Purpose', 'Actions'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {trips.map((t) => (
                      <tr key={t.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">{fmtDate(t.trip_date)}</td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{t.vehicle_registration}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{t.driver_name || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{t.origin}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{t.destination}</td>
                        <td className="px-4 py-3 text-sm font-semibold text-mofad-green whitespace-nowrap">
                          {formatNumber(t.distance_km)} km
                          <div className="text-xs font-normal text-gray-500">{formatNumber(t.start_odometer)} - {formatNumber(t.end_odometer)}</div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{t.fuel_used_litres ? `${formatNumber(num(t.fuel_used_litres))}L` : '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{num(t.cost) ? formatCurrency(num(t.cost)) : '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{t.purpose || '-'}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            {can('fleet.change_triplog') && (
                            <Button variant="ghost" size="sm" title="Edit" onClick={() => { setEditing(t); setFormOpen(true) }}>
                              <Edit className="w-4 h-4" />
                            </Button>
                            )}
                            {can('fleet.delete_triplog') && (
                            <Button variant="ghost" size="sm" title="Delete" onClick={() => setToDelete(t)}>
                              <Trash2 className="w-4 h-4 text-red-600" />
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

      <TripFormDialog open={formOpen} trip={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete trip"
        message={`Delete the ${toDelete?.vehicle_registration} trip from ${toDelete?.origin} to ${toDelete?.destination}?`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </AppLayout>
  )
}
