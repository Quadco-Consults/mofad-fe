'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building,
  CheckCircle,
  ClipboardPenLine,
  Clock,
  Edit,
  Eye,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { useAuthStore } from '@/store/authStore'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import {
  errorMessage,
  requisitionsApi,
  type Requisition,
  type RequisitionListItem,
} from '@/lib/api/admin-inventory'

import { Badge, DetailRow, KpiCard, TableState, inputClass, useDebounced } from '../_components/shared'

const STATUS_BADGES: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800',
  submitted: 'bg-blue-100 text-blue-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  fulfilled: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-gray-100 text-gray-500',
}

const PRIORITY_BADGES: Record<string, string> = {
  low: 'bg-green-100 text-green-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
}

const PAGE_SIZE = 10
const CREATE_PATH = '/admin/inventory-management/requisitions/create'

export default function RequisitionsPage() {
  const can = useCan()
  // Every staff member raises and manages their own requisitions; deciding them needs permission.
  const me = useAuthStore((state) => state.user)
  const mine = (req: any) => !!me && req?.requested_by === me.id
  const canEdit = (req: any) => mine(req) || can('assets.change_requisition')
  const router = useRouter()
  const queryClient = useQueryClient()
  const { addToast } = useToast()

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [priority, setPriority] = useState('all')
  const [department, setDepartment] = useState('all')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebounced(search)

  const [viewingId, setViewingId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<RequisitionListItem | null>(null)

  useEffect(() => setPage(1), [debouncedSearch, status, priority, department])

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-requisitions', page, debouncedSearch, status, priority, department],
    queryFn: () =>
      requisitionsApi.list({ page, size: PAGE_SIZE, search: debouncedSearch, status, priority, department }),
  })
  const { data: summary } = useQuery({
    queryKey: ['admin-requisitions-summary'],
    queryFn: requisitionsApi.summary,
  })
  const { data: options } = useQuery({
    queryKey: ['admin-requisitions-options'],
    queryFn: requisitionsApi.options,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-requisitions'] })
    queryClient.invalidateQueries({ queryKey: ['admin-requisitions-summary'] })
    queryClient.invalidateQueries({ queryKey: ['admin-requisition'] })
    queryClient.invalidateQueries({ queryKey: ['admin-requisitions-options'] })
    // Fulfilment moves consumable stock.
    queryClient.invalidateQueries({ queryKey: ['admin-consumables'] })
    queryClient.invalidateQueries({ queryKey: ['admin-consumables-summary'] })
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => requisitionsApi.remove(id),
    onSuccess: () => {
      refresh()
      addToast({ type: 'success', title: 'Requisition deleted' })
      setDeleting(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Delete failed', message: errorMessage(err) })
      setDeleting(null)
    },
  })

  const requisitions = data?.results ?? []
  const totalCount = data?.paginator?.count ?? data?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const filtered = Boolean(debouncedSearch) || [status, priority, department].some((f) => f !== 'all')

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Item Requisitions</h1>
            <p className="text-gray-600">Staff requests for assets and consumables, with approval and stock issue</p>
          </div>
          {(
            <Button className="bg-red-600 hover:bg-red-700" onClick={() => router.push(CREATE_PATH)}>
              <Plus className="h-4 w-4 mr-2" />
              New Requisition
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <KpiCard
            label="Total Requests"
            value={summary?.total_requisitions}
            icon={ClipboardPenLine}
            tone="text-blue-600"
            sub={summary ? `${summary.draft} draft` : undefined}
          />
          <KpiCard
            label="Pending Approval"
            value={summary?.pending}
            icon={Clock}
            tone="text-yellow-600"
            sub={summary ? `${formatCurrency(Number(summary.pending_value))} requested` : undefined}
          />
          <KpiCard
            label="Approved"
            value={summary?.approved}
            icon={CheckCircle}
            tone="text-green-600"
            sub={summary ? `${summary.fulfilled} fulfilled, ${summary.rejected} rejected` : undefined}
          />
          <KpiCard
            label="Critical (open)"
            value={summary?.critical_open}
            icon={AlertTriangle}
            tone="text-red-600"
          />
          <KpiCard
            label="Total Value"
            value={summary?.total_value}
            format="currency"
            icon={Package}
            tone="text-purple-600"
            sub="Excludes rejected and cancelled"
          />
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search number, title, requester, item..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </div>
              <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">All statuses</option>
                {options?.statuses.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <select className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="all">All priorities</option>
                {options?.priorities.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
              <select className={inputClass} value={department} onChange={(e) => setDepartment(e.target.value)}>
                <option value="all">All departments</option>
                {options?.departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            <TableState
              isLoading={isLoading}
              error={error}
              empty={requisitions.length === 0}
              loadingText="Loading requisitions..."
              emptyIcon={ClipboardPenLine}
              emptyTitle="No requisitions found"
              emptyText={filtered ? 'Try adjusting your search or filters.' : 'Raise the first requisition.'}
              action={
                !filtered && (
                  <Button onClick={() => router.push(CREATE_PATH)}>
                    <Plus className="h-4 w-4 mr-2" />
                    New Requisition
                  </Button>
                )
              }
            />
            {!isLoading && !error && requisitions.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px]">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Requisition</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Requested By</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Items</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Value</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Priority</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {requisitions.map((req) => (
                      <tr key={req.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <button onClick={() => setViewingId(req.id)} className="text-left">
                            <p className="font-medium text-gray-900 hover:text-red-600">{req.requisition_number}</p>
                            <p className="text-sm text-gray-700">{req.title}</p>
                            <p className="text-xs text-gray-500">{formatDate(req.request_date)}</p>
                          </button>
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <p className="flex items-center text-gray-900">
                            <User className="h-3.5 w-3.5 mr-1 text-gray-400" />
                            {req.employee_name || req.requested_by_name}
                          </p>
                          {req.department_name && (
                            <p className="flex items-center text-gray-500">
                              <Building className="h-3.5 w-3.5 mr-1 text-gray-400" />
                              {req.department_name}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <p className="text-gray-900">
                            {req.item_count} item{req.item_count === 1 ? '' : 's'}
                          </p>
                          <p className="text-xs text-gray-500">
                            {req.item_names.slice(0, 2).join(', ')}
                            {req.item_names.length > 2 && ` +${req.item_names.length - 2} more`}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <p className="text-sm font-medium text-gray-900">
                            {formatCurrency(Number(req.total_estimated_cost))}
                          </p>
                          {req.date_needed && (
                            <p className="text-xs text-gray-500">Needed {formatDate(req.date_needed)}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge className={PRIORITY_BADGES[req.priority] || 'bg-gray-100 text-gray-800'}>
                            {req.priority_display}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge className={STATUS_BADGES[req.status] || 'bg-gray-100 text-gray-800'}>
                            {req.status_display}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => setViewingId(req.id)}
                              className="p-2 text-gray-500 hover:text-blue-600 hover:bg-gray-100 rounded"
                              title="View and act"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {req.status === 'draft' && canEdit(req) && (
                              <button
                                onClick={() => router.push(`${CREATE_PATH}?id=${req.id}`)}
                                className="p-2 text-gray-500 hover:text-green-600 hover:bg-gray-100 rounded"
                                title="Edit draft"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                            )}
                            {(req.status === 'draft' || req.status === 'cancelled') && (mine(req) || can('assets.delete_requisition')) && (
                              <button
                                onClick={() => setDeleting(req)}
                                className="p-2 text-gray-500 hover:text-red-600 hover:bg-gray-100 rounded"
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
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
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </div>

      {viewingId !== null && (
        <RequisitionDialog
          id={viewingId}
          onClose={() => setViewingId(null)}
          onChanged={refresh}
          onEdit={(id) => router.push(`${CREATE_PATH}?id=${id}`)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete requisition"
        message={`Delete ${deleting?.requisition_number} (${deleting?.title})?`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        onClose={() => setDeleting(null)}
      />
    </AppLayout>
  )
}

type WorkflowAction = 'submit' | 'approve' | 'reject' | 'cancel' | 'fulfil'

const ACTION_DONE: Record<WorkflowAction, string> = {
  submit: 'Submitted for approval',
  approve: 'Requisition approved',
  reject: 'Requisition rejected',
  cancel: 'Requisition cancelled',
  fulfil: 'Requisition fulfilled',
}

function RequisitionDialog({
  id,
  onClose,
  onChanged,
  onEdit,
}: {
  id: number
  onClose: () => void
  onChanged: () => void
  onEdit: (id: number) => void
}) {
  const can = useCan()
  // Every staff member raises and manages their own requisitions; deciding them needs permission.
  const me = useAuthStore((state) => state.user)
  const mine = (req: any) => !!me && req?.requested_by === me.id
  const canEdit = (req: any) => mine(req) || can('assets.change_requisition')
  const { addToast } = useToast()
  const [notes, setNotes] = useState('')
  const [confirmFulfil, setConfirmFulfil] = useState(false)

  const { data: req, isLoading, error } = useQuery({
    queryKey: ['admin-requisition', id],
    queryFn: () => requisitionsApi.get(id),
  })

  const mutation = useMutation({
    mutationFn: ({ action }: { action: WorkflowAction }): Promise<Requisition> => {
      switch (action) {
        case 'submit':
          return requisitionsApi.submit(id)
        case 'approve':
          return requisitionsApi.approve(id, notes)
        case 'reject':
          return requisitionsApi.reject(id, notes)
        case 'cancel':
          return requisitionsApi.cancel(id)
        case 'fulfil':
          return requisitionsApi.fulfil(id)
      }
    },
    onSuccess: (updated, { action }) => {
      addToast({ type: 'success', title: ACTION_DONE[action], message: updated.requisition_number })
      setNotes('')
      setConfirmFulfil(false)
      onChanged()
    },
    onError: (err) => {
      setConfirmFulfil(false)
      addToast({ type: 'error', title: 'Action failed', message: errorMessage(err) })
    },
  })

  const run = (action: WorkflowAction) => {
    if (action === 'reject' && !notes.trim()) {
      addToast({ type: 'warning', title: 'Reason required', message: 'Enter a reason before rejecting.' })
      return
    }
    mutation.mutate({ action })
  }
  const busy = mutation.isPending
  const stockLines = req?.items.filter((item) => item.consumable) ?? []

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {req ? `${req.requisition_number}: ${req.title}` : 'Requisition'}
          </DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6 space-y-5">
          {isLoading ? (
            <div className="flex items-center justify-center py-10 text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading...
            </div>
          ) : error || !req ? (
            <p className="py-10 text-center text-red-600">{errorMessage(error, 'Failed to load requisition')}</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <Badge className={STATUS_BADGES[req.status]}>{req.status_display}</Badge>
                <Badge className={PRIORITY_BADGES[req.priority]}>{req.priority_display} priority</Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                <div>
                  <DetailRow label="Requested by">{req.requested_by_name}</DetailRow>
                  <DetailRow label="For employee">{req.employee_name || '—'}</DetailRow>
                  <DetailRow label="Department">{req.department_name || '—'}</DetailRow>
                  <DetailRow label="Purpose">{req.purpose}</DetailRow>
                </div>
                <div>
                  <DetailRow label="Request date">{formatDate(req.request_date)}</DetailRow>
                  <DetailRow label="Needed by">{req.date_needed ? formatDate(req.date_needed) : '—'}</DetailRow>
                  <DetailRow label="Submitted">{req.submitted_at ? formatDateTime(req.submitted_at) : '—'}</DetailRow>
                  <DetailRow label="Estimated total">
                    <strong>{formatCurrency(Number(req.total_estimated_cost))}</strong>
                  </DetailRow>
                </div>
              </div>
              {req.justification && (
                <p className="text-sm text-gray-700 whitespace-pre-line bg-gray-50 rounded-md p-3">{req.justification}</p>
              )}

              <div className="overflow-x-auto border rounded-md">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Item</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Qty</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Unit Cost</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Total</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">In Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {req.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2">
                          <p className="text-gray-900">{item.item_name}</p>
                          <p className="text-xs text-gray-500">
                            {item.item_type_display}
                            {item.category && ` · ${item.category}`}
                            {item.justification && ` · ${item.justification}`}
                          </p>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="px-3 py-2 text-right">{formatCurrency(Number(item.estimated_unit_cost))}</td>
                        <td className="px-3 py-2 text-right">{formatCurrency(Number(item.estimated_total))}</td>
                        <td className="px-3 py-2 text-right">
                          {item.consumable ? (
                            <span
                              className={
                                (item.quantity_on_hand ?? 0) < item.quantity && req.status !== 'fulfilled'
                                  ? 'text-red-600 font-medium'
                                  : 'text-gray-700'
                              }
                            >
                              {item.quantity_on_hand}
                            </span>
                          ) : (
                            <span className="text-gray-400">n/a</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(req.approver_name || req.approval_notes) && (
                <div className="text-sm bg-gray-50 rounded-md p-3">
                  <p className="text-gray-700">
                    {req.status === 'rejected' ? 'Rejected' : 'Approved'} by {req.approver_name}
                    {req.decided_at && ` on ${formatDateTime(req.decided_at)}`}
                  </p>
                  {req.approval_notes && <p className="text-gray-600 mt-1">{req.approval_notes}</p>}
                </div>
              )}
              {req.status === 'fulfilled' && (
                <p className="text-sm text-emerald-700">
                  Fulfilled by {req.fulfilled_by_name}
                  {req.fulfilled_at && ` on ${formatDateTime(req.fulfilled_at)}`}.
                </p>
              )}

              {req.status === 'submitted' && (
                <label className="block">
                  <span className="block text-sm font-medium text-gray-700 mb-1">
                    Approval notes / rejection reason
                  </span>
                  <textarea className={inputClass} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </label>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                {req.status === 'draft' && canEdit(req) && (
                  <>
                    <Button variant="outline" onClick={() => onEdit(req.id)} disabled={busy}>
                      <Edit className="h-4 w-4 mr-2" /> Edit
                    </Button>
                    <Button variant="outline" onClick={() => run('cancel')} disabled={busy}>
                      Cancel request
                    </Button>
                    <Button className="bg-red-600 hover:bg-red-700" onClick={() => run('submit')} loading={busy}>
                      Submit for approval
                    </Button>
                  </>
                )}
                {req.status === 'submitted' && canEdit(req) && (
                  <Button variant="outline" onClick={() => run('cancel')} disabled={busy}>
                    Cancel request
                  </Button>
                )}
                {/* Someone other than the requester decides it. */}
                {req.status === 'submitted' && can('assets.approve_requisition') && !mine(req) && (
                  <>
                    <Button variant="destructive" onClick={() => run('reject')} disabled={busy}>
                      Reject
                    </Button>
                    <Button className="bg-green-600 hover:bg-green-700" onClick={() => run('approve')} loading={busy}>
                      Approve
                    </Button>
                  </>
                )}
                {req.status === 'approved' && can('assets.fulfil_requisition') && (
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => setConfirmFulfil(true)}
                    loading={busy}
                  >
                    Fulfil and issue stock
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
      <ConfirmDialog
        open={confirmFulfil}
        title="Fulfil requisition"
        message={
          stockLines.length
            ? `This issues ${stockLines.length} consumable line${stockLines.length === 1 ? '' : 's'} from stock and marks every line fulfilled. If any item is short, nothing is issued.`
            : 'No line is linked to stock, so nothing is issued; every line is marked fulfilled.'
        }
        confirmText="Fulfil"
        variant="info"
        isLoading={busy}
        onConfirm={() => run('fulfil')}
        onClose={() => setConfirmFulfil(false)}
      />
    </Dialog>
  )
}
