'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Wrench, Plus, Download, CheckCircle, Clock, Search, Edit, Trash2, Power, Truck, Settings } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { maintenanceApi, type MaintenanceSchedule } from '@/lib/api/maintenance'
import { formatCurrency, formatNumber } from '@/lib/utils'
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
import { DUE_STATUS_BADGE, PRIORITY_BADGE, describeInterval } from '../_components/common'
import { ScheduleFormDialog } from '../_components/ScheduleFormDialog'

const PAGE_SIZE = 12

export default function PreventiveMaintenancePage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [activeFilter, setActiveFilter] = useState('true')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<MaintenanceSchedule | null>(null)
  const [toDelete, setToDelete] = useState<MaintenanceSchedule | null>(null)
  const [exporting, setExporting] = useState(false)

  const filters = { search: searchTerm, is_active: activeFilter, ordering: 'name' }

  const { data, isLoading, error } = useQuery({
    queryKey: ['maintenance', 'schedules', 'programs', page, filters],
    queryFn: () => maintenanceApi.listSchedules({ ...filters, page, size: PAGE_SIZE }),
  })
  const { data: stats } = useQuery({
    queryKey: ['maintenance', 'schedule-stats'],
    queryFn: () => maintenanceApi.scheduleStats(),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['maintenance'] })
    queryClient.invalidateQueries({ queryKey: ['fleet'] })
  }

  const toggleMutation = useMutation({
    mutationFn: (plan: MaintenanceSchedule) => maintenanceApi.updateSchedule(plan.id, { is_active: !plan.is_active }),
    onSuccess: (plan) => {
      invalidate()
      addToast({ type: 'success', title: plan.is_active ? 'Program activated' : 'Program paused', message: plan.name })
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not update program', message: errorMessage(err) }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => maintenanceApi.deleteSchedule(id),
    onSuccess: () => {
      invalidate()
      addToast({ type: 'success', title: 'Program deleted' })
      setToDelete(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Could not delete program', message: errorMessage(err) })
      setToDelete(null)
    },
  })

  const plans = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const all = await maintenanceApi.listSchedules({ ...filters, size: 1000 })
      downloadCsv(
        'preventive-programs.csv',
        ['Task', 'Asset', 'Interval', 'Priority', 'Provider', 'Estimated cost', 'Last done', 'Next due', 'Next due km', 'Active'],
        all.results.map((p) => [p.name, p.asset_name, describeInterval(p.interval_days, p.interval_km), p.priority_display,
          p.provider_name, p.estimated_cost, p.last_done_date, p.next_due_date, p.next_due_km, p.is_active ? 'Yes' : 'No'])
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
            <h1 className="text-2xl font-bold text-gray-900">Preventive Maintenance</h1>
            <p className="text-gray-600">Set up and track recurring preventive maintenance programs</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
            {can('maintenance.add_maintenanceschedule') && (
            <Button className="bg-mofad-green hover:bg-mofad-green/90 text-white" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              New PM Program
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Active Programs" icon={Wrench} value={stats?.active_plans ?? 0}
            sub={stats ? `${stats.inactive_plans} paused` : undefined} />
          <StatCard label="Due This Month" icon={Clock} color="text-yellow-600" value={stats?.due_this_month ?? 0}
            sub={stats ? `${stats.overdue} overdue` : undefined} />
          <StatCard label="Completed This Year" icon={CheckCircle} color="text-green-600" value={stats?.completed_this_year ?? 0}
            sub="Preventive work orders" />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search programs..."
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1) }}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                />
              </div>
              <select className={filterClass} value={activeFilter} onChange={(e) => { setActiveFilter(e.target.value); setPage(1) }}>
                <option value="true">Active programs</option>
                <option value="false">Paused programs</option>
                <option value="all">All programs</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preventive Maintenance Programs</CardTitle>
          </CardHeader>
          <CardContent>
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={plans.length === 0}
              emptyIcon={Wrench}
              emptyTitle="No programs found"
              emptyText={searchTerm || activeFilter !== 'true' ? 'Try adjusting your filters.' : 'Create a program such as "Oil change every 5,000 km or 3 months".'}
              action={can('maintenance.add_maintenanceschedule') && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />New PM Program</Button>}
            />
            {!isLoading && !error && plans.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {plans.map((p) => {
                  const due = DUE_STATUS_BADGE[p.due_status] ?? DUE_STATUS_BADGE.upcoming
                  return (
                    <div key={p.id} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-gray-900">{p.name}</h3>
                          <p className="text-sm text-gray-600">{describeInterval(p.interval_days, p.interval_km)}</p>
                        </div>
                        <div className="flex flex-wrap gap-1 justify-end">
                          <Pill className={p.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}>
                            {p.is_active ? 'Active' : 'Paused'}
                          </Pill>
                          {p.is_active && <Pill className={due.className}>{due.label}</Pill>}
                        </div>
                      </div>
                      <p className="text-sm text-gray-700 flex items-center gap-1">
                        {p.vehicle ? <Truck className="w-4 h-4 text-gray-400" /> : <Settings className="w-4 h-4 text-gray-400" />}
                        Covers: {p.asset_name}{p.vehicle_name ? ` (${p.vehicle_name})` : ''}
                      </p>
                      <div className="grid grid-cols-2 gap-2 mt-3 text-xs text-gray-600">
                        <div>Last done: <span className="text-gray-900">{fmtDate(p.last_done_date)}{p.last_done_km != null ? ` · ${formatNumber(p.last_done_km)} km` : ''}</span></div>
                        <div>Next due: <span className="text-gray-900">{fmtDate(p.next_due_date)}{p.next_due_km != null ? ` · ${formatNumber(p.next_due_km)} km` : ''}</span></div>
                        <div>Provider: <span className="text-gray-900">{p.provider_name || 'In-house'}</span></div>
                        <div>Est. cost: <span className="text-gray-900">{num(p.estimated_cost) ? formatCurrency(num(p.estimated_cost)) : '-'}</span></div>
                      </div>
                      <div className="flex items-center justify-between mt-3">
                        <Pill className={PRIORITY_BADGE[p.priority]}>{p.priority_display} priority</Pill>
                        <div className="flex items-center gap-1">
                          {can('maintenance.change_maintenanceschedule') && (
                          <Button variant="ghost" size="sm" title={p.is_active ? 'Pause program' : 'Activate program'}
                            disabled={toggleMutation.isPending} onClick={() => toggleMutation.mutate(p)}>
                            <Power className={`w-4 h-4 ${p.is_active ? 'text-orange-600' : 'text-green-600'}`} />
                          </Button>
                          )}
                          {can('maintenance.change_maintenanceschedule') && (
                          <Button variant="ghost" size="sm" title="Edit" onClick={() => { setEditing(p); setFormOpen(true) }}>
                            <Edit className="w-4 h-4" />
                          </Button>
                          )}
                          {can('maintenance.delete_maintenanceschedule') && (
                          <Button variant="ghost" size="sm" title="Delete" onClick={() => setToDelete(p)}>
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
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
        title="Delete program"
        message={`Delete "${toDelete?.name}" for ${toDelete?.asset_name}? Completed work stays in the history; pausing keeps the program for later.`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </AppLayout>
  )
}
