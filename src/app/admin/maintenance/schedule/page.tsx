'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Calendar, Plus, Search, Download, Clock, CheckCircle, AlertTriangle, ClipboardPlus, Edit, Trash2 } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { DUE_STATUS_OPTIONS, maintenanceApi, type MaintenanceSchedule } from '@/lib/api/maintenance'
import { formatNumber } from '@/lib/utils'
import {
  Pill,
  StatCard,
  TableState,
  downloadCsv,
  errorMessage,
  filterClass,
  fmtDate,
} from '../../fleet-management/_components/shared'
import { DUE_STATUS_BADGE, describeInterval } from '../_components/common'
import { ScheduleFormDialog } from '../_components/ScheduleFormDialog'

const PAGE_SIZE = 20

function dueText(s: MaintenanceSchedule): string {
  const parts: string[] = []
  if (s.days_remaining != null) {
    parts.push(s.days_remaining < 0 ? `${Math.abs(s.days_remaining)} days late` : s.days_remaining === 0 ? 'due today' : `in ${s.days_remaining} days`)
  }
  if (s.km_remaining != null) {
    parts.push(s.km_remaining <= 0 ? `${formatNumber(Math.abs(s.km_remaining))} km over` : `${formatNumber(s.km_remaining)} km to go`)
  }
  return parts.join(' · ')
}

