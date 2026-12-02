'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserCheck, Plus, Search, Download, Truck, Users, CheckCircle, Edit, Trash2, XCircle } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useToast } from '@/components/ui/Toast'
import { fleetApi, today, type VehicleAssignment } from '@/lib/api/fleet'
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
  useEmployeeOptions,
  useVehicleOptions,
} from '../_components/shared'

const PAGE_SIZE = 20

const STATUS_BADGE: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  completed: 'bg-gray-100 text-gray-800',
  cancelled: 'bg-red-100 text-red-800',
}

function AssignmentFormDialog({
  open,
  assignment,
  onClose,
}: {
  open: boolean
  assignment: VehicleAssignment | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const { data: vehicles = [] } = useVehicleOptions(open && !assignment)
  const { data: employees = [] } = useEmployeeOptions(open && !assignment)
  const [form, setForm] = useState({ vehicle: 0, employee: 0, start_date: today(), end_date: '', purpose: '', notes: '' })

  useEffect(() => {
    if (!open) return
    setForm(
      assignment
        ? {
            vehicle: assignment.vehicle,
            employee: assignment.employee,
            start_date: assignment.start_date,
            end_date: assignment.end_date ?? '',
            purpose: assignment.purpose,
            notes: assignment.notes,
          }
        : { vehicle: 0, employee: 0, start_date: today(), end_date: '', purpose: '', notes: '' }
    )
  }, [open, assignment])

  const mutation = useMutation({
    mutationFn: () => {
      const body = {
        start_date: form.start_date,
        end_date: form.end_date || null,
        purpose: form.purpose,
        notes: form.notes,
      }
      return assignment
        ? fleetApi.updateAssignment(assignment.id, body)
        : fleetApi.createAssignment({ ...body, vehicle: form.vehicle, employee: form.employee })
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({
        type: 'success',
        title: assignment ? 'Assignment updated' : 'Vehicle assigned',
        message: `${saved.vehicle_registration} - ${saved.employee_name ?? ''}`,
      })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save assignment', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!assignment && (!form.vehicle || !form.employee)) {
      addToast({ type: 'error', title: 'Missing details', message: 'Choose a vehicle and an employee.' })
      return
    }
    mutation.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{assignment ? `Edit assignment - ${assignment.vehicle_registration}` : 'New Assignment'}</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {assignment ? (
              <div className="sm:col-span-2 text-sm text-gray-700">
                <span className="font-medium">{assignment.vehicle_registration}</span> assigned to{' '}
                <span className="font-medium">{assignment.employee_name}</span>
              </div>
            ) : (
              <>
                <FormField label="Vehicle" required>
                  <SearchableSelect
                    options={vehicles.filter((v) => v.status !== 'retired')}
                    value={form.vehicle || null}
                    onChange={(v) => setForm((f) => ({ ...f, vehicle: Number(v) || 0 }))}
                    placeholder="Select vehicle"
                  />
                </FormField>
                <FormField label="Assign to" required>
                  <SearchableSelect
                    options={employees}
                    value={form.employee || null}
                    onChange={(v) => setForm((f) => ({ ...f, employee: Number(v) || 0 }))}
                    placeholder="Select employee"
                  />
                </FormField>
              </>
            )}
            <FormField label="Start date" required>
              <input type="date" required className={inputClass} value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} />
            </FormField>
            <FormField label="Planned end date">
              <input type="date" className={inputClass} value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} />
            </FormField>
            <FormField label="Purpose" className="sm:col-span-2">
              <input className={inputClass} value={form.purpose} placeholder="e.g. Sales route - Lagos zone"
                onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))} />
            </FormField>
            <FormField label="Notes" className="sm:col-span-2">
              <textarea rows={2} className={inputClass} value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-mofad-green hover:bg-mofad-green/90 text-white">
              {assignment ? 'Save changes' : 'Assign vehicle'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function CloseAssignmentDialog({
  target,
  onClose,
}: {
  target: { assignment: VehicleAssignment; mode: 'complete' | 'cancel' } | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [endDate, setEndDate] = useState(today())
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (target) {
      setEndDate(today())
      setNotes(target.assignment.notes)
    }
  }, [target])

  const mutation = useMutation({
    mutationFn: () => {
      const { assignment, mode } = target!
      const body = { end_date: endDate, notes }
      return mode === 'complete'
        ? fleetApi.completeAssignment(assignment.id, body)
        : fleetApi.cancelAssignment(assignment.id, body)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: `Assignment ${saved.status}`, message: `${saved.vehicle_registration} is now unassigned.` })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not update assignment', message: errorMessage(err) }),
  })

  const isComplete = target?.mode === 'complete'
  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate() }}>
          <DialogHeader>
            <DialogTitle>{isComplete ? 'Complete assignment' : 'Cancel assignment'}</DialogTitle>
            <p className="text-sm text-gray-600 mt-1">
              {target?.assignment.vehicle_registration} - {target?.assignment.employee_name}
            </p>
          </DialogHeader>
          <div className="px-6 pb-6 space-y-4">
            <FormField label="End date" required>
              <input type="date" required className={inputClass} value={endDate} min={target?.assignment.start_date}
                onChange={(e) => setEndDate(e.target.value)} />
            </FormField>
            <FormField label="Notes">
              <textarea rows={2} className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Back</Button>
            <Button type="submit" loading={mutation.isPending} variant={isComplete ? 'default' : 'destructive'}>
              {isComplete ? 'Complete' : 'Cancel assignment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function VehicleAssignmentsPage() {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<VehicleAssignment | null>(null)
  const [closing, setClosing] = useState<{ assignment: VehicleAssignment; mode: 'complete' | 'cancel' } | null>(null)
  const [toDelete, setToDelete] = useState<VehicleAssignment | null>(null)
  const [exporting, setExporting] = useState(false)

  const filters = { search: searchTerm, status: statusFilter }

  const { data, isLoading, error } = useQuery({
    queryKey: ['fleet', 'assignments', page, filters],
    queryFn: () => fleetApi.listAssignments({ ...filters, page, size: PAGE_SIZE }),
  })
  const { data: stats } = useQuery({
    queryKey: ['fleet', 'assignment-stats'],
    queryFn: () => fleetApi.assignmentStats(),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => fleetApi.deleteAssignment(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: 'Assignment deleted' })
      setToDelete(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Could not delete assignment', message: errorMessage(err) })
      setToDelete(null)
    },
  })

  const assignments = data?.results ?? []
  const totalCount = data?.paginator?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? 1

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const all = await fleetApi.listAssignments({ ...filters, size: 1000 })
      downloadCsv(
        'vehicle-assignments.csv',
        ['Vehicle', 'Assigned To', 'Employee No.', 'Purpose', 'Start', 'End', 'Status', 'Assigned By'],
        all.results.map((a) => [a.vehicle_registration, a.employee_name, a.employee_number, a.purpose,
          a.start_date, a.end_date, a.status_display, a.assigned_by_name])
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
            <h1 className="text-2xl font-bold text-gray-900">Vehicle Assignments</h1>
            <p className="text-gray-600">Manage vehicle assignments to drivers and staff</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} loading={exporting} disabled={totalCount === 0}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
            {can('fleet.add_vehicleassignment') && (
            <Button className="bg-mofad-green hover:bg-mofad-green/90 text-white" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              New Assignment
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Active Assignments" value={stats?.active ?? 0} icon={CheckCircle} color="text-green-600" />
          <StatCard label="Total Assignments" value={stats?.total ?? 0} icon={UserCheck}
            sub={stats ? `${stats.completed} completed, ${stats.cancelled} cancelled` : undefined} />
          <StatCard label="Assigned Vehicles" value={stats?.assigned_vehicles ?? 0} icon={Truck}
            sub={stats ? `${stats.assigned_employees} employees with a vehicle` : undefined} />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by vehicle, employee or purpose..."
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1) }}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green"
                />
              </div>
              <select className={filterClass} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}>
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>All Assignments</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              isEmpty={assignments.length === 0}
              emptyIcon={Users}
              emptyTitle="No assignments found"
              emptyText={searchTerm || statusFilter !== 'all' ? 'Try adjusting your filters.' : 'Assign a vehicle to a driver to get started.'}
              action={can('fleet.add_vehicleassignment') && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />New Assignment</Button>}
            />
            {!isLoading && !error && assignments.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Vehicle', 'Assigned To', 'Purpose', 'Start Date', 'End Date', 'Status', 'Assigned By', 'Actions'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {assignments.map((a) => (
                      <tr key={a.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <div className="text-sm font-medium text-gray-900">{a.vehicle_registration}</div>
                          <div className="text-xs text-gray-500">{a.vehicle_name}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sm text-gray-900">{a.employee_name}</div>
                          <div className="text-xs text-gray-500">{a.employee_number}</div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{a.purpose || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{fmtDate(a.start_date)}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{fmtDate(a.end_date)}</td>
                        <td className="px-4 py-3">
                          <Pill className={STATUS_BADGE[a.status] || STATUS_BADGE.completed}>{a.status_display}</Pill>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{a.assigned_by_name || '-'}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            {a.status === 'active' ? (
                              <>
                                {can('fleet.change_vehicleassignment') && (
                                <Button variant="ghost" size="sm" title="Edit" onClick={() => { setEditing(a); setFormOpen(true) }}>
                                  <Edit className="w-4 h-4" />
                                </Button>
                                )}
                                {can('fleet.change_vehicleassignment') && (
                                <Button variant="ghost" size="sm" title="Complete" onClick={() => setClosing({ assignment: a, mode: 'complete' })}>
                                  <CheckCircle className="w-4 h-4 text-green-600" />
                                </Button>
                                )}
                                {can('fleet.change_vehicleassignment') && (
                                <Button variant="ghost" size="sm" title="Cancel" onClick={() => setClosing({ assignment: a, mode: 'cancel' })}>
                                  <XCircle className="w-4 h-4 text-red-600" />
                                </Button>
                                )}
                              </>
                            ) : can('fleet.delete_vehicleassignment') && (
                              <Button variant="ghost" size="sm" title="Delete" onClick={() => setToDelete(a)}>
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

      <AssignmentFormDialog open={formOpen} assignment={editing} onClose={() => setFormOpen(false)} />
      <CloseAssignmentDialog target={closing} onClose={() => setClosing(null)} />
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete assignment"
        message={`Delete the ${toDelete?.status} assignment of ${toDelete?.vehicle_registration} to ${toDelete?.employee_name}?`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </AppLayout>
  )
}
