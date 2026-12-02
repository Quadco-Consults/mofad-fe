'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Money, formatMoney } from '@/components/ui/Money'
import { BulkActionBar } from '@/components/ui/BulkActionBar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useSelection } from '@/hooks/useSelection'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import { formatDateTime } from '@/lib/utils'
import {
  Plus,
  Edit,
  Trash2,
} from 'lucide-react'
import { csvDateStamp } from '@/lib/exportCsv'

interface PRO {
  id: number
  pro_number: string
  title: string | null
  description: string | null
  supplier: string | null
  supplier_contact: string | null
  supplier_email: string | null
  supplier_phone: string | null
  total_amount: number | string
  status: 'draft' | 'pending_review' | 'pending_approval' | 'approved' | 'rejected' | 'sent' | 'confirmed' | 'partially_delivered' | 'delivered' | 'cancelled'
  delivery_status: 'pending' | 'partial' | 'completed'
  delivery_location: number | null
  delivery_location_name: string | null
  created_by: number | null
  created_by_name: string | null
  reviewer: number | null
  reviewer_name: string | null
  reviewed_by: number | null
  reviewed_by_name: string | null
  approver: number | null
  approver_name: string | null
  approved_by: number | null
  approved_by_name: string | null
  created_at: string
  reviewed_at: string | null
  approved_at: string | null
  expected_delivery_date: string | null
  items_count: number
  items: any[]
  payment_terms: string | null
  payment_method: string | null
}

interface PROStats {
  total: number
  draft: number
  sent: number
  confirmed: number
  partially_delivered: number
  delivered: number
  cancelled: number
  total_value: number
  pending_value: number
}