export default function MaintenanceSchedulePage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [dueFilter, setDueFilter] = useState('all')
  const [assetFilter, setAssetFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<MaintenanceSchedule | null>(null)
  const [toDelete, setToDelete] = useState<MaintenanceSchedule | null>(null)
  const [exporting, setExporting] = useState(false)

  const filters = {
    search: searchTerm,
    due_status: dueFilter,
    has_vehicle: assetFilter === 'all' ? undefined : assetFilter === 'vehicles',
    // Inactive plans only show when asked for.
    is_active: dueFilter === 'inactive' ? undefined : true,
    ordering: 'next_due_date',
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ['maintenance', 'schedules', 'due-list', page, filters],
    queryFn: () => maintenanceApi.listSchedules({ ...filters, page, size: PAGE_SIZE }),
  })
  const { data: stats } = useQuery({
    queryKey: ['maintenance', 'schedule-stats'],
    queryFn: () => maintenanceApi.scheduleStats(),
  })

  const raiseMutation = useMutation({
    mutationFn: (id: number) => maintenanceApi.raiseWorkOrder(id),
    onSuccess: (wo) => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      addToast({ type: 'success', title: 'Work order created', message: `${wo.work_order_number} scheduled for ${fmtDate(wo.scheduled_date)}` })
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not create work order', message: errorMessage(err) }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => maintenanceApi.deleteSchedule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: 'Plan deleted' })
      setToDelete(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Could not delete plan', message: errorMessage(err) })
      setToDelete(null)
    },
  })

  const schedules = data?.results ?? []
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
      const all = await maintenanceApi.listSchedules({ ...filters, size: 1000 })
      downloadCsv(
        'maintenance-schedule.csv',
        ['Asset', 'Task', 'Interval', 'Last done', 'Last done km', 'Next due', 'Next due km', 'Status', 'Provider', 'Open work order'],
        all.results.map((s) => [s.asset_name, s.name, describeInterval(s.interval_days, s.interval_km), s.last_done_date,
          s.last_done_km, s.next_due_date, s.next_due_km, DUE_STATUS_BADGE[s.due_status]?.label, s.provider_name,
          s.open_work_order?.work_order_number])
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
            <h1 className="text-2xl font-bold text-gray-900">Maintenance Schedule</h1>
            <p className="text-gray-600">What falls due next across vehicles and equipment</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
            {can('maintenance.add_maintenanceschedule') && (
            <Button className="bg-mofad-green hover:bg-mofad-green/90 text-white" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              Schedule Maintenance
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Overdue" icon={AlertTriangle} color="text-red-600" value={stats?.overdue ?? 0} />
          <StatCard label="Due Soon" icon={Clock} color="text-amber-600" value={stats?.due_soon ?? 0} sub="Within 14 days / 500 km" />
          <StatCard label="Upcoming" icon={Calendar} value={stats?.upcoming ?? 0} />
          <StatCard label="Active Plans" icon={CheckCircle} color="text-green-600" value={stats?.active_plans ?? 0}
            sub={stats ? `${stats.due_this_month} due this month` : undefined} />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by task, vehicle or equipment..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                />
              </div>
              <select className={filterClass} value={dueFilter} onChange={(e) => applyFilter(setDueFilter)(e.target.value)} aria-label="Due status">
                <option value="all">All active plans</option>
                {DUE_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={assetFilter} onChange={(e) => applyFilter(setAssetFilter)(e.target.value)} aria-label="Asset">
                <option value="all">Vehicles & equipment</option>
                <option value="vehicles">Vehicles only</option>
                <option value="equipment">Equipment only</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Maintenance Schedule</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={schedules.length === 0}
              emptyIcon={Calendar}
              emptyTitle="Nothing scheduled"
              emptyText={searchTerm || dueFilter !== 'all' || assetFilter !== 'all' ? 'Try adjusting your filters.' : 'Create a maintenance plan to build the schedule.'}
              action={can('maintenance.add_maintenanceschedule') && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />Schedule Maintenance</Button>}
            />
            {!isLoading && !error && schedules.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Asset', 'Maintenance', 'Last Service', 'Next Due', 'Status', 'Work Order', 'Actions'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {schedules.map((s) => {
                      const badge = DUE_STATUS_BADGE[s.due_status] ?? DUE_STATUS_BADGE.upcoming
                      return (
                        <tr key={s.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <div className="text-sm font-medium text-gray-900">{s.asset_name}</div>
                            <div className="text-xs text-gray-500">
                              {s.vehicle ? `${s.vehicle_name} · ${formatNumber(s.vehicle_odometer_km ?? 0)} km` : s.location || 'Equipment'}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700">
                            {s.name}
                            <div className="text-xs text-gray-500">{describeInterval(s.interval_days, s.interval_km)}</div>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                            {fmtDate(s.last_done_date)}
                            {s.last_done_km != null && <div className="text-xs text-gray-500">{formatNumber(s.last_done_km)} km</div>}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                            {s.next_due_date ? fmtDate(s.next_due_date) : s.next_due_km != null ? `${formatNumber(s.next_due_km)} km` : '-'}
                            {s.next_due_date && s.next_due_km != null && <div className="text-xs text-gray-500">or {formatNumber(s.next_due_km)} km</div>}
                            <div className="text-xs text-gray-500">{dueText(s)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <Pill className={badge.className}>
                              {s.due_status === 'overdue' && <AlertTriangle className="w-3 h-3" />}
                              {s.due_status === 'due_soon' && <Clock className="w-3 h-3" />}
                              {badge.label}
                            </Pill>
                          </td>
                          <td className="px-4 py-3 text-sm">
                            {s.open_work_order ? (
                              <Link href="/admin/maintenance/work-orders" className="text-mofad-green hover:underline">
                                {s.open_work_order.work_order_number}
                              </Link>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1">
                              {s.is_active && !s.open_work_order && can('maintenance.change_maintenanceschedule') && (
                                <Button variant="ghost" size="sm" title="Create work order" disabled={raiseMutation.isPending}
                                  onClick={() => raiseMutation.mutate(s.id)}>
                                  <ClipboardPlus className="w-4 h-4 text-mofad-green" />
                                </Button>
                              )}
                              {can('maintenance.change_maintenanceschedule') && (
                              <Button variant="ghost" size="sm" title="Edit plan" onClick={() => { setEditing(s); setFormOpen(true) }}>
                                <Edit className="w-4 h-4" />
                              </Button>
                              )}
                              {can('maintenance.delete_maintenanceschedule') && (
                              <Button variant="ghost" size="sm" title="Delete plan" onClick={() => setToDelete(s)}>
                                <Trash2 className="w-4 h-4 text-red-600" />
                              </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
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

      <ScheduleFormDialog open={formOpen} schedule={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete maintenance plan"
        message={`Delete "${toDelete?.name}" for ${toDelete?.asset_name}? Past work orders stay in the history. To pause it instead, edit the plan and untick Active.`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </AppLayout>
  )
}
