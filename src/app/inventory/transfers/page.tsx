'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useRouter } from 'next/navigation'
import { BulkActionBar } from '@/components/ui/BulkActionBar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useSelection } from '@/hooks/useSelection'
import { useCan } from '@/hooks/usePermissions'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { formatDateTime } from '@/lib/utils'
import {
  Plus,
  Trash2,
  ArrowLeftRight,
  Package,
  Building,
  AlertCircle,
  MapPin,
} from 'lucide-react'
import { csvDateStamp } from '@/lib/exportCsv'

interface StockTransferItem {
  id: number
  product: number
  product_name: string
  product_code: string
  product_unit: string
  quantity_to_transfer: number | string
  quantity_shipped: number | string
  quantity_received: number | string
  unit_cost: number | string
  total_cost: number | string
  status: string
  quantity_damaged: number | string
  damage_notes: string | null
  batch_number: string | null
  expiry_date: string | null
}

interface StockTransfer {
  id: number
  transfer_number: string
  from_warehouse: number
  from_warehouse_name: string | null
  to_warehouse: number
  to_warehouse_name: string | null
  transfer_date: string | null
  expected_date: string | null
  reason: string | null
  status: 'draft' | 'pending' | 'approved' | 'in_transit' | 'partially_received' | 'completed' | 'cancelled'
  requested_by: number | null
  requested_by_name: string | null
  approved_by: number | null
  approved_by_name: string | null
  shipped_by: number | null
  shipped_by_name: string | null
  received_by: number | null
  received_by_name: string | null
  created_at: string
  approved_at: string | null
  shipped_at: string | null
  received_at: string | null
  carrier: string | null
  tracking_number: string | null
  transport_cost: number | string | null
  notes: string | null
  total_items: number
  total_quantity: number | string
  items: StockTransferItem[]
}

interface TransferStats {
  total: number
  draft: number
  pending: number
  approved: number
  in_transit: number
  partially_received: number
  completed: number
  cancelled: number
  total_transport_cost: number
}

