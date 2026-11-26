'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, Search, Download, DollarSign, Calculator } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { StatValue } from '@/components/ui/StatValue'
import { useToast } from '@/components/ui/Toast'
import { ASSET_TYPE_OPTIONS, MAINTENANCE_TYPE_OPTIONS, maintenanceApi } from '@/lib/api/maintenance'
import { formatCurrency } from '@/lib/utils'
import {
  Pill,
  StatCard,
  TableState,
  downloadCsv,
  errorMessage,
  filterClass,
  fmtDate,
  num,
  useVehicleOptions,
} from '../../fleet-management/_components/shared'
import { MAINTENANCE_TYPE_BADGE } from '../_components/common'

const PAGE_SIZE = 20

export default function EquipmentHistoryPage() {
  const { addToast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [assetFilter, setAssetFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState(false)
  const { data: vehicleOptions = [] } = useVehicleOptions()

  // History = completed work orders.
  const filters = {
    status: 'completed',
    search: searchTerm,
    maintenance_type: typeFilter,
    asset_type: assetFilter,
    vehicle: vehicleFilter,
    completed_from: dateFrom,
    completed_to: dateTo,
    ordering: '-completed_date',
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ['maintenance', 'history', page, filters],
    queryFn: () => maintenanceApi.listWorkOrders({ ...filters, page, size: PAGE_SIZE }),
  })
  const { data: stats } = useQuery({
    queryKey: ['maintenance', 'history-stats', filters],
    queryFn: () => maintenanceApi.workOrderStats(filters),
  })

  const records = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1
  const filtered = Boolean(searchTerm || dateFrom || dateTo || [typeFilter, assetFilter, vehicleFilter].some((f) => f !== 'all'))

  const applyFilter = (setter: (v: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const all = await maintenanceApi.listWorkOrders({ ...filters, size: 1000 })
      downloadCsv(
        'maintenance-history.csv',
        ['Completed', 'Number', 'Asset', 'Type', 'Task', 'Work done', 'Labour', 'Parts', 'Total', 'Performed by', 'Days'],
        all.results.map((w) => [w.completed_date, w.work_order_number, w.asset_name, w.maintenance_type_display, w.title,
          w.completion_notes, w.labour_cost, w.parts_cost, w.total_cost, w.performed_by, w.duration_days])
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
            <h1 className="text-2xl font-bold text-gray-900">Equipment History</h1>
            <p className="text-gray-600">Completed maintenance work on vehicles and equipment</p>
          </div>
          <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
            <Download className="w-4 h-4 mr-2" />
            Export History
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Total Records" icon={BookOpen} value={stats?.completed ?? 0} sub={filtered ? 'Matching filters' : 'All time'} />
          <StatCard label="Total Spent" hint icon={DollarSign} value={<StatValue value={stats?.completed_cost ?? 0} />} />
          <StatCard label="Avg Cost per Job" hint icon={Calculator} value={<StatValue value={stats?.average_completed_cost ?? 0} />} />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row lg:flex-wrap gap-3">
              <div className="relative flex-1 min-w-[14rem]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by number, task, asset or provider..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                />
              </div>
              <select className={filterClass} value={typeFilter} onChange={(e) => applyFilter(setTypeFilter)(e.target.value)} aria-label="Type">
                <option value="all">All types</option>
                {MAINTENANCE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={assetFilter} onChange={(e) => applyFilter(setAssetFilter)(e.target.value)} aria-label="Asset type">
                <option value="all">All assets</option>
                {ASSET_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={vehicleFilter} onChange={(e) => applyFilter(setVehicleFilter)(e.target.value)} aria-label="Vehicle">
                <option value="all">All vehicles</option>
                {vehicleOptions.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
              <input type="date" className={filterClass} value={dateFrom} onChange={(e) => applyFilter(setDateFrom)(e.target.value)} aria-label="Completed from" />
              <input type="date" className={filterClass} value={dateTo} onChange={(e) => applyFilter(setDateTo)(e.target.value)} aria-label="Completed to" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Maintenance History</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={records.length === 0}
              emptyIcon={BookOpen}
              emptyTitle="No completed maintenance yet"
              emptyText={filtered ? 'Try adjusting your filters.' : 'Completed work orders appear here.'}
            />
            {!isLoading && !error && records.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Date', 'Asset', 'Type', 'Description', 'Cost', 'Performed By'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {records.map((w) => (
                      <tr key={w.id} className="hover:bg-gray-50 align-top">
                        <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">
                          {fmtDate(w.completed_date)}
                          <div className="text-xs text-gray-500">{w.work_order_number}</div>
                        </td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">
                          {w.asset_name}
                          <div className="text-xs font-normal text-gray-500">{w.asset_type_display}</div>
                        </td>
                        <td className="px-4 py-3"><Pill className={MAINTENANCE_TYPE_BADGE[w.maintenance_type]}>{w.maintenance_type_display}</Pill></td>
                        <td className="px-4 py-3 text-sm text-gray-700 max-w-md">
                          {w.title}
                          {w.completion_notes && <div className="text-xs text-gray-500">{w.completion_notes}</div>}
                        </td>
                        <td className="px-4 py-3 text-sm whitespace-nowrap">
                          <span className="font-semibold text-mofad-green">{formatCurrency(num(w.total_cost))}</span>
                          <div className="text-xs text-gray-500">Labour {formatCurrency(num(w.labour_cost))} · Parts {formatCurrency(num(w.parts_cost))}</div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {w.performed_by || '-'}
                          {w.duration_days != null && <div className="text-xs text-gray-500">{w.duration_days} day(s)</div>}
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
    </AppLayout>
  )
}
