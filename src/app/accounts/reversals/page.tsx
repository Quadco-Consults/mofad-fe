'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  RotateCcw,
  AlertTriangle,
  FileText,
  DollarSign,
  CheckCircle,
  XCircle,
  Clock,
  TrendingDown,
  TrendingUp,
  Eye,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  X,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { reversalsApi, type PrfReversalRequest, type ReversalSummary } from '@/lib/api/returns'

// PRF statuses a reversal can be requested for (mirrors PRF.can_be_reversed in the backend).
const REVERSIBLE_PRF_STATUSES =
  'approved,payment_pending,payment_confirmed,ready_for_issue,goods_issued,partially_fulfilled,fulfilled'

const inputClass =
  'w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500'

const errorMessage = (err: any, fallback: string) => err?.message || fallback

const StatusBadge = ({ status }: { status: string }) => {
  const statusConfig = {
    pending: { color: 'bg-yellow-100 text-yellow-800', icon: Clock },
    approved: { color: 'bg-green-100 text-green-800', icon: CheckCircle },
    declined: { color: 'bg-red-100 text-red-800', icon: XCircle },
  }
  const config = statusConfig[status as keyof typeof statusConfig]
  const Icon = config?.icon || Clock
  return (
    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${config?.color || 'bg-gray-100 text-gray-800'}`}>
      <Icon className="w-3 h-3 mr-1" />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

const ReversalTypeBadge = ({ type, goodsIssued }: { type: PrfReversalRequest['reversal_type']; goodsIssued: boolean }) => {
  if (type === 'manager_approval' || goodsIssued) {
    return (
      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
        Goods issued
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
      Before issue
    </span>
  )
}

interface MetricCardProps {
  title: string
  value: number
  subtitle?: string
  icon: React.ComponentType<{ className?: string }>
  trend?: number | null
  color?: 'orange' | 'red' | 'yellow' | 'purple'
  loading?: boolean
}

const MetricCard = ({ title, value, subtitle, icon: Icon, trend, color = 'orange', loading }: MetricCardProps) => {
  const colors = {
    orange: 'from-orange-500 to-orange-600',
    red: 'from-red-500 to-red-600',
    yellow: 'from-yellow-500 to-yellow-600',
    purple: 'from-purple-500 to-purple-600',
  }
  // More money reversed than last month is the bad direction.
  const TrendIcon = trend != null && trend > 0 ? TrendingUp : TrendingDown
  return (
    <Card className="group hover:shadow-lg transition-all duration-300">
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2 min-w-0">
            <p className="text-sm font-medium text-gray-600 flex items-center gap-1">
              {title}
              <StatHint />
            </p>
            <p className="text-2xl font-bold text-gray-900">{loading ? '...' : <StatValue value={value} />}</p>
            {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
          </div>
          <div className={`p-3 rounded-xl bg-gradient-to-br ${colors[color]} text-white group-hover:scale-110 transition-transform flex-shrink-0`}>
            <Icon className="h-6 w-6" />
          </div>
        </div>
        {trend != null && (
          <div className="mt-4 flex items-center text-sm">
            <TrendIcon className={`h-4 w-4 mr-1 ${trend > 0 ? 'text-red-600' : 'text-green-600'}`} />
            <span className={trend > 0 ? 'text-red-600' : 'text-green-600'}>{Math.abs(trend)}% vs last month</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto">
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

function NewReversalModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { addToast } = useToast()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [prf, setPrf] = useState<any | null>(null)
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const prfsQuery = useQuery({
    queryKey: ['reversals', 'reversible-prfs', debounced],
    queryFn: () =>
      apiClient.get<any>('/prfs/', {
        status: REVERSIBLE_PRF_STATUSES,
        is_reversed: false,
        size: 20,
        ...(debounced ? { search: debounced } : {}),
      }),
    enabled: !prf,
  })
  const prfs: any[] = prfsQuery.data?.results ?? []

  const createMutation = useMutation({
    mutationFn: () => reversalsApi.create({ prf: prf.id, reason, notes }),
    onSuccess: (created) => {
      addToast({ type: 'success', title: 'Reversal requested', message: `${created.request_number} is awaiting approval.` })
      onCreated()
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not request reversal', message: errorMessage(err, 'Please try again.') }),
  })

  return (
    <Modal title="New Reversal Request" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (prf && reason.trim()) createMutation.mutate()
        }}
      >
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">PRF to reverse</label>
          {prf ? (
            <div className="flex items-start justify-between gap-3 p-3 border border-orange-200 bg-orange-50 rounded-lg text-sm">
              <div>
                <p className="font-medium text-gray-900">{prf.prf_number}</p>
                <p className="text-gray-600">
                  {prf.customer_name || 'No customer'} · {formatCurrency(Number(prf.estimated_total || 0))}
                </p>
                <p className="text-xs text-gray-500">Status: {String(prf.status).replace(/_/g, ' ')}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setPrf(null)}>
                Change
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search PRF number or title..." className={`${inputClass} pl-10`} />
              </div>
              <div className="border border-gray-200 rounded-lg max-h-56 overflow-y-auto divide-y">
                {prfsQuery.isLoading ? (
                  <div className="p-4 text-sm text-gray-500 flex items-center">
                    <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading PRFs...
                  </div>
                ) : prfsQuery.error ? (
                  <div className="p-4 text-sm text-red-600">{errorMessage(prfsQuery.error, 'Failed to load PRFs')}</div>
                ) : prfs.length === 0 ? (
                  <div className="p-4 text-sm text-gray-500">No reversible PRFs match.</div>
                ) : (
                  prfs.map((p) => (
                    <button type="button" key={p.id} onClick={() => setPrf(p)} className="w-full text-left px-3 py-2 hover:bg-orange-50 text-sm">
                      <span className="font-medium text-gray-900">{p.prf_number}</span>
                      <span className="text-gray-500"> · {p.customer_name || 'No customer'}</span>
                      <span className="block text-xs text-gray-400">
                        {p.title || 'Untitled'} · {formatCurrency(Number(p.estimated_total || 0))} · {String(p.status).replace(/_/g, ' ')}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Reason</label>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={inputClass} placeholder="Why should this PRF be reversed?" required />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputClass} />
        </div>
        <p className="text-xs text-gray-500">
          Approval cancels the PRF and credits back anything it charged the customer&apos;s account. Issued goods are booked back in
          through Customer Returns.
        </p>
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!prf || !reason.trim()} loading={createMutation.isPending}>
            Submit Request
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function ReversalsPage() {
  const queryClient = useQueryClient()
  const can = useCan()
  const { addToast } = useToast()

  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  const [showNew, setShowNew] = useState(false)
  const [active, setActive] = useState<{ kind: 'view' | 'approve' | 'decline'; item: PrfReversalRequest } | null>(null)
  const [decisionText, setDecisionText] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim())
      setCurrentPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchTerm])

  const listQuery = useQuery({
    queryKey: ['reversals', 'list', currentPage, debouncedSearch, statusFilter],
    queryFn: () =>
      reversalsApi.list({
        page: currentPage,
        size: pageSize,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      }),
  })

  const summaryQuery = useQuery<ReversalSummary>({
    queryKey: ['reversals', 'summary'],
    queryFn: () => reversalsApi.summary(),
  })
  const summary = summaryQuery.data
  const canDecide = !!summary?.can_decide

  const reversals = listQuery.data?.results ?? []
  const totalCount = listQuery.data?.paginator?.count ?? 0
  const totalPages = listQuery.data?.paginator?.total_pages ?? 1

  const decisionMutation = useMutation({
    mutationFn: ({ kind, item }: { kind: 'approve' | 'decline'; item: PrfReversalRequest }) =>
      kind === 'approve' ? reversalsApi.approve(item.id, decisionText) : reversalsApi.decline(item.id, decisionText),
    onSuccess: (_data, { kind, item }) => {
      addToast({
        type: 'success',
        title: kind === 'approve' ? 'Reversal approved' : 'Request declined',
        message: kind === 'approve' ? `${item.prf_number} has been reversed.` : `${item.request_number} was declined.`,
      })
      queryClient.invalidateQueries({ queryKey: ['reversals'] })
      setActive(null)
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Action failed', message: errorMessage(err, 'Please try again.') }),
  })

  const openDecision = (kind: 'view' | 'approve' | 'decline', item: PrfReversalRequest) => {
    setDecisionText('')
    setActive({ kind, item })
  }

  return (
    <AppLayout>
      <div className="space-y-8 p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">PRF Reversals</h1>
            <p className="text-gray-600">Request, approve and track reversals of approved and issued PRFs</p>
          </div>
          {can('orders.add_prfreversalrequest') && (
          <Button onClick={() => setShowNew(true)}>
            <Plus className="h-4 w-4 mr-2" />
            New Reversal
          </Button>
          )}
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <MetricCard
            title="Total Requests"
            value={summary?.total.count ?? 0}
            subtitle={`${summary?.this_month.requested_count ?? 0} this month`}
            icon={RotateCcw}
            color="orange"
            loading={summaryQuery.isLoading}
          />
          <MetricCard
            title="Amount Reversed"
            value={summary?.this_month.approved_amount ?? 0}
            subtitle="Approved this month"
            icon={DollarSign}
            color="red"
            trend={summary?.approved_amount_trend_pct}
            loading={summaryQuery.isLoading}
          />
          <MetricCard
            title="Pending"
            value={summary?.pending.count ?? 0}
            subtitle="Awaiting approval"
            icon={Clock}
            color="yellow"
            loading={summaryQuery.isLoading}
          />
          <MetricCard
            title="Pending Amount"
            value={summary?.pending.amount ?? 0}
            subtitle="Value awaiting approval"
            icon={AlertTriangle}
            color="purple"
            loading={summaryQuery.isLoading}
          />
        </div>
        {summaryQuery.error && <p className="text-sm text-red-600">{errorMessage(summaryQuery.error, 'Failed to load reversal totals')}</p>}

        {/* Daily Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Approved Today</p>
                  <p className="text-2xl font-bold text-green-600">{summary?.approved_today ?? 0}</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-600" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Declined Today</p>
                  <p className="text-2xl font-bold text-red-600">{summary?.declined_today ?? 0}</p>
                </div>
                <XCircle className="h-8 w-8 text-red-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters and Search */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row md:items-center gap-4">
              <div className="relative flex-1">
                <Search className="h-5 w-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search request, PRF, reason or requester..."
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
                className="px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="declined">Declined</option>
              </select>
              <Button
                variant="outline"
                size="sm"
                onClick={() => queryClient.invalidateQueries({ queryKey: ['reversals'] })}
                title="Refresh"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Reversals Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <FileText className="h-5 w-5 mr-2" />
              Reversal Requests
            </CardTitle>
          </CardHeader>
          <CardContent>
            {listQuery.isLoading ? (
              <div className="flex items-center justify-center py-16 text-gray-500">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />
                Loading reversal requests...
              </div>
            ) : listQuery.error ? (
              <div className="py-16 text-center text-red-600">{errorMessage(listQuery.error, 'Failed to load reversal requests')}</div>
            ) : reversals.length === 0 ? (
              <div className="py-16 text-center">
                <RotateCcw className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">No reversal requests</p>
                <p className="text-sm text-gray-500">
                  {debouncedSearch || statusFilter !== 'all' ? 'Try adjusting your filters.' : 'Requests to reverse PRFs appear here.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 font-medium text-gray-700">Request</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-700">PRF</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-700">Type</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-700">Amount</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-700">Requested By</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-700">Reason</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-700">Status</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-700">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reversals.map((reversal) => (
                      <tr key={reversal.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-4 px-4">
                          <p className="font-medium text-gray-900">{reversal.request_number}</p>
                          <p className="text-sm text-gray-500">{formatDate(reversal.requested_at)}</p>
                        </td>
                        <td className="py-4 px-4">
                          <p className="font-medium text-gray-900">{reversal.prf_number}</p>
                          <p className="text-sm text-gray-500">{reversal.customer_name || reversal.prf_title || '-'}</p>
                        </td>
                        <td className="py-4 px-4">
                          <ReversalTypeBadge type={reversal.reversal_type} goodsIssued={reversal.prf_goods_issued} />
                        </td>
                        <td className="py-4 px-4 text-right">
                          <p className="font-bold text-gray-900">{formatCurrency(Number(reversal.amount))}</p>
                        </td>
                        <td className="py-4 px-4">
                          <p className="text-gray-900">{reversal.requested_by_name || '-'}</p>
                          {reversal.requested_by_department && (
                            <p className="text-sm text-gray-500">{reversal.requested_by_department}</p>
                          )}
                        </td>
                        <td className="py-4 px-4">
                          <p className="text-gray-900 max-w-xs truncate" title={reversal.reason}>
                            {reversal.reason}
                          </p>
                        </td>
                        <td className="py-4 px-4 text-center">
                          <StatusBadge status={reversal.status} />
                        </td>
                        <td className="py-4 px-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openDecision('view', reversal)} title="View details">
                              <Eye className="h-4 w-4" />
                            </Button>
                            {reversal.status === 'pending' && canDecide && can('orders.decide_prfreversalrequest') && (
                              <>
                                <Button variant="ghost" size="sm" onClick={() => openDecision('approve', reversal)} title="Approve and reverse PRF">
                                  <CheckCircle className="h-4 w-4 text-green-600" />
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => openDecision('decline', reversal)} title="Decline">
                                  <XCircle className="h-4 w-4 text-red-600" />
                                </Button>
                              </>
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

      {showNew && (
        <NewReversalModal
          onClose={() => setShowNew(false)}
          onCreated={() => {
            setShowNew(false)
            queryClient.invalidateQueries({ queryKey: ['reversals'] })
          }}
        />
      )}

      {active && (
        <Modal
          title={
            active.kind === 'approve'
              ? 'Approve Reversal'
              : active.kind === 'decline'
                ? 'Decline Reversal Request'
                : `Reversal ${active.item.request_number}`
          }
          onClose={() => setActive(null)}
        >
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-gray-500">PRF</p>
                <p className="font-medium text-gray-900">{active.item.prf_number}</p>
              </div>
              <div>
                <p className="text-gray-500">Amount</p>
                <p className="font-medium text-gray-900">{formatCurrency(Number(active.item.amount))}</p>
              </div>
              <div>
                <p className="text-gray-500">Customer</p>
                <p className="text-gray-900">{active.item.customer_name || '-'}</p>
              </div>
              <div>
                <p className="text-gray-500">Status</p>
                <StatusBadge status={active.item.status} />
              </div>
              <div>
                <p className="text-gray-500">Requested</p>
                <p className="text-gray-900">
                  {formatDateTime(active.item.requested_at)} {active.item.requested_by_name ? `by ${active.item.requested_by_name}` : ''}
                </p>
              </div>
              {active.item.decided_at && (
                <div>
                  <p className="text-gray-500">Decided</p>
                  <p className="text-gray-900">
                    {formatDateTime(active.item.decided_at)} {active.item.decided_by_name ? `by ${active.item.decided_by_name}` : ''}
                  </p>
                </div>
              )}
            </div>
            <div>
              <p className="text-gray-500">Reason</p>
              <p className="text-gray-900 whitespace-pre-wrap">{active.item.reason}</p>
            </div>
            {active.item.notes && (
              <div>
                <p className="text-gray-500">Notes</p>
                <p className="text-gray-900 whitespace-pre-wrap">{active.item.notes}</p>
              </div>
            )}
            {active.item.decision_notes && (
              <div>
                <p className="text-gray-500">Decision notes</p>
                <p className="text-gray-900 whitespace-pre-wrap">{active.item.decision_notes}</p>
              </div>
            )}

            {active.kind !== 'view' && (
              <>
                {active.kind === 'approve' && (
                  <p className="p-3 rounded-lg bg-yellow-50 border border-yellow-200 text-yellow-800">
                    Approving cancels {active.item.prf_number} and credits back what it charged the customer.
                    {active.item.prf_goods_issued && ' Its goods were issued: receive them back through Customer Returns.'}
                  </p>
                )}
                <textarea
                  value={decisionText}
                  onChange={(e) => setDecisionText(e.target.value)}
                  rows={3}
                  className={inputClass}
                  placeholder={active.kind === 'approve' ? 'Approval notes (optional)' : 'Reason for declining'}
                />
                <div className="flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setActive(null)}>
                    Cancel
                  </Button>
                  {active.kind === 'approve' ? (
                    <Button
                      onClick={() => decisionMutation.mutate({ kind: 'approve', item: active.item })}
                      loading={decisionMutation.isPending}
                    >
                      Approve &amp; Reverse PRF
                    </Button>
                  ) : (
                    <Button
                      variant="destructive"
                      onClick={() => decisionMutation.mutate({ kind: 'decline', item: active.item })}
                      disabled={!decisionText.trim()}
                      loading={decisionMutation.isPending}
                    >
                      Decline Request
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </AppLayout>
  )
}
