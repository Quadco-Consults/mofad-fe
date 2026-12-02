'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
  Wrench,
  Settings,
  AlertTriangle,
  CheckCircle,
  Clock,
  Calendar,
  DollarSign,
  FileText,
  Plus,
  Search,
  RefreshCw,
  Target,
  Gauge,
  Users,
  BookOpen,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { StatValue } from '@/components/ui/StatValue'
import {
  ASSET_TYPE_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  PRIORITY_OPTIONS,
  WORK_ORDER_STATUS_OPTIONS,
  maintenanceApi,
  type WorkOrder,
} from '@/lib/api/maintenance'
import { formatCurrency } from '@/lib/utils'
import { Pill, StatCard, TableState, filterClass, fmtDate, num } from '../fleet-management/_components/shared'
import {
  DUE_STATUS_BADGE,
  MAINTENANCE_TYPE_BADGE,
  PRIORITY_BADGE,
  WORK_ORDER_STATUS_BADGE,
} from './_components/common'
import { WorkOrderActions } from './_components/WorkOrderActions'
import { WorkOrderFormDialog } from './_components/WorkOrderFormDialog'

const PAGE_SIZE = 10

export default function MaintenancePage() {
  const can = useCan()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [assetFilter, setAssetFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [emergency, setEmergency] = useState(false)
  const [editing, setEditing] = useState<WorkOrder | null>(null)

  const filters = {
    search: searchTerm,
    status: statusFilter,
    maintenance_type: typeFilter,
    priority: priorityFilter,
    asset_type: assetFilter,
  }

  const summaryQuery = useQuery({ queryKey: ['maintenance', 'summary'], queryFn: () => maintenanceApi.summary() })
  const ordersQuery = useQuery({
    queryKey: ['maintenance', 'work-orders', 'overview', page, filters],
    queryFn: () => maintenanceApi.listWorkOrders({ ...filters, page, size: PAGE_SIZE }),
  })

  const summary = summaryQuery.data
  const orders = ordersQuery.data?.results ?? []
  const totalCount = ordersQuery.data?.paginator?.count ?? 0
  const totalPages = ordersQuery.data?.paginator?.total_pages ?? 1
  const filtered = Boolean(searchTerm || [statusFilter, typeFilter, priorityFilter, assetFilter].some((f) => f !== 'all'))

  const applyFilter = (setter: (v: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }

  const openCreate = (isEmergency: boolean) => {
    setEditing(null)
    setEmergency(isEmergency)
    setFormOpen(true)
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1">Maintenance Management</h1>
            <p className="text-gray-600">Plan, track and manage vehicle, facility and equipment maintenance</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {can('maintenance.add_workorder') && (
            <Button className="bg-red-600 hover:bg-red-700" onClick={() => openCreate(true)}>
              <AlertTriangle className="h-4 w-4 mr-2" />
              Emergency Work Order
            </Button>
            )}
            {can('maintenance.add_workorder') && (
            <Button onClick={() => openCreate(false)}>
              <Plus className="h-4 w-4 mr-2" />
              New Work Order
            </Button>
            )}
            <Button variant="outline" aria-label="Refresh" onClick={() => { summaryQuery.refetch(); ordersQuery.refetch() }}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {summaryQuery.error ? (
          <Card>
            <CardContent className="p-4 text-sm text-red-600">
              Could not load maintenance summary: {(summaryQuery.error as { message?: string }).message || 'unknown error'}
            </CardContent>
          </Card>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Work Orders" icon={FileText} value={summary?.total_work_orders ?? 0} sub="All time" />
          <StatCard label="Open Work Orders" icon={Clock} color="text-yellow-600" value={summary?.open_work_orders ?? 0}
            sub={summary ? `${summary.in_progress} in progress · ${summary.on_hold} on hold` : undefined} />
          <StatCard label="Completed" icon={CheckCircle} color="text-green-600" value={summary?.completed_this_month ?? 0}
            sub={summary ? `This month · ${summary.completed_ytd} this year` : 'This month'} />
          <StatCard label="Maintenance Cost" hint icon={DollarSign} color="text-red-600"
            value={<StatValue value={summary?.spend_this_month ?? 0} />}
            sub={summary ? `This month · ${formatCurrency(num(summary.spend_ytd))} YTD` : 'This month'} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Overdue Work Orders" icon={AlertTriangle} color="text-red-600" value={summary?.overdue_work_orders ?? 0}
            sub={summary ? `${summary.plans_overdue} plans overdue · ${summary.plans_due_soon} due soon` : undefined} />
          <StatCard label="Emergency / Breakdown" icon={Wrench} color="text-orange-600" value={summary?.urgent_open ?? 0} sub="Open" />
          <StatCard label="Avg Completion Time" icon={Gauge} color="text-blue-600"
            value={summary?.average_completion_days != null ? `${summary.average_completion_days} days` : '-'} sub="Started to completed, this year" />
          <StatCard label="Preventive Share" icon={Target} color="text-green-600"
            value={summary?.preventive_ratio_ytd != null ? `${summary.preventive_ratio_ytd}%` : '-'} sub="Of jobs completed this year" />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row lg:flex-wrap gap-3">
              <div className="relative flex-1 min-w-[14rem]">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search work orders..."
                  value={searchTerm}
                  onChange={(e) => applyFilter(setSearchTerm)(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green"
                />
              </div>
              <select className={filterClass} value={statusFilter} onChange={(e) => applyFilter(setStatusFilter)(e.target.value)}>
                <option value="all">All statuses</option>
                {WORK_ORDER_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={typeFilter} onChange={(e) => applyFilter(setTypeFilter)(e.target.value)}>
                <option value="all">All types</option>
                {MAINTENANCE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={priorityFilter} onChange={(e) => applyFilter(setPriorityFilter)(e.target.value)}>
                <option value="all">All priorities</option>
                {PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select className={filterClass} value={assetFilter} onChange={(e) => applyFilter(setAssetFilter)(e.target.value)}>
                <option value="all">All assets</option>
                {ASSET_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Wrench className="h-5 w-5 mr-2" />
                Maintenance Work Orders
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <TableState
                isLoading={ordersQuery.isLoading}
                error={ordersQuery.error}
                isEmpty={orders.length === 0}
                emptyIcon={Wrench}
                emptyTitle="No work orders found"
                emptyText={filtered ? 'Try adjusting your filters.' : 'Create a work order to start tracking maintenance.'}
                action={can('maintenance.add_workorder') && <Button onClick={() => openCreate(false)}><Plus className="h-4 w-4 mr-2" />New Work Order</Button>}
              />
              {!ordersQuery.isLoading && !ordersQuery.error && orders.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        {['Work Order', 'Asset', 'Type', 'Priority', 'Assigned To', 'Cost', 'Status', 'Actions'].map((h) => (
                          <th key={h} className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {orders.map((w) => (
                        <tr key={w.id} className="hover:bg-gray-50 align-top">
                          <td className="py-3 px-4">
                            <p className="font-medium text-gray-900 whitespace-nowrap">{w.work_order_number}</p>
                            <p className="text-sm text-gray-600">{w.title}</p>
                            <p className="text-xs text-gray-500">{w.scheduled_date ? `Scheduled ${fmtDate(w.scheduled_date)}` : `Raised ${fmtDate(w.created_datetime)}`}</p>
                          </td>
                          <td className="py-3 px-4">
                            <Pill className="bg-gray-100 text-gray-700">{w.asset_type_display}</Pill>
                            <p className="text-sm font-medium text-gray-900 mt-1">{w.asset_name}</p>
                            {w.location && <p className="text-xs text-gray-500">{w.location}</p>}
                          </td>
                          <td className="py-3 px-4"><Pill className={MAINTENANCE_TYPE_BADGE[w.maintenance_type]}>{w.maintenance_type_display}</Pill></td>
                          <td className="py-3 px-4"><Pill className={PRIORITY_BADGE[w.priority]}>{w.priority_display}</Pill></td>
                          <td className="py-3 px-4 text-sm text-gray-700">
                            {w.assigned_to_name || w.provider_name || '-'}
                            {w.assigned_to_name && w.provider_name && <p className="text-xs text-gray-500">{w.provider_name}</p>}
                          </td>
                          <td className="py-3 px-4 text-sm text-right whitespace-nowrap">
                            <p className="font-bold text-gray-900">{formatCurrency(num(w.estimated_cost))}</p>
                            {num(w.total_cost) > 0 && <p className="text-xs text-gray-500">Actual: {formatCurrency(num(w.total_cost))}</p>}
                          </td>
                          <td className="py-3 px-4">
                            <Pill className={WORK_ORDER_STATUS_BADGE[w.status]}>{w.status_display}</Pill>
                            {w.is_overdue && <p className="text-xs text-red-600 mt-1">Overdue</p>}
                          </td>
                          <td className="py-3 px-4">
                            <WorkOrderActions workOrder={w} onEdit={(wo) => { setEditing(wo); setFormOpen(true) }} />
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
                <Calendar className="h-5 w-5 mr-2" />
                Next Planned Maintenance
              </CardTitle>
            </CardHeader>
            <CardContent>
              {summaryQuery.isLoading ? (
                <p className="text-sm text-gray-500">Loading...</p>
              ) : !summary || summary.upcoming_plans.length === 0 ? (
                <div className="text-center py-6">
                  <Calendar className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm text-gray-600">No active maintenance plans with a due date.</p>
                  <Link href="/admin/maintenance/preventive" className="text-sm text-mofad-green hover:underline">Set up a plan</Link>
                </div>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {summary.upcoming_plans.map((p) => {
                    const badge = DUE_STATUS_BADGE[p.due_status] ?? DUE_STATUS_BADGE.upcoming
                    return (
                      <li key={p.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{p.name}</p>
                          <p className="text-xs text-gray-500 truncate">{p.asset_name} · {fmtDate(p.next_due_date)}</p>
                        </div>
                        <Pill className={badge.className}>{badge.label}</Pill>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Settings className="h-5 w-5 mr-2" />
              Maintenance Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { href: '/admin/maintenance/schedule', label: 'Maintenance Schedule', icon: Calendar },
                { href: '/admin/maintenance/preventive', label: 'Preventive Programs', icon: Target },
                { href: '/admin/maintenance/history', label: 'Maintenance History', icon: BookOpen },
                { href: '/admin/maintenance/providers', label: `Service Providers${summary ? ` (${summary.active_providers})` : ''}`, icon: Users },
              ].map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href}
                  className="h-20 flex flex-col items-center justify-center text-center rounded-md border border-gray-300 bg-white hover:bg-gray-50 text-sm font-medium text-gray-700 px-2">
                  <Icon className="h-6 w-6 mb-2" />
                  {label}
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <WorkOrderFormDialog
        open={formOpen}
        workOrder={editing}
        defaults={emergency ? { maintenance_type: 'emergency', priority: 'critical' } : undefined}
        onClose={() => setFormOpen(false)}
      />
    </AppLayout>
  )
}
