'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Fuel, Plus, Search, Download, TrendingUp, TrendingDown, Calendar, Edit, Trash2 } from 'lucide-react'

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
import { FUEL_TYPE_OPTIONS, fleetApi, monthStart, today, type FuelRecord } from '@/lib/api/fleet'
import { formatCurrency, formatNumber } from '@/lib/utils'
import {
  FormField,
  Pill,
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

const FUEL_BADGE: Record<string, string> = {
  diesel: 'bg-blue-100 text-blue-800',
  petrol: 'bg-green-100 text-green-800',
  gas: 'bg-purple-100 text-purple-800',
  electric: 'bg-yellow-100 text-yellow-800',
}

const EMPTY_FORM = {
  vehicle: 0,
  date: '',
  fuel_type: '',
  litres: '',
  price_per_litre: '',
  odometer_km: '',
  station: '',
  receipt_number: '',
  filled_by: 0,
  notes: '',
}

function FuelFormDialog({ open, record, onClose }: { open: boolean; record: FuelRecord | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const { data: vehicles = [] } = useVehicleOptions(open)
  const { data: employees = [] } = useEmployeeOptions(open)
  const [form, setForm] = useState(EMPTY_FORM)

  useEffect(() => {
    if (!open) return
    setForm(
      record
        ? {
            vehicle: record.vehicle,
            date: record.date,
            fuel_type: record.fuel_type,
            litres: record.litres,
            price_per_litre: record.price_per_litre,
            odometer_km: record.odometer_km != null ? String(record.odometer_km) : '',
            station: record.station,
            receipt_number: record.receipt_number,
            filled_by: record.filled_by ?? 0,
            notes: record.notes,
          }
        : { ...EMPTY_FORM, date: today() }
    )
  }, [open, record])

  const set = (field: keyof typeof EMPTY_FORM) => (value: string | number) => setForm((f) => ({ ...f, [field]: value }))

  const pickVehicle = (value: string | number) => {
    const id = Number(value) || 0
    const option = vehicles.find((v) => v.value === id)
    setForm((f) => ({
      ...f,
      vehicle: id,
      fuel_type: !record && option ? option.fuelType : f.fuel_type,
      filled_by: !record && option?.driver && !f.filled_by ? option.driver : f.filled_by,
    }))
  }

  const total = num(form.litres) * num(form.price_per_litre)

  const mutation = useMutation({
    mutationFn: () => {
      const body = {
        vehicle: form.vehicle,
        date: form.date,
        fuel_type: form.fuel_type,
        litres: form.litres,
        price_per_litre: form.price_per_litre,
        odometer_km: form.odometer_km === '' ? null : Number(form.odometer_km),
        station: form.station,
        receipt_number: form.receipt_number,
        filled_by: form.filled_by || null,
        notes: form.notes,
      }
      return record ? fleetApi.updateFuel(record.id, body) : fleetApi.createFuel(body)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: record ? 'Fuel record updated' : 'Fuel recorded', message: `${saved.vehicle_registration}: ${formatCurrency(num(saved.total_cost))}` })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save fuel record', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.vehicle) {
      addToast({ type: 'error', title: 'Missing vehicle', message: 'Choose the vehicle that was fuelled.' })
      return
    }
    mutation.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{record ? 'Edit Fuel Record' : 'Record Fuel'}</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Vehicle" required>
              <SearchableSelect options={vehicles} value={form.vehicle || null} onChange={pickVehicle} placeholder="Select vehicle" />
            </FormField>
            <FormField label="Date" required>
              <input type="date" required className={inputClass} value={form.date} onChange={(e) => set('date')(e.target.value)} />
            </FormField>
            <FormField label="Fuel type" hint="Defaults to the vehicle's fuel type.">
              <select className={inputClass} value={form.fuel_type} onChange={(e) => set('fuel_type')(e.target.value)}>
                <option value="">Vehicle default</option>
                {FUEL_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Filled by">
              <SearchableSelect options={employees} value={form.filled_by || null}
                onChange={(v) => set('filled_by')(Number(v) || 0)} placeholder="Select employee" />
            </FormField>
            <FormField label="Litres" required>
              <input type="number" min={0.01} step="0.01" required className={inputClass} value={form.litres}
                onChange={(e) => set('litres')(e.target.value)} />
            </FormField>
            <FormField label="Price per litre (₦)" required hint={`Total: ${formatCurrency(total)}`}>
              <input type="number" min={0} step="0.01" required className={inputClass} value={form.price_per_litre}
                onChange={(e) => set('price_per_litre')(e.target.value)} />
            </FormField>
            <FormField label="Odometer (km)">
              <input type="number" min={0} className={inputClass} value={form.odometer_km}
                onChange={(e) => set('odometer_km')(e.target.value)} />
            </FormField>
            <FormField label="Station">
              <input className={inputClass} value={form.station} onChange={(e) => set('station')(e.target.value)} />
            </FormField>
            <FormField label="Receipt number">
              <input className={inputClass} value={form.receipt_number} onChange={(e) => set('receipt_number')(e.target.value)} />
            </FormField>
            <FormField label="Notes">
              <input className={inputClass} value={form.notes} onChange={(e) => set('notes')(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-mofad-green hover:bg-mofad-green/90 text-white">
              {record ? 'Save changes' : 'Record fuel'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function FuelManagementPage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [fuelTypeFilter, setFuelTypeFilter] = useState('all')
  // Defaults to the current month, like the stat cards always showed.
  const [dateFrom, setDateFrom] = useState(monthStart())
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<FuelRecord | null>(null)
  const [toDelete, setToDelete] = useState<FuelRecord | null>(null)
  const [exporting, setExporting] = useState(false)
  const { data: vehicleOptions = [] } = useVehicleOptions()

  const filters = { search: searchTerm, vehicle: vehicleFilter, fuel_type: fuelTypeFilter, date_from: dateFrom, date_to: dateTo }
  const period = dateFrom === monthStart() && !dateTo ? 'This month' : dateFrom || dateTo ? 'Selected period' : 'All time'

  const { data, isLoading, error } = useQuery({
    queryKey: ['fleet', 'fuel', page, filters],
    queryFn: () => fleetApi.listFuel({ ...filters, page, size: PAGE_SIZE }),
  })
  const { data: stats } = useQuery({
    queryKey: ['fleet', 'fuel-stats', filters],
    queryFn: () => fleetApi.fuelStats(filters),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => fleetApi.deleteFuel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: 'Fuel record deleted' })
      setToDelete(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Could not delete fuel record', message: errorMessage(err) })
      setToDelete(null)
    },
  })

  const records = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1
  const filtered = Boolean(searchTerm || vehicleFilter !== 'all' || fuelTypeFilter !== 'all' || dateFrom || dateTo)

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
      const all = await fleetApi.listFuel({ ...filters, size: 1000 })
      downloadCsv(
        'fuel-records.csv',
        ['Date', 'Vehicle', 'Filled By', 'Fuel Type', 'Litres', 'Price/Litre', 'Total', 'Odometer', 'Station', 'Receipt'],
        all.results.map((r) => [r.date, r.vehicle_registration, r.filled_by_name, r.fuel_type_display, r.litres,
          r.price_per_litre, r.total_cost, r.odometer_km, r.station, r.receipt_number])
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
            <h1 className="text-2xl font-bold text-gray-900">Fuel Management</h1>
            <p className="text-gray-600">Track and manage fuel consumption across the fleet</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
            {can('fleet.add_fuelrecord') && (
            <Button className="bg-mofad-green hover:bg-mofad-green/90 text-white" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              Record Fuel
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Spent" hint icon={TrendingUp} sub={period} value={<StatValue value={stats?.total_cost ?? 0} />} />
          <StatCard label="Total Litres" hint icon={Fuel} sub={period}
            value={<StatValue value={stats?.total_litres ?? 0} format="number" suffix="L" />} />
          <StatCard label="Avg Price / Litre" hint icon={TrendingDown} color="text-yellow-600" sub={period}
            value={<StatValue value={stats?.average_price_per_litre ?? 0} />} />
          <StatCard label="Fuel Records" icon={Calendar} sub={period} value={stats?.total_records ?? 0} />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by vehicle, driver, station or receipt..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                />
              </div>
              <select className={filterClass} value={vehicleFilter} onChange={(e) => applyFilter(setVehicleFilter)(e.target.value)} aria-label="Vehicle">
                <option value="all">All vehicles</option>
                {vehicleOptions.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
              <select className={filterClass} value={fuelTypeFilter} onChange={(e) => applyFilter(setFuelTypeFilter)(e.target.value)} aria-label="Fuel type">
                <option value="all">All fuel types</option>
                {FUEL_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <input type="date" className={filterClass} value={dateFrom} onChange={(e) => applyFilter(setDateFrom)(e.target.value)} aria-label="From date" />
              <input type="date" className={filterClass} value={dateTo} onChange={(e) => applyFilter(setDateTo)(e.target.value)} aria-label="To date" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Fuel Records</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={records.length === 0}
              emptyIcon={Fuel}
              emptyTitle="No fuel records found"
              emptyText={filtered ? 'Try adjusting your filters or the date range.' : 'Record a fill-up to start tracking fuel spend.'}
              action={can('fleet.add_fuelrecord') && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />Record Fuel</Button>}
            />
            {!isLoading && !error && records.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Date', 'Vehicle', 'Filled By', 'Fuel Type', 'Litres', 'Cost/Litre', 'Total Cost', 'Odometer', 'Station', 'Actions'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {records.map((r) => (
                      <tr key={r.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">{fmtDate(r.date)}</td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{r.vehicle_registration}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{r.filled_by_name || '-'}</td>
                        <td className="px-4 py-3">
                          {r.fuel_type ? <Pill className={FUEL_BADGE[r.fuel_type] || 'bg-gray-100 text-gray-800'}>{r.fuel_type_display}</Pill> : '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">{formatNumber(num(r.litres))}L</td>
                        <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">{formatCurrency(num(r.price_per_litre))}</td>
                        <td className="px-4 py-3 text-sm font-semibold text-mofad-green whitespace-nowrap">{formatCurrency(num(r.total_cost))}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{r.odometer_km != null ? `${formatNumber(r.odometer_km)} km` : '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {r.station || '-'}
                          {r.receipt_number && <div className="text-xs text-gray-500">#{r.receipt_number}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            {can('fleet.change_fuelrecord') && (
                            <Button variant="ghost" size="sm" title="Edit" onClick={() => { setEditing(r); setFormOpen(true) }}>
                              <Edit className="w-4 h-4" />
                            </Button>
                            )}
                            {can('fleet.delete_fuelrecord') && (
                            <Button variant="ghost" size="sm" title="Delete" onClick={() => setToDelete(r)}>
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

      <FuelFormDialog open={formOpen} record={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete fuel record"
        message={`Delete the ${toDelete?.vehicle_registration} fill-up of ${toDelete ? formatNumber(num(toDelete.litres)) : ''}L on ${fmtDate(toDelete?.date)}?`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </AppLayout>
  )
}
