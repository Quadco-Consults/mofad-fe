'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, Download, TrendingUp, Fuel, Truck, DollarSign, Gauge, Route } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatValue } from '@/components/ui/StatValue'
import { VEHICLE_STATUS_OPTIONS, VEHICLE_TYPE_OPTIONS, fleetApi, today, yearStart } from '@/lib/api/fleet'
import { formatCurrency, formatNumber } from '@/lib/utils'
import { StatCard, TableState, downloadCsv, filterClass, fmtDate, num } from '../_components/shared'

const MONTH_FORMAT = new Intl.DateTimeFormat('en-NG', { month: 'short', year: 'numeric' })

function ratio(value: number | null | undefined, suffix: string, currency = false) {
  if (value === null || value === undefined) return '-'
  return currency ? `${formatCurrency(num(value))}${suffix}` : `${formatNumber(num(value))}${suffix}`
}

export default function FleetReportsPage() {
  const [dateFrom, setDateFrom] = useState(yearStart())
  const [dateTo, setDateTo] = useState(today())
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [view, setView] = useState<'vehicles' | 'monthly'>('vehicles')

  const params = { date_from: dateFrom, date_to: dateTo, vehicle_type: typeFilter, status: statusFilter }
  const { data: report, isLoading, error } = useQuery({
    queryKey: ['fleet', 'vehicle-report', params],
    queryFn: () => fleetApi.vehicleReport(params),
  })

  const totals = report?.totals
  const vehicles = report?.vehicles ?? []
  const monthly = report?.monthly ?? []
  const maxMonthlyCost = Math.max(1, ...monthly.map((m) => num(m.total_cost)))

  const exportReport = () => {
    if (!report) return
    if (view === 'vehicles') {
      downloadCsv(
        `fleet-vehicle-report-${report.date_from}-to-${report.date_to}.csv`,
        ['Registration', 'Vehicle', 'Type', 'Status', 'Trips', 'Distance km', 'Fuel L', 'Fuel cost', 'Trip expenses',
          'Maintenance jobs', 'Maintenance cost', 'Total cost', 'Cost per km', 'km per litre'],
        vehicles.map((v) => [v.registration_number, v.name, v.vehicle_type_display, v.status_display, v.trips,
          v.distance_km, v.fuel_litres, v.fuel_cost, v.trip_cost, v.maintenance_jobs, v.maintenance_cost,
          v.total_cost, v.cost_per_km, v.km_per_litre])
      )
    } else {
      downloadCsv(
        `fleet-monthly-report-${report.date_from}-to-${report.date_to}.csv`,
        ['Month', 'Trips', 'Distance km', 'Fuel L', 'Fuel cost', 'Trip expenses', 'Maintenance cost', 'Total cost'],
        monthly.map((m) => [m.month.slice(0, 7), m.trips, m.distance_km, m.fuel_litres, m.fuel_cost, m.trip_cost,
          m.maintenance_cost, m.total_cost])
      )
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Fleet Reports</h1>
            <p className="text-gray-600">Utilisation, fuel consumption and operating cost by vehicle and month</p>
          </div>
          <Button variant="outline" onClick={exportReport} disabled={!report || (view === 'vehicles' ? vehicles.length === 0 : monthly.length === 0)}>
            <Download className="w-4 h-4 mr-2" />
            Export {view === 'vehicles' ? 'Vehicle' : 'Monthly'} Report
          </Button>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row md:flex-wrap gap-3 md:items-end">
              <label className="text-sm text-gray-600 flex flex-col gap-1">
                From
                <input type="date" className={filterClass} value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} />
              </label>
              <label className="text-sm text-gray-600 flex flex-col gap-1">
                To
                <input type="date" className={filterClass} value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
              </label>
              <label className="text-sm text-gray-600 flex flex-col gap-1">
                Vehicle type
                <select className={filterClass} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="all">All types</option>
                  {VEHICLE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="text-sm text-gray-600 flex flex-col gap-1">
                Status
                <select className={filterClass} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All statuses</option>
                  {VEHICLE_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <StatCard label="Vehicles" icon={Truck} value={totals?.vehicles ?? 0}
            sub={totals ? `${totals.active_vehicles} used in period` : undefined} />
          <StatCard label="Distance" hint icon={Route} value={<StatValue value={totals?.distance_km ?? 0} format="number" suffix=" km" />}
            sub={totals ? `${formatNumber(totals.trips)} trips` : undefined} />
          <StatCard label="Fuel Bought" hint icon={Fuel} value={<StatValue value={totals?.fuel_litres ?? 0} format="number" suffix=" L" />} />
          <StatCard label="Operating Cost" hint icon={DollarSign} value={<StatValue value={totals?.total_cost ?? 0} />}
            sub="Fuel + trip expenses + maintenance" />
          <StatCard label="Cost per km" icon={TrendingUp} value={ratio(totals?.cost_per_km, '', true)} />
          <StatCard label="Fuel Efficiency" icon={Gauge} value={ratio(totals?.km_per_litre, ' km/L')} />
        </div>

        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-mofad-green" />
              {view === 'vehicles' ? 'Vehicle Utilisation & Cost' : 'Monthly Trend'}
              {report && <span className="text-sm font-normal text-gray-500">({fmtDate(report.date_from)} - {fmtDate(report.date_to)})</span>}
            </CardTitle>
            <div className="inline-flex rounded-md border border-gray-300 overflow-hidden">
              {(['vehicles', 'monthly'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)}
                  className={`px-3 py-1.5 text-sm ${view === v ? 'bg-mofad-green text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
                  {v === 'vehicles' ? 'By vehicle' : 'By month'}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={view === 'vehicles' ? vehicles.length === 0 : monthly.length === 0}
              emptyIcon={BarChart3}
              emptyTitle={view === 'vehicles' ? 'No vehicles match these filters' : 'No trips, fuel or maintenance in this period'}
            />
            {!isLoading && !error && view === 'vehicles' && vehicles.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Vehicle', 'Trips', 'Distance', 'Fuel', 'Fuel Cost', 'Trip Exp.', 'Maintenance', 'Total Cost', 'Cost/km', 'km/L'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {vehicles.map((v) => (
                      <tr key={v.vehicle} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <div className="text-sm font-medium text-gray-900">{v.registration_number}</div>
                          <div className="text-xs text-gray-500">{v.name} · {v.vehicle_type_display} · {v.status_display}</div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{v.trips}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatNumber(v.distance_km)} km</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatNumber(num(v.fuel_litres))} L</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatCurrency(num(v.fuel_cost))}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatCurrency(num(v.trip_cost))}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                          {formatCurrency(num(v.maintenance_cost))}
                          {v.maintenance_jobs > 0 && <div className="text-xs text-gray-500">{v.maintenance_jobs} job(s)</div>}
                        </td>
                        <td className="px-4 py-3 text-sm font-semibold text-mofad-green whitespace-nowrap">{formatCurrency(num(v.total_cost))}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{ratio(v.cost_per_km, '', true)}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{ratio(v.km_per_litre, '')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!isLoading && !error && view === 'monthly' && monthly.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Month', 'Trips', 'Distance', 'Fuel', 'Fuel Cost', 'Trip Exp.', 'Maintenance', 'Total Cost', ''].map((h, i) => (
                        <th key={`${h}-${i}`} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {monthly.map((m) => (
                      <tr key={m.month} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-900 whitespace-nowrap">{MONTH_FORMAT.format(new Date(`${m.month}T00:00:00`))}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{m.trips}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatNumber(m.distance_km)} km</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatNumber(num(m.fuel_litres))} L</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatCurrency(num(m.fuel_cost))}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatCurrency(num(m.trip_cost))}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{formatCurrency(num(m.maintenance_cost))}</td>
                        <td className="px-4 py-3 text-sm font-semibold text-mofad-green whitespace-nowrap">{formatCurrency(num(m.total_cost))}</td>
                        <td className="px-4 py-3 w-40 min-w-[8rem]">
                          <div className="h-2 rounded bg-gray-100">
                            <div className="h-2 rounded bg-mofad-green" style={{ width: `${(num(m.total_cost) / maxMonthlyCost) * 100}%` }} />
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
      </div>
    </AppLayout>
  )
}
