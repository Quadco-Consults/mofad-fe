'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createPortal } from 'react-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Money, formatMoney } from '@/components/ui/Money'
import { useRouter } from 'next/navigation'
import { BulkActionBar } from '@/components/ui/BulkActionBar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useSelection } from '@/hooks/useSelection'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useToast } from '@/components/ui/Toast'
import { csvDateStamp } from '@/lib/exportCsv'
import { RecordSaleModal, type LubebaySalePayload } from './RecordSaleModal'
import {
  Plus,
  DollarSign,
  Wrench,
  X,
  Loader2,
  Trash2,
  Check,
  Ban,
  CreditCard,
  Banknote,
} from 'lucide-react'
import { useCan } from '@/hooks/usePermissions'

interface LubebayServiceTransaction {
  id: number
  transaction_number: string
  lubebay: number
  lubebay_name?: string
  lubebay_code?: string
  total_amount: number | string
  payment_method: string
  bank_reference?: string
  comment?: string
  approval_status: 'pending' | 'awaiting_confirmation' | 'confirmed' | 'rejected' | 'CONFIRMED' | 'PENDING'
  confirmed_by?: number
  confirmed_by_name?: string
  confirmed_at?: string
  rejection_reason?: string
  created_by?: number
  created_by_name?: string
  created_datetime?: string
  items?: Array<{
    id: number
    service: number
    service_name?: string
    quantity: number
    unit_price: number | string
    total_price: number | string
    notes?: string
  }>
}

interface TransactionDetailModalProps {
  isOpen: boolean
  onClose: () => void
  transaction: LubebayServiceTransaction | null
  onConfirm: (id: number) => void
  onReject: (id: number, reason: string) => void
  isConfirming: boolean
  isRejecting: boolean
}

