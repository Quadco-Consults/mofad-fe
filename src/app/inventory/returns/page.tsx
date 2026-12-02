'use client'

import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Package,
  RotateCcw,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  User,
  Calendar,
  FileText,
  Plus,
  MapPin,
  DollarSign,
  Search,
  Loader2,
  Trash2,
  Wallet,
  Archive,
  X,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import {
  returnsApi,
  RETURN_REASONS,
  REFUND_METHODS,
  type CustomerReturn,
  type CustomerReturnSummary,
  type EligiblePrf,
  type RefundMethod,
  type ReturnCondition,
  type ReturnStatus,
} from '@/lib/api/returns'

const STATUS_STYLES: Record<ReturnStatus, { badge: string; icon: React.ComponentType<{ className?: string }> }> = {
  requested: { badge: 'bg-yellow-100 text-yellow-700', icon: Clock },
  approved: { badge: 'bg-blue-100 text-blue-700', icon: CheckCircle },
  rejected: { badge: 'bg-red-100 text-red-700', icon: XCircle },
  received: { badge: 'bg-indigo-100 text-indigo-700', icon: Package },
  refunded: { badge: 'bg-green-100 text-green-700', icon: Wallet },
  closed: { badge: 'bg-gray-100 text-gray-700', icon: Archive },
}

