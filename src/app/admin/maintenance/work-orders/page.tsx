'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Plus, Search, Download, Clock, CheckCircle, AlertTriangle, PauseCircle } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import {
  ASSET_TYPE_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  PRIORITY_OPTIONS,
  WORK_ORDER_STATUS_OPTIONS,
  maintenanceApi,
  type WorkOrder,
} from '@/lib/api/maintenance'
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
} from '../../fleet-management/_components/shared'
import { MAINTENANCE_TYPE_BADGE, PRIORITY_BADGE, WORK_ORDER_STATUS_BADGE } from '../_components/common'
import { WorkOrderActions } from '../_components/WorkOrderActions'
import { WorkOrderFormDialog } from '../_components/WorkOrderFormDialog'

const PAGE_SIZE = 20

export default function WorkOrdersPage() {
  const can = useCan()
  const { addToast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [assetFilter, setAssetFilter] = useState('all')
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<WorkOrder | null>(null)
  const [exporting, setExporting] = useState(false)

  const filters = {
    search: searchTerm,
    status: statusFilter,
    maintenance_type: typeFilter,
    priority: priorityFilter,
    asset_type: assetFilter,
    overdue: overdueOnly ? true : undefined,
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ['maintenance', 'work-orders', page, filters],
    queryFn: () => maintenanceApi.listWorkOrders({ ...filters, page, size: PAGE_SIZE }),
  })
  const { data: stats } = useQuery({
    queryKey: ['maintenance', 'work-order-stats'],
    queryFn: () => maintenanceApi.workOrderStats(),
  })

  const orders = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1
  const filtered = Boolean(searchTerm || overdueOnly || [statusFilter, typeFilter, priorityFilter, assetFilter].some((f) => f !== 'all'))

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
      const all = await maintenanceApi.listWorkOrders({ ...filters, size: 1000 })
      downloadCsv(
        'work-orders.csv',
        ['Number', 'Title', 'Asset', 'Asset type', 'Type', 'Priority', 'Status', 'Provider', 'Technician',
          'Scheduled', 'Started', 'Completed', 'Estimated', 'Labour', 'Parts', 'Total'],
        all.results.map((w) => [w.work_order_number, w.title, w.asset_name, w.asset_type_display,
          w.maintenance_type_display, w.priority_display, w.status_display, w.provider_name, w.assigned_to_name,
          w.scheduled_date, w.started_date, w.completed_date, w.estimated_cost, w.labour_cost, w.parts_cost, w.total_cost])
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
            <h1 className="text-2xl font-bold text-gray-900">Work Orders</h1>
            <p className="text-gray-600">Manage maintenance work orders and repairs</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
            {can('maintenance.add_workorder') && (
            <Button className="bg-mofad-green hover:bg-mofad-green/90 text-white" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              New Work Order
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard label="Total Orders" icon={ClipboardList} value={stats?.total ?? 0} />
          <StatCard label="Open" icon={Clock} color="text-blue-600" value={stats?.open ?? 0} />
          <StatCard label="In Progress" icon={ClipboardList} color="text-yellow-600" value={stats?.in_progress ?? 0}
            sub={stats ? `${stats.on_hold} on hold` : undefined} />
          <StatCard label="Overdue" icon={AlertTriangle} color="text-red-600" value={stats?.overdue ?? 0}
            sub="Past scheduled date, not finished" />
          <StatCard label="Completed" icon={CheckCircle} color="text-green-600" value={stats?.completed ?? 0} />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row lg:flex-wrap gap-3">
              <div className="relative flex-1 min-w-[14rem]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by number, issue, asset, provider..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                />
              </div>
              <select className={filterClass} value={statusFilter} onChange={(e) => applyFilter(setStatusFilter)(e.target.value)} aria-label="Status">
                <option value="all">All statuses</option>
                {WORK_ORDER_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={typeFilter} onChange={(e) => applyFilter(setTypeFilter)(e.target.value)} aria-label="Type">
                <option value="all">All types</option>
                {MAINTENANCE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={priorityFilter} onChange={(e) => applyFilter(setPriorityFilter)(e.target.value)} aria-label="Priority">
                <option value="all">All priorities</option>
                {PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={assetFilter} onChange={(e) => applyFilter(setAssetFilter)(e.target.value)} aria-label="Asset type">
                <option value="all">All assets</option>
                {ASSET_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm text-gray-700 px-1">
                <input type="checkbox" checked={overdueOnly} onChange={(e) => { setOverdueOnly(e.target.checked); setPage(1) }} />
                Overdue only
              </label>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>All Work Orders</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={orders.length === 0}
              emptyIcon={ClipboardList}
              emptyTitle="No work orders found"
              emptyText={filtered ? 'Try adjusting your filters.' : 'Create a work order to start tracking maintenance.'}
              action={can('maintenance.add_workorder') && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />New Work Order</Button>}
            />
            {!isLoading && !error && orders.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Order #', 'Asset', 'Issue', 'Type', 'Priority', 'Status', 'Assigned To', 'Scheduled', 'Cost', 'Actions'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {orders.map((w) => (
                      <tr key={w.id} className="hover:bg-gray-50 align-top">
                        <td className="px-4 py-3 text-sm font-medium text-gray-900 whitespace-nowrap">
                          {w.work_order_number}
                          <div className="text-xs font-normal text-gray-500">{fmtDate(w.created_datetime)}</div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {w.asset_name}
                          <div className="text-xs text-gray-500">{w.asset_type_display}{w.location ? ` · ${w.location}` : ''}</div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 max-w-xs">
                          {w.title}
                          {w.schedule_name && <div className="text-xs text-gray-500">Plan: {w.schedule_name}</div>}
                        </td>
                        <td className="px-4 py-3"><Pill className={MAINTENANCE_TYPE_BADGE[w.maintenance_type]}>{w.maintenance_type_display}</Pill></td>
                        <td className="px-4 py-3"><Pill className={PRIORITY_BADGE[w.priority]}>{w.priority_display}</Pill></td>
                        <td className="px-4 py-3">
                          <Pill className={WORK_ORDER_STATUS_BADGE[w.status]}>
                            {w.status === 'on_hold' && <PauseCircle className="w-3 h-3" />}
                            {w.status_display}
                          </Pill>
                          {w.is_overdue && <div className="text-xs text-red-600 mt-1">Overdue</div>}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">
                          {w.provider_name || w.assigned_to_name || '-'}
                          {w.provider_name && w.assigned_to_name && <div className="text-xs text-gray-500">{w.assigned_to_name}</div>}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{fmtDate(w.scheduled_date)}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                          {w.status === 'completed' ? (
                            <span className="font-semibold text-mofad-green">{formatCurrency(num(w.total_cost))}</span>
                          ) : (
                            <>
                              <span>{num(w.estimated_cost) ? formatCurrency(num(w.estimated_cost)) : '-'}</span>
                              {num(w.estimated_cost) > 0 && <div className="text-xs text-gray-500">estimate</div>}
                            </>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <WorkOrderActions workOrder={w} onEdit={(wo) => { setEditing(wo); setFormOpen(true) }} />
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

      <WorkOrderFormDialog open={formOpen} workOrder={editing} onClose={() => setFormOpen(false)} />
    </AppLayout>
  )
}