function TransactionDetailModal({
  isOpen,
  onClose,
  transaction,
  onConfirm,
  onReject,
  isConfirming,
  isRejecting,
}: TransactionDetailModalProps) {
  const [showRejectForm, setShowRejectForm] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const can = useCan()

  if (!isOpen || !transaction) return null

  const getStatusBadge = (status: string) => {
    const normalizedStatus = status.toLowerCase()
    const styles: Record<string, string> = {
      confirmed: 'bg-green-100 text-green-800',
      pending: 'bg-yellow-100 text-yellow-800',
      awaiting_confirmation: 'bg-blue-100 text-blue-800',
      rejected: 'bg-red-100 text-red-800',
    }
    return styles[normalizedStatus] || 'bg-gray-100 text-gray-800'
  }

  const getPaymentMethodIcon = (method: string) => {
    switch (method) {
      case 'cash':
        return <Banknote className="w-5 h-5 text-green-600" />
      case 'bank_transfer':
        return <CreditCard className="w-5 h-5 text-blue-600" />
      case 'pos':
        return <CreditCard className="w-5 h-5 text-purple-600" />
      default:
        return <DollarSign className="w-5 h-5 text-gray-600" />
    }
  }

  const handleReject = () => {
    if (rejectReason.trim()) {
      onReject(transaction.id, rejectReason)
      setShowRejectForm(false)
      setRejectReason('')
    }
  }

  const normalizedStatus = transaction.approval_status.toLowerCase()
  const canConfirmReject = normalizedStatus === 'pending' || normalizedStatus === 'awaiting_confirmation'

  const modalContent = (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b">
          <div className="flex items-center gap-3">
            <Wrench className="w-6 h-6 text-primary" />
            <div>
              <h2 className="text-xl font-semibold">{transaction.transaction_number}</h2>
              <p className="text-sm text-gray-500">Service Transaction</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-6 space-y-6">
          {/* Status and Amount */}
          <div className="flex items-center justify-between">
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusBadge(transaction.approval_status)}`}>
              {normalizedStatus.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
            </span>
            <div className="text-right">
              <p className="text-sm text-gray-500">Total Amount</p>
              <p className="text-2xl font-bold text-primary">
                {formatCurrency(Number(transaction.total_amount))}
              </p>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500">Lubebay</p>
              <p className="font-medium">{transaction.lubebay_name || `Lubebay #${transaction.lubebay}`}</p>
              {transaction.lubebay_code && (
                <p className="text-sm text-gray-500 font-mono">{transaction.lubebay_code}</p>
              )}
            </div>
            <div>
              <p className="text-sm text-gray-500">Payment Method</p>
              <div className="flex items-center gap-2">
                {getPaymentMethodIcon(transaction.payment_method)}
                <span className="font-medium capitalize">{transaction.payment_method.replace('_', ' ')}</span>
              </div>
            </div>
            {transaction.bank_reference && (
              <div>
                <p className="text-sm text-gray-500">Bank Reference</p>
                <p className="font-medium font-mono">{transaction.bank_reference}</p>
              </div>
            )}
            <div>
              <p className="text-sm text-gray-500">Created</p>
              <p className="font-medium">{transaction.created_datetime ? formatDateTime(transaction.created_datetime) : '-'}</p>
            </div>
          </div>

          {/* Items */}
          {transaction.items && transaction.items.length > 0 && (
            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">Service Items</p>
              <div className="border rounded-md overflow-hidden">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left py-2 px-3 text-sm font-medium text-gray-700">Service</th>
                      <th className="text-center py-2 px-3 text-sm font-medium text-gray-700">Qty</th>
                      <th className="text-right py-2 px-3 text-sm font-medium text-gray-700">Unit Price</th>
                      <th className="text-right py-2 px-3 text-sm font-medium text-gray-700">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {transaction.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3">
                          <span className="font-medium">{item.service_name || `Service #${item.service}`}</span>
                          {item.notes && <p className="text-sm text-gray-500">{item.notes}</p>}
                        </td>
                        <td className="py-2 px-3 text-center">{item.quantity}</td>
                        <td className="py-2 px-3 text-right">{formatCurrency(Number(item.unit_price))}</td>
                        <td className="py-2 px-3 text-right font-medium">{formatCurrency(Number(item.total_price))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50">
                    <tr>
                      <td colSpan={3} className="py-2 px-3 text-right font-medium">Total:</td>
                      <td className="py-2 px-3 text-right font-bold text-primary">
                        {formatCurrency(Number(transaction.total_amount))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Comment */}
          {transaction.comment && (
            <div>
              <p className="text-sm text-gray-500 mb-1">Comment</p>
              <p className="p-3 bg-gray-50 rounded-md">{transaction.comment}</p>
            </div>
          )}

          {/* Rejection Reason */}
          {transaction.rejection_reason && (
            <div className="border-l-4 border-red-400 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-800">Rejection Reason</p>
              <p className="text-red-700 mt-1">{transaction.rejection_reason}</p>
            </div>
          )}

          {/* Confirmation Info */}
          {transaction.confirmed_by && (
            <div className="border-t pt-4">
              <p className="text-sm text-gray-500">
                {normalizedStatus === 'rejected' ? 'Rejected' : 'Confirmed'} by{' '}
                <span className="font-medium">{transaction.confirmed_by_name || `User #${transaction.confirmed_by}`}</span>
                {transaction.confirmed_at && ` on ${formatDateTime(transaction.confirmed_at)}`}
              </p>
            </div>
          )}

          {/* Reject Form */}
          {showRejectForm && (
            <div className="border-t pt-4 space-y-3">
              <label className="block text-sm font-medium text-gray-700">Rejection Reason</label>
              <textarea
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Please provide a reason for rejection..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowRejectForm(false)
                    setRejectReason('')
                  }}
                >
                  Cancel
                </Button>
                <Button
                  className="bg-red-600 hover:bg-red-700 text-white"
                  onClick={handleReject}
                  disabled={!rejectReason.trim() || isRejecting}
                >
                  {isRejecting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Ban className="w-4 h-4 mr-2" />}
                  Confirm Rejection
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 p-6 border-t">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {canConfirmReject && !showRejectForm && can('lubebays.approve_lst_l1') && (
            <>
              <Button
                variant="outline"
                className="text-red-600 border-red-300 hover:bg-red-50"
                onClick={() => setShowRejectForm(true)}
              >
                <Ban className="w-4 h-4 mr-2" />
                Reject
              </Button>
              <Button
                className="mofad-btn-primary"
                onClick={() => onConfirm(transaction.id)}
                disabled={isConfirming}
              >
                {isConfirming ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Check className="w-4 h-4 mr-2" />}
                Confirm
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}

export default function LubebayServiceTransactionsPage() {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()

  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [lubebayFilter, setLubebayFilter] = useState<string>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(20)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)
  const [selectedTransaction, setSelectedTransaction] = useState<LubebayServiceTransaction | null>(null)

  // Selection hook for bulk operations
  const selection = useSelection<LubebayServiceTransaction>()

  // Fetch transactions with pagination
  const { data: transactionsData, isLoading, error } = useQuery({
    queryKey: ['lst-transactions', searchTerm, statusFilter, lubebayFilter, currentPage, pageSize],
    queryFn: () => apiClient.getLsts({
      search: searchTerm || undefined,
      approval_status: statusFilter !== 'all' ? statusFilter : undefined,
      lubebay: lubebayFilter !== 'all' ? parseInt(lubebayFilter) : undefined,
      page: currentPage,
      page_size: pageSize,
    }),
  })

  // Fetch lubebays for filter dropdown
  const { data: lubebaysList } = useQuery({
    queryKey: ['lubebays-for-filter'],
    queryFn: () => apiClient.getLubebays(),
  })

  // Fetch stats
  const { data: statsData } = useQuery({
    queryKey: ['lst-stats'],
    queryFn: () => apiClient.getLstStats(),
  })

  // Create transaction mutation
  // A sale with services and products is saved as two transactions (services, lubricant_sales)
  const createMutation = useMutation({
    mutationFn: async (sales: LubebaySalePayload[]) => {
      for (const sale of sales) {
        await apiClient.createLst(sale)
      }
    },
    onSuccess: (_, sales) => {
      queryClient.invalidateQueries({ queryKey: ['lst-transactions'] })
      queryClient.invalidateQueries({ queryKey: ['lst-stats'] })
      setShowCreateModal(false)
      addToast({
        type: 'success',
        title: 'Sale recorded',
        message: sales.length > 1 ? 'Services and products saved as two transactions' : 'Transaction created successfully',
      })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to create transaction' })
    },
  })

  // Confirm transaction mutation
  const confirmMutation = useMutation({
    mutationFn: (id: number) => apiClient.confirmLst(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lst-transactions'] })
      queryClient.invalidateQueries({ queryKey: ['lst-stats'] })
      setShowDetailModal(false)
      setSelectedTransaction(null)
      addToast({ type: 'success', title: 'Success', message: 'Transaction confirmed successfully' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to confirm transaction' })
    },
  })

  // Reject transaction mutation
  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => apiClient.rejectLst(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lst-transactions'] })
      queryClient.invalidateQueries({ queryKey: ['lst-stats'] })
      setShowDetailModal(false)
      setSelectedTransaction(null)
      addToast({ type: 'success', title: 'Success', message: 'Transaction rejected' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to reject transaction' })
    },
  })

  // Bulk delete mutation
  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: (number | string)[]) => apiClient.bulkDeleteLsts(ids),
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ['lst-transactions'] })
      queryClient.invalidateQueries({ queryKey: ['lst-stats'] })
      setShowBulkDeleteModal(false)
      selection.clearSelection()
      addToast({
        type: 'success',
        title: 'Success',
        message: `Successfully deleted ${response.deleted_count || selection.selectedCount} transactions`,
      })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to delete transactions' })
    },
  })

  // Helper to extract results from API response
  const extractResults = (data: any): LubebayServiceTransaction[] => {
    if (!data) return []
    if (Array.isArray(data)) return data
    if (data.results && Array.isArray(data.results)) return data.results
    if (data.data?.results) return data.data.results
    return []
  }

  // Extract total count for pagination
  const getTotalCount = (data: any): number => {
    if (!data) return 0
    if (Array.isArray(data)) return data.length
    if (data.paginator?.count !== undefined) return data.paginator.count
    if (data.count !== undefined) return data.count
    if (data.results && Array.isArray(data.results)) return data.results.length
    return 0
  }

  // Extract total pages
  const getTotalPages = (data: any): number => {
    if (!data) return 0
    if (data.paginator?.total_pages !== undefined) return data.paginator.total_pages
    return Math.ceil(getTotalCount(data) / pageSize)
  }

  const transactions = extractResults(transactionsData)
  const totalCount = getTotalCount(transactionsData)
  const totalPages = getTotalPages(transactionsData)
  const lubebays = (Array.isArray(lubebaysList) ? lubebaysList : (lubebaysList as any)?.results) || []

  // Stats from API
  const stats = statsData || {
    total: 0,
    pending: 0,
    awaiting_confirmation: 0,
    confirmed: 0,
    rejected: 0,
    total_value: 0,
  }

  // Reset page when filters change
  const handleSearchChange = (value: string) => {
    setSearchTerm(value)
    setCurrentPage(1)
  }

  const handleStatusChange = (value: string) => {
    setStatusFilter(value)
    setCurrentPage(1)
  }

  const handleLubebayChange = (value: string) => {
    setLubebayFilter(value)
    setCurrentPage(1)
  }

  const handleViewTransaction = (transaction: LubebayServiceTransaction) => {
    setSelectedTransaction(transaction)
    setShowDetailModal(true)
  }

  const handleConfirm = (id: number) => {
    confirmMutation.mutate(id)
  }

  const handleReject = (id: number, reason: string) => {
    rejectMutation.mutate({ id, reason })
  }

  const handleBulkDelete = () => {
    setShowBulkDeleteModal(true)
  }

  const confirmBulkDelete = () => {
    bulkDeleteMutation.mutate(selection.selectedIds)
  }

  const normalizeStatus = (status: string) => {
    return status.toLowerCase().replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())
  }


  const cards = [
    { label: 'Waiting for confirmation', value: String((stats.pending || 0) + (stats.awaiting_confirmation || 0)) },
    { label: 'Confirmed', value: String(stats.confirmed || 0) },
    { label: 'Rejected', value: String(stats.rejected || 0) },
    { label: 'Confirmed sales value', value: formatMoney(stats.total_value || 0, { whole: true }) },
  ]
  const canDelete = can('lubebays.delete_lubebayservicetransaction')

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Lube bay sales"
          subtitle="Services, lubricants and filters sold at the bays. Each sale is confirmed before it counts."
          actions={can('lubebays.add_lubebayservicetransaction') ? (
            <>
              <Button variant="outline" onClick={() => setShowCreateModal(true)}>Record on this screen</Button>
              <Button onClick={() => router.push('/channels/lubebays/sell')}><Plus className="mr-2 h-4 w-4" /> New sale</Button>
            </>
          ) : undefined}
        />

        <section aria-label="Summary" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {cards.map((c) => (
            <div key={c.label} className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-sm text-gray-600">{c.label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900">{c.value}</p>
            </div>
          ))}
        </section>

        <DataTable<LubebayServiceTransaction>
          caption="Lube bay sales"
          columns={[
            {
              key: 'transaction_number', header: 'Sale', sortable: true,
              render: (t) => (
                <div>
                  <div className="font-mono font-semibold text-gray-900">{t.transaction_number}</div>
                  {t.bank_reference && <div className="font-mono text-xs text-gray-600">{t.bank_reference}</div>}
                </div>
              ),
            },
            { key: 'lubebay_name', header: 'Bay', sortable: true, value: (t) => t.lubebay_name || `Lubebay #${t.lubebay}` },
            { key: 'total_amount', header: 'Amount', align: 'right', sortable: true, value: (t) => Number(t.total_amount) || 0, render: (t) => <Money value={t.total_amount} className="font-semibold" /> },
            { key: 'payment_method', header: 'Paid by', value: (t) => (t.payment_method || '').replace('_', ' '), render: (t) => <span className="capitalize">{(t.payment_method || '').replace('_', ' ')}</span> },
            { key: 'approval_status', header: 'Status', value: (t) => normalizeStatus(t.approval_status), render: (t) => <StatusBadge status={t.approval_status.toLowerCase()} label={normalizeStatus(t.approval_status)} /> },
            {
              key: 'created_datetime', header: 'When', sortable: true,
              render: (t) => (
                <div>
                  <div>{t.created_datetime ? formatDateTime(t.created_datetime).split(',')[0] : '-'}</div>
                  <div className="text-xs text-gray-600">{t.created_by_name}</div>
                </div>
              ),
            },
            {
              key: 'actions', header: 'Actions', value: () => '',
              render: (t) => {
                const st = t.approval_status.toLowerCase()
                return (
                  <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {st === 'pending' && can('lubebays.approve_lst_l1') && (
                      <Button size="sm" onClick={() => handleConfirm(t.id)} disabled={confirmMutation.isPending}>Confirm</Button>
                    )}
                    {(st === 'pending' || st === 'rejected') && canDelete && (
                      <Button variant="ghost" size="sm" aria-label={`Delete ${t.transaction_number}`}
                        onClick={() => { selection.toggle(t.id); setTimeout(() => setShowBulkDeleteModal(true), 100) }}>
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    )}
                  </div>
                )
              },
            },
          ]}
          rows={transactions}
          rowKey={(t) => t.id}
          loading={isLoading}
          error={error ? ((error as any).message || 'Could not load sales.') : null}
          server={{ search: searchTerm, onSearch: handleSearchChange, filter: statusFilter === 'all' ? '' : statusFilter, onFilter: (v) => handleStatusChange(v || 'all') }}
          searchPlaceholder="Search by sale number, reference or comment"
          filters={[
            { value: 'pending', label: 'Waiting for confirmation' },
            { value: 'confirmed', label: 'Confirmed' },
            { value: 'rejected', label: 'Rejected' },
          ]}
          toolbar={lubebays.length > 1 ? (
            <select aria-label="Lube bay" value={lubebayFilter} onChange={(e) => handleLubebayChange(e.target.value)} className="h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm">
              <option value="all">All bays</option>
              {lubebays.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          ) : undefined}
          exportName={`lubebay-sales-${csvDateStamp()}`}
          selection={canDelete ? selection : undefined}
          onRowClick={handleViewTransaction}
          emptyTitle="No sales recorded yet"
          emptyAction={can('lubebays.add_lubebayservicetransaction') ? <Button onClick={() => router.push('/channels/lubebays/sell')}><Plus className="mr-2 h-4 w-4" /> New sale</Button> : undefined}
          footer={totalPages > 1 ? <Pagination currentPage={currentPage} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setCurrentPage} /> : undefined}
        />

        {/* Record Sale Modal */}
        <RecordSaleModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSubmit={(sales) => createMutation.mutate(sales)}
          isLoading={createMutation.isPending}
        />

        {/* Transaction Detail Modal */}
        <TransactionDetailModal
          isOpen={showDetailModal}
          onClose={() => {
            setShowDetailModal(false)
            setSelectedTransaction(null)
          }}
          transaction={selectedTransaction}
          onConfirm={handleConfirm}
          onReject={handleReject}
          isConfirming={confirmMutation.isPending}
          isRejecting={rejectMutation.isPending}
        />

        {/* Bulk Delete Confirmation Modal */}
        <ConfirmDialog
          open={showBulkDeleteModal}
          onClose={() => setShowBulkDeleteModal(false)}
          onConfirm={confirmBulkDelete}
          title="Delete Transactions"
          message={`Are you sure you want to delete ${selection.selectedCount} transaction${
            selection.selectedCount > 1 ? 's' : ''
          }? Only pending and rejected transactions can be deleted. This action cannot be undone.`}
          confirmText={`Delete ${selection.selectedCount} Transaction${selection.selectedCount > 1 ? 's' : ''}`}
          variant="danger"
          isLoading={bulkDeleteMutation.isPending}
        />

        {/* Bulk Action Bar */}
        {can('lubebays.delete_lubebayservicetransaction') && (
          <BulkActionBar
            selectedCount={selection.selectedCount}
            onClearSelection={selection.clearSelection}
            onBulkDelete={handleBulkDelete}
            isDeleting={bulkDeleteMutation.isPending}
            entityName="transaction"
          />
        )}
      </div>
    </AppLayout>
  )
}