const STATUS_OPTIONS: { value: ReturnStatus; label: string }[] = [
  { value: 'requested', label: 'Requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'received', label: 'Received' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'closed', label: 'Closed' },
  { value: 'rejected', label: 'Rejected' },
]

const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500'

function StatusBadge({ status, label }: { status: ReturnStatus; label: string }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.requested
  const Icon = style.icon
  return (
    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${style.badge}`}>
      <Icon className="w-3 h-3 mr-1" />
      {label}
    </span>
  )
}

function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  wide?: boolean
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className={`bg-white rounded-lg w-full ${wide ? 'max-w-3xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 rounded" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

const errorMessage = (err: any, fallback: string) => err?.message || fallback

// ---------------------------------------------------------------- create modal

interface LineInput {
  quantity: string
  condition: ReturnCondition
}

function CreateReturnModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { addToast } = useToast()
  const [prfSearch, setPrfSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedPrf, setSelectedPrf] = useState<EligiblePrf | null>(null)
  const [lines, setLines] = useState<Record<number, LineInput>>({})
  const [reason, setReason] = useState('')
  const [reasonDetails, setReasonDetails] = useState('')
  const [warehouse, setWarehouse] = useState<string>('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(prfSearch.trim()), 300)
    return () => clearTimeout(t)
  }, [prfSearch])

  const prfsQuery = useQuery({
    queryKey: ['customer-returns', 'eligible-prfs', debouncedSearch],
    queryFn: () => returnsApi.eligiblePrfs(debouncedSearch || undefined),
    enabled: !selectedPrf,
  })

  const linesQuery = useQuery({
    queryKey: ['customer-returns', 'prf-lines', selectedPrf?.id],
    queryFn: () => returnsApi.prfLines(selectedPrf!.id),
    enabled: !!selectedPrf,
  })

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiClient.getWarehouses({ is_active: true }),
  })
  const warehouses: any[] = (Array.isArray(warehousesQuery.data) ? warehousesQuery.data : (warehousesQuery.data as any)?.results) || []

  useEffect(() => {
    if (linesQuery.data) {
      setWarehouse(linesQuery.data.delivery_location ? String(linesQuery.data.delivery_location) : '')
    }
  }, [linesQuery.data])

  const chosenItems = useMemo(
    () =>
      (linesQuery.data?.lines || [])
        .map((line) => ({ line, input: lines[line.product] }))
        .filter(({ input }) => input && Number(input.quantity) > 0),
    [linesQuery.data, lines],
  )
  const totalValue = chosenItems.reduce((sum, { line, input }) => sum + Number(input.quantity) * line.unit_price, 0)
  const overLimit = chosenItems.some(({ line, input }) => Number(input.quantity) > line.quantity_returnable)

  const createMutation = useMutation({
    mutationFn: () =>
      returnsApi.create({
        source_prf: selectedPrf!.id,
        reason,
        reason_details: reasonDetails,
        notes,
        warehouse: warehouse ? Number(warehouse) : null,
        items: chosenItems.map(({ line, input }) => ({
          product: line.product,
          quantity: Number(input.quantity),
          condition: input.condition,
        })),
      }),
    onSuccess: (created) => {
      addToast({ type: 'success', title: 'Return requested', message: `${created.return_number} is awaiting approval.` })
      onCreated()
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not create return', message: errorMessage(err, 'Please try again.') }),
  })

  const setLine = (product: number, patch: Partial<LineInput>) =>
    setLines((prev) => ({
      ...prev,
      [product]: { ...(prev[product] ?? { quantity: '', condition: 'resellable' }), ...patch },
    }))

  const canSubmit = !!selectedPrf && !!reason && chosenItems.length > 0 && !overLimit && !createMutation.isPending

  return (
    <Modal title="New Customer Return" onClose={onClose} wide>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (canSubmit) createMutation.mutate()
        }}
      >
        {/* Source PRF */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Original PRF (goods issued)</label>
          {selectedPrf ? (
            <div className="flex items-start justify-between gap-3 p-3 border border-orange-200 bg-orange-50 rounded-lg">
              <div className="text-sm">
                <p className="font-medium text-gray-900">
                  {selectedPrf.prf_number} {selectedPrf.invoice_number ? `· ${selectedPrf.invoice_number}` : ''}
                </p>
                <p className="text-gray-600">{selectedPrf.customer_name || 'Unknown customer'}</p>
                {selectedPrf.is_reversed && (
                  <p className="text-xs text-orange-700 mt-1">
                    This PRF was reversed: the customer was already credited, so the return can be received but not refunded.
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedPrf(null)
                  setLines({})
                }}
              >
                Change
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  value={prfSearch}
                  onChange={(e) => setPrfSearch(e.target.value)}
                  placeholder="Search PRF number, title or invoice..."
                  className={`${inputClass} pl-10`}
                />
              </div>
              <div className="border border-gray-200 rounded-lg max-h-56 overflow-y-auto divide-y">
                {prfsQuery.isLoading ? (
                  <div className="p-4 text-sm text-gray-500 flex items-center">
                    <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading PRFs...
                  </div>
                ) : prfsQuery.error ? (
                  <div className="p-4 text-sm text-red-600">{errorMessage(prfsQuery.error, 'Failed to load PRFs')}</div>
                ) : (prfsQuery.data || []).length === 0 ? (
                  <div className="p-4 text-sm text-gray-500">No PRFs with issued goods match.</div>
                ) : (
                  (prfsQuery.data || []).map((prf) => (
                    <button
                      type="button"
                      key={prf.id}
                      onClick={() => setSelectedPrf(prf)}
                      className="w-full text-left px-3 py-2 hover:bg-orange-50 text-sm"
                    >
                      <span className="font-medium text-gray-900">{prf.prf_number}</span>
                      <span className="text-gray-500"> · {prf.customer_name || 'Unknown customer'}</span>
                      <span className="block text-xs text-gray-400">
                        {prf.title || 'Untitled'} · {formatCurrency(prf.estimated_total)}
                        {prf.is_reversed ? ' · reversed' : ''}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Lines */}
        {selectedPrf && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Items being returned</label>
            {linesQuery.isLoading ? (
              <div className="text-sm text-gray-500 flex items-center">
                <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading items...
              </div>
            ) : linesQuery.error ? (
              <div className="text-sm text-red-600">{errorMessage(linesQuery.error, 'Failed to load PRF items')}</div>
            ) : (
              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium text-gray-600">Product</th>
                      <th className="px-3 py-2 text-right font-medium text-gray-600">Issued</th>
                      <th className="px-3 py-2 text-right font-medium text-gray-600">Returnable</th>
                      <th className="px-3 py-2 text-right font-medium text-gray-600">Return qty</th>
                      <th className="px-3 py-2 text-left font-medium text-gray-600">Condition</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(linesQuery.data?.lines || []).map((line) => {
                      const input = lines[line.product]
                      const tooMany = input && Number(input.quantity) > line.quantity_returnable
                      return (
                        <tr key={line.prf_item}>
                          <td className="px-3 py-2">
                            <p className="text-gray-900">{line.product_name}</p>
                            <p className="text-xs text-gray-500">{formatCurrency(line.unit_price)}/unit</p>
                          </td>
                          <td className="px-3 py-2 text-right">{line.quantity_issued}</td>
                          <td className="px-3 py-2 text-right">{line.quantity_returnable}</td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              max={line.quantity_returnable}
                              disabled={line.quantity_returnable <= 0}
                              value={input?.quantity ?? ''}
                              onChange={(e) => setLine(line.product, { quantity: e.target.value })}
                              className={`w-24 px-2 py-1 border rounded text-right ${tooMany ? 'border-red-500' : 'border-gray-300'}`}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={input?.condition ?? 'resellable'}
                              onChange={(e) => setLine(line.product, { condition: e.target.value as ReturnCondition })}
                              className="px-2 py-1 border border-gray-300 rounded"
                            >
                              <option value="resellable">Resellable</option>
                              <option value="damaged">Damaged</option>
                            </select>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {overLimit && <p className="text-xs text-red-600 mt-1">A quantity exceeds what is still returnable on this PRF.</p>}
            <p className="text-sm text-gray-600 mt-2">
              Return value: <span className="font-medium text-gray-900">{formatCurrency(totalValue)}</span>
              <span className="text-xs text-gray-500"> · resellable items go back into stock when received</span>
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Return reason</label>
            <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} required>
              <option value="">Select reason</option>
              {RETURN_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Receiving warehouse</label>
            <select value={warehouse} onChange={(e) => setWarehouse(e.target.value)} className={inputClass}>
              <option value="">Decide when receiving</option>
              {warehouses.map((w: any) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Reason details</label>
          <textarea value={reasonDetails} onChange={(e) => setReasonDetails(e.target.value)} rows={2} className={inputClass} placeholder="What happened?" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputClass} />
        </div>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!canSubmit} loading={createMutation.isPending}>
            Create Return Request
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------- page

type ActionKind = 'approve' | 'reject' | 'receive' | 'refund' | 'close' | 'delete' | 'view'

export default function ReturnsPage() {
  const queryClient = useQueryClient()
  const can = useCan()
  const { addToast } = useToast()

  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  const [showCreate, setShowCreate] = useState(false)
  const [active, setActive] = useState<{ kind: ActionKind; item: CustomerReturn } | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [receiveWarehouse, setReceiveWarehouse] = useState('')
  const [actionNotes, setActionNotes] = useState('')
  const [refundMethod, setRefundMethod] = useState<RefundMethod>('account_credit')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReference, setRefundReference] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim())
      setCurrentPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchTerm])

  const listQuery = useQuery({
    queryKey: ['customer-returns', 'list', currentPage, debouncedSearch, statusFilter],
    queryFn: () =>
      returnsApi.list({
        page: currentPage,
        size: pageSize,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      }),
  })

  const summaryQuery = useQuery<CustomerReturnSummary>({
    queryKey: ['customer-returns', 'summary'],
    queryFn: () => returnsApi.summary(),
  })

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiClient.getWarehouses({ is_active: true }),
    enabled: active?.kind === 'receive',
  })
  const warehouses: any[] = (Array.isArray(warehousesQuery.data) ? warehousesQuery.data : (warehousesQuery.data as any)?.results) || []

  const returns = listQuery.data?.results ?? []
  const totalCount = listQuery.data?.paginator?.count ?? 0
  const totalPages = listQuery.data?.paginator?.total_pages ?? 1
  const summary = summaryQuery.data

  const openAction = (kind: ActionKind, item: CustomerReturn) => {
    setActive({ kind, item })
    setRejectReason('')
    setActionNotes('')
    setReceiveWarehouse(item.warehouse ? String(item.warehouse) : '')
    setRefundMethod('account_credit')
    setRefundAmount(String(Number(item.total_value)))
    setRefundReference('')
  }
  const closeAction = () => setActive(null)

  const actionMutation = useMutation({
    mutationFn: async ({ kind, item }: { kind: ActionKind; item: CustomerReturn }) => {
      switch (kind) {
        case 'approve':
          return returnsApi.approve(item.id, actionNotes)
        case 'reject':
          return returnsApi.reject(item.id, rejectReason)
        case 'receive':
          return returnsApi.receive(item.id, { warehouse: receiveWarehouse ? Number(receiveWarehouse) : null, notes: actionNotes })
        case 'refund':
          return returnsApi.refund(item.id, {
            refund_method: refundMethod,
            refund_amount: refundAmount ? Number(refundAmount) : null,
            refund_reference: refundReference,
            notes: actionNotes,
          })
        case 'close':
          return returnsApi.close(item.id, actionNotes)
        case 'delete':
          return returnsApi.remove(item.id)
        default:
          return null
      }
    },
    onSuccess: (_data, { kind, item }) => {
      const verbs: Record<string, string> = {
        approve: 'approved',
        reject: 'rejected',
        receive: 'received into stock',
        refund: 'refunded',
        close: 'closed',
        delete: 'deleted',
      }
      addToast({ type: 'success', title: 'Done', message: `${item.return_number} ${verbs[kind] || 'updated'}.` })
      queryClient.invalidateQueries({ queryKey: ['customer-returns'] })
      closeAction()
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Action failed', message: errorMessage(err, 'Please try again.') }),
  })

  const run = () => active && actionMutation.mutate(active)

  const cards = [
    {
      label: 'Awaiting Approval',
      value: summary?.by_status.requested.count ?? 0,
      icon: Clock,
      color: 'text-yellow-600',
    },
    {
      label: 'Awaiting Receipt / Refund',
      value: (summary?.by_status.approved.count ?? 0) + (summary?.by_status.received.count ?? 0),
      icon: Package,
      color: 'text-blue-600',
    },
    {
      label: 'Completed Returns',
      value: (summary?.by_status.refunded.count ?? 0) + (summary?.by_status.closed.count ?? 0),
      icon: CheckCircle,
      color: 'text-green-600',
    },
    {
      label: 'Total Refunded',
      value: summary?.total_refunded ?? 0,
      money: true,
      icon: DollarSign,
      color: 'text-orange-600',
    },
  ]

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Customer Returns</h1>
            <p className="text-gray-600">Returns against issued PRFs: approve, receive back into stock and refund</p>
          </div>
          {can('returns.add_customerreturn') && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="w-4 h-4 mr-2" />
            New Return
          </Button>
          )}
        </div>

        {/* Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((card) => {
            const Icon = card.icon
            return (
              <Card key={card.label}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-sm text-gray-600 flex items-center gap-1">
                      {card.label}
                      <StatHint />
                    </p>
                    <p className={`text-2xl font-bold ${card.color}`}>
                      {summaryQuery.isLoading ? '...' : <StatValue value={card.value} />}
                    </p>
                  </div>
                  <Icon className={`w-8 h-8 flex-shrink-0 ${card.color}`} />
                </CardContent>
              </Card>
            )
          })}
        </div>
        {summaryQuery.error && (
          <p className="text-sm text-red-600">{errorMessage(summaryQuery.error, 'Failed to load return totals')}</p>
        )}

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search return, PRF, invoice, customer or product..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={`${inputClass} pl-10`}
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="all">All statuses</option>
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {listQuery.isLoading ? (
              <div className="flex items-center justify-center py-16 text-gray-500">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />
                Loading returns...
              </div>
            ) : listQuery.error ? (
              <div className="py-16 text-center text-red-600">{errorMessage(listQuery.error, 'Failed to load returns')}</div>
            ) : returns.length === 0 ? (
              <div className="py-16 text-center">
                <RotateCcw className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">No customer returns</p>
                <p className="text-sm text-gray-500">
                  {debouncedSearch || statusFilter !== 'all' ? 'Try adjusting your filters.' : 'Returns raised against issued PRFs appear here.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gradient-to-r from-orange-500 to-amber-500">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-white">Return Details</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-white">Products & Customer</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-white">Reason</th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-white">Quantity & Value</th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-white">Status</th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-white">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {returns.map((item, index) => (
                      <tr key={item.id} className={index % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                        <td className="px-4 py-3 align-top">
                          <div className="font-medium text-gray-900">{item.return_number}</div>
                          <div className="text-sm text-gray-500">
                            <FileText className="w-3 h-3 inline mr-1" />
                            {item.prf_number}
                            {item.invoice_number ? ` · ${item.invoice_number}` : ''}
                          </div>
                          <div className="text-xs text-gray-400 mt-1">
                            <Calendar className="w-3 h-3 inline mr-1" />
                            Requested: {formatDate(item.created_at)}
                          </div>
                          {item.received_at && (
                            <div className="text-xs text-gray-400">
                              <RotateCcw className="w-3 h-3 inline mr-1" />
                              Received: {formatDate(item.received_at)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="font-medium text-gray-900">
                            {item.items.map((i) => i.product_name).join(', ')}
                          </div>
                          <div className="text-sm text-gray-500">
                            <User className="w-3 h-3 inline mr-1" />
                            {item.customer_name}
                          </div>
                          {item.warehouse_name && (
                            <div className="text-xs text-gray-400">
                              <MapPin className="w-3 h-3 inline mr-1" />
                              To: {item.warehouse_name}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="text-sm text-gray-900">{item.reason_display}</div>
                          <span
                            className={`inline-block mt-1 text-xs px-2 py-0.5 rounded ${
                              item.has_damaged_items ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                            }`}
                          >
                            {item.has_damaged_items ? 'Includes damaged items' : 'Restockable'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <div className="font-medium text-gray-900">{Number(item.total_quantity)} units</div>
                          <div className="text-sm font-medium text-orange-600">{formatCurrency(Number(item.total_value))}</div>
                          {item.refund_amount && (
                            <div className="text-xs text-green-600">Refund: {formatCurrency(Number(item.refund_amount))}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center align-top">
                          <StatusBadge status={item.status} label={item.status_display} />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex justify-center gap-2">
                            <button onClick={() => openAction('view', item)} className="text-blue-600 hover:text-blue-800" title="View details">
                              <Eye className="w-4 h-4" />
                            </button>
                            {item.status === 'requested' && can('returns.change_customerreturn') && (
                              <>
                                <button onClick={() => openAction('approve', item)} className="text-green-600 hover:text-green-800" title="Approve return">
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                                <button onClick={() => openAction('reject', item)} className="text-red-600 hover:text-red-800" title="Reject return">
                                  <XCircle className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            {item.status === 'approved' && can('returns.change_customerreturn') && (
                              <button onClick={() => openAction('receive', item)} className="text-orange-600 hover:text-orange-800" title="Receive goods">
                                <Package className="w-4 h-4" />
                              </button>
                            )}
                            {item.status === 'received' && can('returns.change_customerreturn') && (
                              <button onClick={() => openAction('refund', item)} className="text-green-600 hover:text-green-800" title="Refund customer">
                                <Wallet className="w-4 h-4" />
                              </button>
                            )}
                            {(item.status === 'received' || item.status === 'refunded') && can('returns.change_customerreturn') && (
                              <button onClick={() => openAction('close', item)} className="text-gray-600 hover:text-gray-800" title="Close return">
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                            {(item.status === 'requested' || item.status === 'rejected') && can('returns.delete_customerreturn') && (
                              <button onClick={() => openAction('delete', item)} className="text-gray-500 hover:text-red-600" title="Delete return">
                                <Trash2 className="w-4 h-4" />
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
            currentPage={currentPage}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />
        )}
      </div>

      {showCreate && (
        <CreateReturnModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false)
            queryClient.invalidateQueries({ queryKey: ['customer-returns'] })
          }}
        />
      )}

      {/* Approve / close / delete confirmations */}
      <ConfirmDialog
        open={active?.kind === 'approve'}
        title="Approve return request"
        message={`Approve ${active?.item.return_number} (${active?.item.items.map((i) => i.product_name).join(', ')}, ${formatCurrency(Number(active?.item.total_value || 0))})? The customer can then send the goods back.`}
        confirmText="Approve Return"
        variant="info"
        isLoading={actionMutation.isPending}
        onConfirm={run}
        onClose={closeAction}
      />
      <ConfirmDialog
        open={active?.kind === 'close'}
        title="Close return"
        message={
          active?.item.status === 'received'
            ? `Close ${active?.item.return_number} without a refund? Use this when the customer was compensated another way (e.g. replacement goods).`
            : `Close ${active?.item.return_number}?`
        }
        confirmText="Close Return"
        variant="warning"
        isLoading={actionMutation.isPending}
        onConfirm={run}
        onClose={closeAction}
      />
      <ConfirmDialog
        open={active?.kind === 'delete'}
        title="Delete return"
        message={`Delete ${active?.item.return_number}? This cannot be undone.`}
        confirmText="Delete"
        variant="danger"
        isLoading={actionMutation.isPending}
        onConfirm={run}
        onClose={closeAction}
      />

      {active?.kind === 'reject' && (
        <Modal title="Reject Return Request" onClose={closeAction}>
          <p className="text-gray-600 mb-4">
            Reject <strong>{active.item.return_number}</strong> from {active.item.customer_name}? Give the reason.
          </p>
          <textarea
            className={`${inputClass} mb-4`}
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejecting this return..."
          />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={closeAction}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={run} disabled={!rejectReason.trim()} loading={actionMutation.isPending}>
              Reject Return
            </Button>
          </div>
        </Modal>
      )}

      {active?.kind === 'receive' && (
        <Modal title="Receive Returned Goods" onClose={closeAction}>
          <div className="bg-gray-50 p-4 rounded-lg mb-4 text-sm space-y-1">
            {active.item.items.map((i) => (
              <div key={i.id} className="flex justify-between gap-3">
                <span className="text-gray-700">{i.product_name}</span>
                <span className={i.condition === 'resellable' ? 'text-green-700 font-medium' : 'text-gray-500'}>
                  {i.condition === 'resellable' ? `+${Number(i.quantity)} to stock` : `${Number(i.quantity)} damaged - not restocked`}
                </span>
              </div>
            ))}
          </div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Receive into warehouse</label>
          <select value={receiveWarehouse} onChange={(e) => setReceiveWarehouse(e.target.value)} className={`${inputClass} mb-4`}>
            <option value="">Select warehouse</option>
            {warehouses.map((w: any) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
          <textarea className={`${inputClass} mb-4`} rows={2} value={actionNotes} onChange={(e) => setActionNotes(e.target.value)} />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={closeAction}>
              Cancel
            </Button>
            <Button onClick={run} disabled={!receiveWarehouse} loading={actionMutation.isPending}>
              Receive Goods
            </Button>
          </div>
        </Modal>
      )}

      {active?.kind === 'refund' && (
        <Modal title="Refund Customer" onClose={closeAction}>
          <p className="text-sm text-gray-600 mb-4">
            Credits {active.item.customer_name}&apos;s account for the returned goods (value{' '}
            {formatCurrency(Number(active.item.total_value))}).
          </p>
          <label className="block text-sm font-medium text-gray-700 mb-2">Refund method</label>
          <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as RefundMethod)} className={`${inputClass} mb-4`}>
            {REFUND_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <label className="block text-sm font-medium text-gray-700 mb-2">Amount</label>
          <input
            type="number"
            min={0}
            step="0.01"
            max={Number(active.item.total_value)}
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            className={`${inputClass} mb-4`}
          />
          {refundMethod !== 'account_credit' && (
            <>
              <label className="block text-sm font-medium text-gray-700 mb-2">Payment reference</label>
              <input value={refundReference} onChange={(e) => setRefundReference(e.target.value)} className={`${inputClass} mb-4`} />
            </>
          )}
          <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
          <textarea className={`${inputClass} mb-4`} rows={2} value={actionNotes} onChange={(e) => setActionNotes(e.target.value)} />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={closeAction}>
              Cancel
            </Button>
            <Button
              onClick={run}
              disabled={!refundAmount || Number(refundAmount) <= 0 || Number(refundAmount) > Number(active.item.total_value)}
              loading={actionMutation.isPending}
            >
              Record Refund
            </Button>
          </div>
        </Modal>
      )}

      {active?.kind === 'view' && (
        <Modal title={`Return ${active.item.return_number}`} onClose={closeAction} wide>
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={active.item.status} label={active.item.status_display} />
              <span className="text-gray-600">
                PRF {active.item.prf_number}
                {active.item.invoice_number ? ` · ${active.item.invoice_number}` : ''}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-gray-500">Customer</p>
                <p className="font-medium text-gray-900">
                  {active.item.customer_name} {active.item.customer_code ? `(${active.item.customer_code})` : ''}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Reason</p>
                <p className="font-medium text-gray-900">{active.item.reason_display}</p>
                {active.item.reason_details && <p className="text-gray-600">{active.item.reason_details}</p>}
              </div>
              <div>
                <p className="text-gray-500">Requested</p>
                <p className="text-gray-900">
                  {formatDateTime(active.item.created_at)} {active.item.requested_by_name ? `by ${active.item.requested_by_name}` : ''}
                </p>
              </div>
              {active.item.approved_at && (
                <div>
                  <p className="text-gray-500">Approved</p>
                  <p className="text-gray-900">
                    {formatDateTime(active.item.approved_at)} {active.item.approved_by_name ? `by ${active.item.approved_by_name}` : ''}
                  </p>
                </div>
              )}
              {active.item.rejected_at && (
                <div>
                  <p className="text-gray-500">Rejected</p>
                  <p className="text-gray-900">{formatDateTime(active.item.rejected_at)}</p>
                  <p className="text-red-700">{active.item.rejection_reason}</p>
                </div>
              )}
              {active.item.received_at && (
                <div>
                  <p className="text-gray-500">Received</p>
                  <p className="text-gray-900">
                    {formatDateTime(active.item.received_at)} into {active.item.warehouse_name}
                    {active.item.received_by_name ? ` by ${active.item.received_by_name}` : ''}
                  </p>
                </div>
              )}
              {active.item.refunded_at && (
                <div>
                  <p className="text-gray-500">Refunded</p>
                  <p className="text-gray-900">
                    {formatCurrency(Number(active.item.refund_amount))} · {active.item.refund_method_display} ·{' '}
                    {formatDateTime(active.item.refunded_at)}
                  </p>
                  {active.item.refund_reference && <p className="text-gray-600">Ref: {active.item.refund_reference}</p>}
                </div>
              )}
            </div>
            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">Product</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-600">Qty</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-600">Unit price</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-600">Total</th>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">Condition</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {active.item.items.map((i) => (
                    <tr key={i.id}>
                      <td className="px-3 py-2">{i.product_name}</td>
                      <td className="px-3 py-2 text-right">
                        {Number(i.quantity)} <span className="text-xs text-gray-400">of {Number(i.quantity_issued)}</span>
                      </td>
                      <td className="px-3 py-2 text-right">{formatCurrency(Number(i.unit_price))}</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(Number(i.line_total))}</td>
                      <td className="px-3 py-2">
                        {i.condition === 'resellable' ? 'Resellable' : 'Damaged'}
                        {i.restocked && <span className="ml-1 text-xs text-green-600">(restocked)</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {active.item.notes && (
              <div>
                <p className="text-gray-500">Notes</p>
                <p className="text-gray-900 whitespace-pre-wrap">{active.item.notes}</p>
              </div>
            )}
          </div>
        </Modal>
      )}
    </AppLayout>
  )
}