const getStatusBadge = (status: string) => {
  const colors: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-800',
    pending: 'bg-yellow-100 text-yellow-800',
    approved: 'bg-blue-100 text-blue-800',
    in_transit: 'bg-purple-100 text-purple-800',
    partially_received: 'bg-orange-100 text-orange-800',
    completed: 'bg-green-100 text-green-800',
    cancelled: 'bg-red-100 text-red-800'
  }

  const labels: Record<string, string> = {
    draft: 'Draft',
    pending: 'Pending',
    approved: 'Approved',
    in_transit: 'In Transit',
    partially_received: 'Partial',
    completed: 'Completed',
    cancelled: 'Cancelled'
  }

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-medium ${colors[status] || colors.draft}`}>
      {labels[status] || status}
    </span>
  )
}

// View Transfer Details Modal Component
function ViewTransferModal({ isOpen, onClose, transferId }: { isOpen: boolean; onClose: () => void; transferId: number | null }) {
  const { data: transfer, isLoading, error } = useQuery({
    queryKey: ['transfer-details', transferId],
    queryFn: () => apiClient.getStockTransferById(transferId!),
    enabled: isOpen && !!transferId
  })

  if (!isOpen || !transferId) return null

  const modalContent = (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl">
        <div className="p-6 border-b">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold">Transfer Details</h2>
            <Button variant="ghost" onClick={onClose} className="text-xl">×</Button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          {isLoading && (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
              <p className="mt-2 text-gray-500">Loading transfer details...</p>
            </div>
          )}

          {error && (
            <div className="text-center py-12">
              <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
              <p className="text-red-500">Error loading transfer details. Please try again.</p>
            </div>
          )}

          {transfer && (
            <div className="space-y-6">
              {/* Transfer Header Info */}
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <span className="text-sm font-medium text-gray-600">Transfer Number</span>
                    <p className="font-semibold text-gray-900">{transfer.transfer_number}</p>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-gray-600">Status</span>
                    <div className="mt-1">{getStatusBadge(transfer.status)}</div>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-gray-600">Requested By</span>
                    <p className="text-gray-900">{transfer.requested_by_name || '-'}</p>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-gray-600">Created</span>
                    <p className="text-gray-900">{formatDateTime(transfer.created_at)}</p>
                  </div>
                </div>
              </div>

              {/* Route Information */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MapPin className="w-5 h-5" />
                    Transfer Route
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                        <Building className="w-6 h-6 text-blue-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">From</p>
                        <p className="text-blue-600 font-semibold">{transfer.from_warehouse_name || `Warehouse ${transfer.from_warehouse}`}</p>
                      </div>
                    </div>

                    <ArrowLeftRight className="w-6 h-6 text-gray-400" />

                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                        <Building className="w-6 h-6 text-green-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">To</p>
                        <p className="text-green-600 font-semibold">{transfer.to_warehouse_name || `Warehouse ${transfer.to_warehouse}`}</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Items */}
              {transfer.items && transfer.items.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Package className="w-5 h-5" />
                      Transfer Items ({transfer.items.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {transfer.items.map((item: StockTransferItem) => (
                        <div key={item.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
                              <Package className="w-6 h-6 text-orange-600" />
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900">{item.product_name}</p>
                              <p className="text-sm text-gray-500 font-mono">{item.product_code}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-bold text-gray-900">
                              {Number(item.quantity_to_transfer).toLocaleString()}
                            </p>
                            <p className="text-sm text-gray-500">{item.product_unit}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Notes */}
              {(transfer.notes || transfer.reason) && (
                <Card>
                  <CardHeader>
                    <CardTitle>Notes & Reason</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {transfer.reason && <p className="text-gray-700 mb-2"><strong>Reason:</strong> {transfer.reason}</p>}
                    {transfer.notes && <p className="text-gray-700">{transfer.notes}</p>}
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          <div className="flex justify-end mt-6 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </div>
      </div>
    </div>
  )

  return typeof window !== 'undefined' ? createPortal(modalContent, document.body) : null
}

export default function StockTransfersPage() {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()

  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [selectedTransferId, setSelectedTransferId] = useState<number | null>(null)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)
  const [transferToDelete, setTransferToDelete] = useState<StockTransfer | null>(null)
  const pageSize = 20

  // Fetch transfers with pagination
  const { data: transfersData, isLoading } = useQuery({
    queryKey: ['stock-transfers', currentPage, searchTerm, statusFilter],
    queryFn: () => apiClient.getStockTransfers({
      page: currentPage,
      page_size: pageSize,
      search: searchTerm || undefined,
      status: statusFilter || undefined,
    }),
  })

  // Fetch stats
  const { data: stats } = useQuery<TransferStats>({
    queryKey: ['stock-transfer-stats'],
    queryFn: () => apiClient.getStockTransferStats(),
  })

  // Extract results and pagination info
  const transfers: StockTransfer[] = transfersData?.results || (Array.isArray(transfersData) ? transfersData : [])
  const totalCount = transfersData?.paginator?.count ?? transfersData?.count ?? transfers.length
  const totalPages = transfersData?.paginator?.total_pages ?? Math.ceil(totalCount / pageSize)

  // Selection hook
  const selection = useSelection<StockTransfer>()

  // Workflow mutations
  const submitMutation = useMutation({
    mutationFn: (id: number) => apiClient.submitStockTransfer(id),
    onSuccess: () => {
      addToast({ title: 'Transfer submitted for approval', type: 'success' })
      queryClient.invalidateQueries({ queryKey: ['stock-transfers'] })
      queryClient.invalidateQueries({ queryKey: ['stock-transfer-stats'] })
    },
    onError: (error: any) => {
      addToast({ title: error.message || 'Failed to submit transfer', type: 'error' })
    },
  })

  const approveMutation = useMutation({
    mutationFn: (id: number) => apiClient.approveStockTransfer(id),
    onSuccess: () => {
      addToast({ title: 'Transfer approved', type: 'success' })
      queryClient.invalidateQueries({ queryKey: ['stock-transfers'] })
      queryClient.invalidateQueries({ queryKey: ['stock-transfer-stats'] })
    },
    onError: (error: any) => {
      addToast({ title: error.message || 'Failed to approve transfer', type: 'error' })
    },
  })

  const rejectMutation = useMutation({
    mutationFn: (id: number) => apiClient.rejectStockTransfer(id),
    onSuccess: () => {
      addToast({ title: 'Transfer rejected', type: 'success' })
      queryClient.invalidateQueries({ queryKey: ['stock-transfers'] })
      queryClient.invalidateQueries({ queryKey: ['stock-transfer-stats'] })
    },
    onError: (error: any) => {
      addToast({ title: error.message || 'Failed to reject transfer', type: 'error' })
    },
  })

  const shipMutation = useMutation({
    mutationFn: (id: number) => apiClient.shipStockTransfer(id),
    onSuccess: () => {
      addToast({ title: 'Transfer shipped', type: 'success' })
      queryClient.invalidateQueries({ queryKey: ['stock-transfers'] })
      queryClient.invalidateQueries({ queryKey: ['stock-transfer-stats'] })
    },
    onError: (error: any) => {
      addToast({ title: error.message || 'Failed to ship transfer', type: 'error' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.deleteStockTransfer(id),
    onSuccess: () => {
      addToast({ title: 'Transfer deleted', type: 'success' })
      queryClient.invalidateQueries({ queryKey: ['stock-transfers'] })
      queryClient.invalidateQueries({ queryKey: ['stock-transfer-stats'] })
      setShowDeleteModal(false)
      setTransferToDelete(null)
    },
    onError: (error: any) => {
      addToast({ title: error.message || 'Failed to delete transfer', type: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: number[]) => apiClient.bulkDeleteStockTransfers(ids),
    onSuccess: (result) => {
      addToast({ title: `Deleted ${result.deleted_count} transfers`, type: 'success' })
      queryClient.invalidateQueries({ queryKey: ['stock-transfers'] })
      queryClient.invalidateQueries({ queryKey: ['stock-transfer-stats'] })
      selection.clearSelection()
      setShowBulkDeleteModal(false)
    },
    onError: (error: any) => {
      addToast({ title: error.message || 'Failed to delete transfers', type: 'error' })
    },
  })

  const handleViewTransfer = (transferId: number) => {
    setSelectedTransferId(transferId)
    setIsViewModalOpen(true)
  }

  const handleCloseViewModal = () => {
    setIsViewModalOpen(false)
    setSelectedTransferId(null)
  }

  const handleDelete = (transfer: StockTransfer) => {
    setTransferToDelete(transfer)
    setShowDeleteModal(true)
  }

  const confirmDelete = () => {
    if (transferToDelete) {
      deleteMutation.mutate(transferToDelete.id)
    }
  }

  const handleBulkDelete = () => {
    setShowBulkDeleteModal(true)
  }

  const confirmBulkDelete = () => {
    const ids = selection.selectedIds.map(id => Number(id))
    bulkDeleteMutation.mutate(ids)
  }

  const handleSearch = (value: string) => {
    setSearchTerm(value)
    setCurrentPage(1)
  }

  const handleStatusFilter = (value: string) => {
    setStatusFilter(value)
    setCurrentPage(1)
  }

  const cards = [
    { label: 'Waiting for approval', value: stats?.pending || 0 },
    { label: 'Approved, to ship', value: stats?.approved || 0 },
    { label: 'On the way', value: (stats?.in_transit || 0) + (stats?.partially_received || 0) },
    { label: 'Completed', value: stats?.completed || 0 },
  ]

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Stock transfers"
          subtitle="Moving stock between warehouses and bay stores: approve, ship, then receive."
          actions={can('inventory.add_stocktransfer') ? (
            <Button onClick={() => router.push('/inventory/transfers/create')}><Plus className="mr-2 h-4 w-4" /> New transfer</Button>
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

        {selection.selectedCount > 0 && can('inventory.delete_stocktransfer') && (
          <BulkActionBar
            selectedCount={selection.selectedCount}
            onClearSelection={selection.clearSelection}
            onBulkDelete={handleBulkDelete}
            isDeleting={bulkDeleteMutation.isPending}
            entityName="transfers"
          />
        )}

        <DataTable<StockTransfer>
          caption="Stock transfers"
          columns={[
            { key: 'transfer_number', header: 'Transfer', sortable: true, render: (t) => <span className="font-mono font-semibold text-gray-900">{t.transfer_number}</span> },
            {
              key: 'route', header: 'From → to', value: (t) => `${t.from_warehouse_name || ''} → ${t.to_warehouse_name || ''}`,
              render: (t) => (
                <div className="text-sm">
                  <div className="font-medium text-gray-900">{t.from_warehouse_name || `Warehouse ${t.from_warehouse}`}</div>
                  <div className="text-gray-600">→ {t.to_warehouse_name || `Warehouse ${t.to_warehouse}`}</div>
                </div>
              ),
            },
            { key: 'total_items', header: 'Items', align: 'right', sortable: true, value: (t) => t.total_items || 0 },
            { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
            { key: 'requested_by_name', header: 'Requested by', sortable: true, value: (t) => t.requested_by_name || '' },
            { key: 'created_at', header: 'Raised', sortable: true, render: (t) => <span className="text-gray-600">{formatDateTime(t.created_at)}</span> },
            {
              key: 'actions', header: 'Actions', value: () => '',
              render: (t) => (
                <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {t.status === 'draft' && can('inventory.submit_stocktransfer') && (
                    <Button variant="outline" size="sm" onClick={() => submitMutation.mutate(t.id)} disabled={submitMutation.isPending}>Send for approval</Button>
                  )}
                  {t.status === 'draft' && can('inventory.delete_stocktransfer') && (
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(t)} aria-label={`Delete ${t.transfer_number}`}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                  )}
                  {t.status === 'pending' && can('inventory.approve_stocktransfer') && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => rejectMutation.mutate(t.id)} disabled={rejectMutation.isPending}>Reject</Button>
                      <Button size="sm" onClick={() => approveMutation.mutate(t.id)} disabled={approveMutation.isPending}>Approve</Button>
                    </>
                  )}
                  {t.status === 'approved' && can('inventory.ship_stocktransfer') && (
                    <Button size="sm" onClick={() => shipMutation.mutate(t.id)} disabled={shipMutation.isPending}>Mark shipped</Button>
                  )}
                </div>
              ),
            },
          ]}
          rows={transfers}
          rowKey={(t) => t.id}
          loading={isLoading}
          server={{ search: searchTerm, onSearch: handleSearch, filter: statusFilter, onFilter: handleStatusFilter }}
          searchPlaceholder="Search by transfer number or reason"
          filters={[
            { value: 'draft', label: 'Drafts' },
            { value: 'pending', label: 'Waiting for approval' },
            { value: 'approved', label: 'To ship' },
            { value: 'in_transit', label: 'On the way' },
            { value: 'completed', label: 'Completed' },
          ]}
          exportName={`stock-transfers-${csvDateStamp()}`}
          selection={can('inventory.delete_stocktransfer') ? selection : undefined}
          onRowClick={(t) => handleViewTransfer(t.id)}
          emptyTitle="No stock transfers yet"
          emptyAction={can('inventory.add_stocktransfer') ? <Button onClick={() => router.push('/inventory/transfers/create')}><Plus className="mr-2 h-4 w-4" /> New transfer</Button> : undefined}
          footer={totalPages > 1 ? <Pagination currentPage={currentPage} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setCurrentPage} /> : undefined}
        />

        {/* View Transfer Modal */}
        <ViewTransferModal
          isOpen={isViewModalOpen}
          onClose={handleCloseViewModal}
          transferId={selectedTransferId}
        />

        {/* Delete Confirmation Modal */}
        <ConfirmDialog
          open={showDeleteModal}
          onClose={() => {
            setShowDeleteModal(false)
            setTransferToDelete(null)
          }}
          onConfirm={confirmDelete}
          title="Delete Stock Transfer"
          message={`Are you sure you want to delete transfer "${transferToDelete?.transfer_number}"? This action cannot be undone.`}
          confirmText="Delete"
          variant="danger"
          isLoading={deleteMutation.isPending}
        />

        {/* Bulk Delete Confirmation Modal */}
        <ConfirmDialog
          open={showBulkDeleteModal}
          onClose={() => setShowBulkDeleteModal(false)}
          onConfirm={confirmBulkDelete}
          title="Delete Selected Transfers"
          message={`Are you sure you want to delete ${selection.selectedCount} selected transfers? This action cannot be undone.`}
          confirmText="Delete All"
          variant="danger"
          isLoading={bulkDeleteMutation.isPending}
        />
      </div>
    </AppLayout>
  )
}