export default function PROPage() {
  const router = useRouter()
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [deliveryFilter, setDeliveryFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)
  const [proToDelete, setProToDelete] = useState<PRO | null>(null)
  const pageSize = 20


  // Fetch PROs with pagination and filters
  const { data: proData, isLoading } = useQuery({
    queryKey: ['pros', currentPage, searchTerm, statusFilter, deliveryFilter],
    queryFn: () => apiClient.getPros({
      page: currentPage,
      page_size: pageSize,
      search: searchTerm || undefined,
      status: statusFilter || undefined,
      delivery_status: deliveryFilter || undefined,
    }),
  })

  // Fetch stats
  const { data: stats } = useQuery<PROStats>({
    queryKey: ['pro-stats'],
    queryFn: () => apiClient.getProStats(),
  })

  // Extract results and pagination info
  const pros: PRO[] = proData?.results || (Array.isArray(proData) ? proData : [])
  const totalCount = proData?.paginator?.count ?? proData?.count ?? pros.length
  const totalPages = proData?.paginator?.total_pages ?? Math.ceil(totalCount / pageSize)

  // Selection hook
  const selection = useSelection<PRO>()

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.deletePro(id),
    onSuccess: () => {
      addToast({ title: 'PRO deleted successfully', type: 'success' })
      queryClient.invalidateQueries({ queryKey: ['pros'] })
      queryClient.invalidateQueries({ queryKey: ['pro-stats'] })
      setShowDeleteModal(false)
      setProToDelete(null)
    },
    onError: (error: any) => {
      addToast({ title: error.message || 'Failed to delete PRO', type: 'error' })
    },
  })

  // Bulk delete mutation
  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: number[]) => apiClient.bulkDeletePros(ids),
    onSuccess: (result) => {
      addToast({ title: `Deleted ${result.deleted_count} PROs successfully`, type: 'success' })
      queryClient.invalidateQueries({ queryKey: ['pros'] })
      queryClient.invalidateQueries({ queryKey: ['pro-stats'] })
      selection.clearSelection()
      setShowBulkDeleteModal(false)
    },
    onError: (error: any) => {
      addToast({ title: error.message || 'Failed to delete PROs', type: 'error' })
    },
  })

  const handleDelete = (pro: PRO) => {
    setProToDelete(pro)
    setShowDeleteModal(true)
  }

  const confirmDelete = () => {
    if (proToDelete) {
      deleteMutation.mutate(proToDelete.id)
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

  const handleDeliveryFilter = (value: string) => {
    setDeliveryFilter(value)
    setCurrentPage(1)
  }

  const cards = [
    { label: 'Waiting for goods', value: String((stats?.sent || 0) + (stats?.confirmed || 0) + (stats?.partially_delivered || 0)) },
    { label: 'Value still to receive', value: formatMoney(stats?.pending_value || 0) },
    { label: 'Drafts', value: String(stats?.draft || 0) },
    { label: 'All purchase orders', value: String(stats?.total || 0) },
  ]

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Purchase orders (PRO)"
          subtitle="Orders to suppliers, through review and approval to goods received."
          actions={can('orders.add_pro') ? (
            <Button onClick={() => router.push('/orders/pro/create')}><Plus className="mr-2 h-4 w-4" /> New purchase order</Button>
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

        {selection.selectedCount > 0 && can('orders.delete_pro') && (
          <BulkActionBar
            selectedCount={selection.selectedCount}
            onClearSelection={selection.clearSelection}
            onBulkDelete={handleBulkDelete}
            isDeleting={bulkDeleteMutation.isPending}
            entityName="PROs"
          />
        )}

        <DataTable<PRO>
          caption="Purchase orders"
          columns={[
            { key: 'pro_number', header: 'Order', sortable: true, render: (pro) => <span className="font-mono font-semibold text-gray-900">{pro.pro_number}</span> },
            {
              key: 'supplier', header: 'Supplier', sortable: true, value: (pro) => pro.supplier || '',
              render: (pro) => (
                <div>
                  <div className="font-medium text-gray-900">{pro.supplier || '—'}</div>
                  <div className="text-xs text-gray-600">{pro.delivery_location_name || 'No warehouse set'}</div>
                </div>
              ),
            },
            { key: 'total_amount', header: 'Total', align: 'right', sortable: true, value: (pro) => Number(pro.total_amount) || 0, render: (pro) => <Money value={pro.total_amount} className="font-semibold" /> },
            { key: 'received_value', header: 'Received', align: 'right', value: (pro: any) => Number(pro.received_value) || 0, render: (pro: any) => <Money value={pro.received_value || 0} /> },
            {
              key: 'pending_value', header: 'Still to receive', align: 'right', sortable: true, value: (pro: any) => Number(pro.pending_value) || 0,
              render: (pro: any) => (Number(pro.pending_value) > 0 ? <Money value={pro.pending_value} className="font-medium" /> : <span className="text-gray-400">—</span>),
            },
            { key: 'status', header: 'Status', render: (pro) => <StatusBadge status={pro.status} /> },
            {
              key: 'people', header: 'Raised by', value: (pro) => pro.created_by_name || '',
              render: (pro) => (
                <div className="text-sm">
                  <div>{pro.created_by_name || '—'}</div>
                  {pro.approved_by_name && <div className="text-xs text-gray-600">Approved: {pro.approved_by_name}</div>}
                </div>
              ),
            },
            { key: 'created_at', header: 'Raised', sortable: true, render: (pro) => <span className="text-gray-600">{formatDateTime(pro.created_at)}</span> },
            {
              key: 'actions', header: 'Actions', value: () => '',
              render: (pro) => (
                <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                  {pro.status === 'draft' && can('orders.change_pro') && (
                    <Button variant="ghost" size="sm" onClick={() => router.push(`/orders/pro/${pro.id}/edit`)} aria-label={`Edit ${pro.pro_number}`}><Edit className="h-4 w-4" /></Button>
                  )}
                  {pro.status === 'draft' && can('orders.delete_pro') && (
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(pro)} aria-label={`Delete ${pro.pro_number}`}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                  )}
                </div>
              ),
            },
          ]}
          rows={pros}
          rowKey={(pro) => pro.id}
          loading={isLoading}
          server={{ search: searchTerm, onSearch: handleSearch, filter: statusFilter, onFilter: handleStatusFilter }}
          searchPlaceholder="Search by number, title or supplier"
          filters={[
            { value: 'draft', label: 'Drafts' },
            { value: 'pending_review,reviewed,pending_approval', label: 'Waiting for approval' },
            { value: 'approved,sent,confirmed,partially_delivered', label: 'Waiting for goods' },
            { value: 'delivered', label: 'Received' },
            { value: 'rejected,cancelled', label: 'Rejected' },
          ]}
          toolbar={
            <select aria-label="Delivery" value={deliveryFilter} onChange={(e) => handleDeliveryFilter(e.target.value)} className="h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm">
              <option value="">All deliveries</option>
              <option value="pending">Not delivered</option>
              <option value="partial">Part delivered</option>
              <option value="completed">Fully delivered</option>
            </select>
          }
          exportName={`purchase-orders-${csvDateStamp()}`}
          selection={can('orders.delete_pro') ? selection : undefined}
          onRowClick={(pro) => router.push(`/orders/pro/${pro.id}`)}
          emptyTitle="No purchase orders yet"
          emptyAction={can('orders.add_pro') ? <Button onClick={() => router.push('/orders/pro/create')}><Plus className="mr-2 h-4 w-4" /> New purchase order</Button> : undefined}
          footer={totalPages > 1 ? <Pagination currentPage={currentPage} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setCurrentPage} /> : undefined}
        />
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false)
          setProToDelete(null)
        }}
        onConfirm={confirmDelete}
        title="Delete Purchase Order"
        message={`Are you sure you want to delete PRO "${proToDelete?.pro_number}"? This action cannot be undone.`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />

      {/* Bulk Delete Confirmation Modal */}
      <ConfirmDialog
        open={showBulkDeleteModal}
        onClose={() => setShowBulkDeleteModal(false)}
        onConfirm={confirmBulkDelete}
        title="Delete Selected PROs"
        message={`Are you sure you want to delete ${selection.selectedCount} selected PROs? This action cannot be undone.`}
        confirmText="Delete All"
        variant="danger"
        isLoading={bulkDeleteMutation.isPending}
      />
    </AppLayout>
  )
}
