'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { BulkActionBar } from '@/components/ui/BulkActionBar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useSelection } from '@/hooks/useSelection'
import apiClient from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import { formatDateTime } from '@/lib/utils'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Money } from '@/components/ui/Money'
import { useToast } from '@/components/ui/Toast'
import { PRF } from '@/types/api'
import PRFReversalModal from '@/components/orders/PRFReversalModal'
import { canReversePRF } from '@/types/reversals'
import {
  Plus,
  Edit,
  Trash2,
  Clock,
  CheckCircle,
  AlertTriangle,
  X,
  Save,
  Loader2,
  Check,
  Ban,
  RotateCcw,
} from 'lucide-react'
import { csvDateStamp } from '@/lib/exportCsv'




const getPaymentStatusBadge = (prf: any) => {
  if (prf.payment_confirmed) {
    return (
      <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800 flex items-center gap-1">
        <CheckCircle className="w-3 h-3" />
        Confirmed
      </span>
    )
  }

  const totalLodged = prf.total_lodged || 0
  const estimatedTotal = prf.estimated_total || 0
  const percentPaid = estimatedTotal > 0 ? (totalLodged / estimatedTotal) * 100 : 0

  if (percentPaid >= 100) {
    return (
      <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 flex items-center gap-1">
        <Clock className="w-3 h-3" />
        Ready
      </span>
    )
  } else if (percentPaid > 0) {
    return (
      <span className="px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 flex items-center gap-1">
        <Clock className="w-3 h-3" />
        Partial
      </span>
    )
  }

  return (
    <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800 flex items-center gap-1">
      <Clock className="w-3 h-3" />
      Pending
    </span>
  )
}

const getGoodsIssueStatusBadge = (prf: any) => {
  if (prf.goods_issued) {
    return (
      <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800 flex items-center gap-1">
        <CheckCircle className="w-3 h-3" />
        Issued
      </span>
    )
  }

  if (prf.status === 'ready_for_issue' && prf.payment_confirmed) {
    return (
      <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 flex items-center gap-1">
        <AlertTriangle className="w-3 h-3" />
        Ready
      </span>
    )
  }

  return (
    <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800 flex items-center gap-1">
      <Clock className="w-3 h-3" />
      Not Ready
    </span>
  )
}

interface PRFItem {
  id?: number
  product: number
  product_name?: string
  product_code?: string
  quantity: number
  unit_price: number
  total_amount: number
  notes?: string
}

interface PRFFormData {
  prf_number?: string
  customer: number
  customer_name?: string
  customer_location: number
  customer_location_name?: string
  order_date: string
  order_reference?: string
  notes?: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  items: PRFItem[]
  estimated_total: number
  // Additional fields for edit modal
  title?: string
  department?: string
  purpose?: string
  description?: string
  budget_code?: string
}

const initialFormData: PRFFormData = {
  customer: 0,
  customer_name: '',
  customer_location: 0,
  customer_location_name: '',
  order_date: new Date().toISOString().split('T')[0], // Current date
  order_reference: '',
  notes: '',
  priority: 'medium',
  items: [],
  estimated_total: 0,
}

export default function PRFPage() {
  const router = useRouter()
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(20)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)
  const [showApprovalModal, setShowApprovalModal] = useState(false)
  const [approvalAction, setApprovalAction] = useState<'approve' | 'reject'>('approve')
  const [rejectionReason, setRejectionReason] = useState('')
  const [selectedPRF, setSelectedPRF] = useState<PRF | null>(null)
  const [showReversalModal, setShowReversalModal] = useState(false)
  const [prfToReverse, setPrfToReverse] = useState<PRF | null>(null)
  const [formData, setFormData] = useState<PRFFormData>(initialFormData)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  // Searchable dropdown state

  // Selection hook for bulk operations
  const selection = useSelection<PRF>()

  // Back to page 1 when the search or filter changes
  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, statusFilter])


  // Fetch PRFs from the backend. Errors surface in the UI - there is no fake-data fallback.
  const { data: prfData, isLoading, error } = useQuery({
    queryKey: ['prfs', searchTerm, statusFilter, currentPage, pageSize],
    queryFn: () => apiClient.getPrfs({
      page: currentPage,
      page_size: pageSize,
      status: statusFilter || undefined,
      search: searchTerm || undefined,
    }),
  })



  // Helper to extract array from API response (handles paginated and direct array responses)
  const extractResults = (data: any) => {
    if (!data) return []
    if (Array.isArray(data)) return data
    if (data.results && Array.isArray(data.results)) return data.results
    if (data.data?.results && Array.isArray(data.data.results)) return data.data.results
    if (data.data && Array.isArray(data.data)) return data.data
    return []
  }

  const prfs = extractResults(prfData).filter(Boolean)

  // Pagination calculations (server-side pagination)
  const totalCount = (prfData as any)?.paginator?.count || (prfData as any)?.count || prfs.length
  const totalPages = (prfData as any)?.paginator?.total_pages || Math.ceil(totalCount / pageSize) || 1

  // Helper function to transform form data to API format
  const transformFormDataToApiFormat = (data: PRFFormData) => {
    return {
      title: `Customer Order - ${data.customer_name || 'Unknown Customer'}`,
      description: data.notes || 'Customer purchase order',
      department: 'Sales',
      purpose: `Purchase requisition for customer order ${data.order_reference || ''}`,
      priority: 'medium', // Default priority since field was removed from form
      delivery_location: data.customer_location || undefined,
      expected_delivery_date: data.order_date,
      estimated_total: data.estimated_total,
      client_type: 'customer',
      client_id: data.customer || undefined,
      items: data.items.map(item => ({
        product: item.product,
        quantity_requested: item.quantity,
        unit_price_estimate: item.unit_price,
        specifications: item.notes || '',
      }))
    }
  }



  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<PRFFormData> }) =>
      apiClient.updatePrf(id, transformFormDataToApiFormat(data as PRFFormData)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prfs'] })
      setShowEditModal(false)
      resetForm()
      addToast({ type: 'success', title: 'Success', message: 'PRF updated successfully' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to update PRF' })
      if (error.errors) setFormErrors(error.errors)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.deletePrf(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prfs'] })
      setShowDeleteModal(false)
      setSelectedPRF(null)
      addToast({ type: 'success', title: 'Success', message: 'PRF deleted successfully' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to delete PRF' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: (number | string)[]) => apiClient.post('/prfs/bulk-delete/', { ids }),
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ['prfs'] })
      setShowBulkDeleteModal(false)
      selection.clearSelection()

      if (response?.failed_count > 0) {
        addToast({
          type: 'warning',
          title: 'Partial Success',
          message: `Deleted ${response.deleted_count} PRFs. ${response.failed_count} failed.`
        })
      } else {
        addToast({
          type: 'success',
          title: 'Success',
          message: `Successfully deleted ${response?.deleted_count || selection.selectedCount} PRFs`
        })
      }
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to delete PRFs' })
    },
  })

  const submitMutation = useMutation({
    mutationFn: (id: number) => apiClient.submitPrf(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prfs'] })
      addToast({ type: 'success', title: 'Submitted', message: 'PRF submitted for approval' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to submit PRF' })
    },
  })

  const approveMutation = useMutation({
    mutationFn: (id: number) => apiClient.approvePrf(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prfs'] })
      setShowApprovalModal(false)
      setSelectedPRF(null)
      addToast({ type: 'success', title: 'Approved', message: 'PRF has been approved' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to approve PRF' })
    },
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => apiClient.rejectPrf(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prfs'] })
      setShowApprovalModal(false)
      setSelectedPRF(null)
      setRejectionReason('')
      addToast({ type: 'info', title: 'Rejected', message: 'PRF has been rejected' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to reject PRF' })
    },
  })

  // Helper functions
  const resetForm = () => {
    setFormData(initialFormData)
    setFormErrors({})
  }

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {}

    // Required fields validation
    if (!formData.customer) errors.customer = 'Customer is required'
    if (!formData.customer_location) errors.customer_location = 'Customer location is required'
    if (formData.items.length === 0) errors.items = 'At least one product item is required'

    // Validate items
    formData.items.forEach((item, index) => {
      if (!item.product) errors[`items.${index}.product`] = 'Product is required'
      if (item.quantity <= 0) errors[`items.${index}.quantity`] = 'Quantity must be greater than 0'
    })

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  // Helper functions for managing PRF items
  const generateOrderReference = (customerCode: string): string => {
    const now = new Date()
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const day = String(now.getDate()).padStart(2, '0')
    const time = String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0')

    return `ORD-${customerCode}-${year}${month}${day}-${time}`
  }

  const handleAdd = () => {
    router.push('/orders/prf/create')
  }

  const handleView = (prf: PRF) => {
    // Navigate to the dedicated PRF view page using Next.js router
    router.push(`/orders/prf/${prf.id}`)
  }

  const handleEdit = (prf: PRF) => {
    setSelectedPRF(prf)
    // Load PRF data into the simplified form structure
    setFormData({
      customer: (prf as any).customer || 0,
      customer_name: (prf as any).customer_name || '',
      customer_location: prf.delivery_location || 0,
      customer_location_name: '',
      order_date: prf.expected_delivery_date || new Date().toISOString().split('T')[0],
      order_reference: (prf as any).order_reference || '',
      notes: (prf as any).notes || prf.description || '',
      priority: prf.priority,
      items: (prf as any).items || [],
      estimated_total: Number(prf.estimated_total) || 0,
    })
    setFormErrors({})
    setShowEditModal(true)
  }

  const handleDelete = (prf: PRF) => {
    setSelectedPRF(prf)
    setShowDeleteModal(true)
  }

  const handleReverse = (prf: PRF) => {
    setPrfToReverse(prf)
    setShowReversalModal(true)
  }

  const handleSubmit = (prf: PRF) => {
    submitMutation.mutate(prf.id)
  }

  const handleApproval = (prf: PRF, action: 'approve' | 'reject') => {
    setSelectedPRF(prf)
    setApprovalAction(action)
    setRejectionReason('')
    setShowApprovalModal(true)
  }


  const handleSaveEdit = () => {
    if (!validateForm() || !selectedPRF) return
    updateMutation.mutate({ id: selectedPRF.id, data: formData })
  }

  const confirmDelete = () => {
    if (selectedPRF) {
      deleteMutation.mutate(selectedPRF.id)
    }
  }

  const confirmApproval = () => {
    if (!selectedPRF) return
    if (approvalAction === 'approve') {
      approveMutation.mutate(selectedPRF.id)
    } else {
      rejectMutation.mutate({ id: selectedPRF.id, reason: rejectionReason })
    }
  }

  const columns: Column<PRF>[] = [
    {
      key: 'prf_number', header: 'Order', sortable: true,
      render: (prf) => <span className="font-mono font-semibold text-gray-900">{prf.prf_number}</span>,
    },
    { key: 'customer_name', header: 'Customer', sortable: true, value: (prf: any) => prf.customer_name || '' },
    {
      key: 'estimated_total', header: 'Amount', align: 'right', sortable: true,
      value: (prf) => Number(prf.estimated_total) || 0,
      render: (prf) => <Money value={prf.estimated_total} className="font-medium" />,
    },
    { key: 'status', header: 'Status', render: (prf) => <StatusBadge status={prf.status} /> },
    { key: 'payment', header: 'Payment', value: (prf: any) => (prf.payment_confirmed ? 'Confirmed' : 'Not confirmed'), render: (prf) => getPaymentStatusBadge(prf) },
    { key: 'goods', header: 'Goods', value: (prf: any) => (prf.goods_issued ? 'Issued' : 'Not issued'), render: (prf) => getGoodsIssueStatusBadge(prf) },
    {
      key: 'created_at', header: 'Raised', sortable: true,
      render: (prf) => <span className="text-gray-600">{formatDateTime(prf.created_at)}</span>,
    },
    {
      key: 'actions', header: 'Actions', value: () => '',
      render: (prf) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {prf.status === 'draft' && can('orders.change_prf') && (
            <>
              <Button variant="ghost" size="sm" onClick={() => handleEdit(prf)} aria-label={`Edit ${prf.prf_number}`}><Edit className="h-4 w-4" /></Button>
              <Button variant="outline" size="sm" onClick={() => handleSubmit(prf)} disabled={submitMutation.isPending}>Send</Button>
            </>
          )}
          {prf.status === 'draft' && can('orders.delete_prf') && (
            <Button variant="ghost" size="sm" onClick={() => handleDelete(prf)} aria-label={`Delete ${prf.prf_number}`}><Trash2 className="h-4 w-4 text-red-600" /></Button>
          )}
          {prf.status === 'pending_approval' && can('orders.approve_prf') && (
            <>
              <Button variant="outline" size="sm" onClick={() => handleApproval(prf, 'reject')}>Reject</Button>
              <Button size="sm" onClick={() => handleApproval(prf, 'approve')}>Approve</Button>
            </>
          )}
          {canReversePRF(prf.status) && !(prf as any).is_reversed && can('orders.reverse_prf') && (
            <Button variant="ghost" size="sm" onClick={() => handleReverse(prf)} aria-label={`Reverse ${prf.prf_number}`} title="Reverse"><RotateCcw className="h-4 w-4 text-orange-600" /></Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Sales orders (PRF)"
          subtitle="Orders from customers and stock requests for our bays. Open one to see payments and goods issue."
          actions={can('orders.add_prf') ? (
            <Button onClick={handleAdd}><Plus className="mr-2 h-4 w-4" /> New sales order</Button>
          ) : undefined}
        />

        <DataTable<PRF>
          caption="Sales orders"
          columns={columns}
          rows={prfs}
          rowKey={(prf) => prf.id}
          loading={isLoading}
          error={error ? ((error as any).message || 'Could not load sales orders.') : null}
          server={{ search: searchTerm, onSearch: setSearchTerm, filter: statusFilter, onFilter: setStatusFilter }}
          searchPlaceholder="Search by order number, customer or title"
          filters={[
            { value: 'draft', label: 'Drafts' },
            { value: 'pending_review,pending_approval', label: 'Waiting for approval' },
            { value: 'approved,payment_pending,payment_confirmed,ready_for_issue,partially_fulfilled', label: 'Approved' },
            { value: 'fulfilled', label: 'Completed' },
            { value: 'rejected,cancelled', label: 'Rejected' },
          ]}
          exportName={`sales-orders-${csvDateStamp()}`}
          selection={selection}
          onRowClick={handleView}
          emptyTitle="No sales orders yet"
          emptyText="Raise the first one for a customer or a lube bay."
          emptyAction={can('orders.add_prf') ? <Button onClick={handleAdd}><Plus className="mr-2 h-4 w-4" /> New sales order</Button> : undefined}
          footer={totalCount > pageSize ? (
            <Pagination currentPage={currentPage} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setCurrentPage} />
          ) : undefined}
        />

        {/* Edit PRF Modal */}
        {showEditModal && selectedPRF && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg max-w-2xl w-full m-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b sticky top-0 bg-white">
                <h2 className="text-xl font-semibold">Edit PRF - {selectedPRF.prf_number}</h2>
                <Button variant="ghost" onClick={() => setShowEditModal(false)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="p-6 space-y-4">
                {/* Same form fields as Add Modal */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Department *</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    >
                      <option value="Operations">Operations</option>
                      <option value="Sales">Sales</option>
                      <option value="Finance">Finance</option>
                      <option value="Procurement">Procurement</option>
                      <option value="IT">IT</option>
                      <option value="HR">HR</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Purpose *</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={formData.purpose}
                    onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                      value={formData.priority}
                      onChange={(e) =>
                        setFormData({ ...formData, priority: e.target.value as PRFFormData['priority'] })
                      }
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Delivery Address</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-200 rounded-md bg-gray-50 text-sm text-gray-600"
                      value={formData.customer_location_name || ''}
                      onChange={(e) => setFormData({ ...formData, customer_location_name: e.target.value })}
                      placeholder="Delivery address"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Order Date</label>
                    <input
                      type="date"
                      className="w-full px-3 py-2 border border-gray-200 rounded-md bg-gray-50 text-gray-600"
                      value={formData.order_date}
                      readOnly
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Estimated Total (₦)</label>
                    <input
                      type="number"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                      value={formData.estimated_total}
                      onChange={(e) =>
                        setFormData({ ...formData, estimated_total: parseFloat(e.target.value) || 0 })
                      }
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Budget Code</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={formData.budget_code}
                    onChange={(e) => setFormData({ ...formData, budget_code: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 p-6 border-t sticky bottom-0 bg-white">
                <Button variant="outline" onClick={() => setShowEditModal(false)}>
                  Cancel
                </Button>
                <Button className="mofad-btn-primary" onClick={handleSaveEdit} disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 mr-2" />
                  )}
                  Update PRF
                </Button>
              </div>
            </div>
          </div>
        )}


        {/* Approval Modal */}
        {showApprovalModal && selectedPRF && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg max-w-md w-full m-4">
              <div className="flex items-center justify-between p-6 border-b">
                <h2 className={`text-xl font-semibold ${approvalAction === 'approve' ? 'text-green-600' : 'text-red-600'}`}>
                  {approvalAction === 'approve' ? 'Approve PRF' : 'Reject PRF'}
                </h2>
                <Button variant="ghost" onClick={() => setShowApprovalModal(false)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center ${
                      approvalAction === 'approve' ? 'bg-green-100' : 'bg-red-100'
                    }`}
                  >
                    {approvalAction === 'approve' ? (
                      <Check className="w-6 h-6 text-green-600" />
                    ) : (
                      <Ban className="w-6 h-6 text-red-600" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">{selectedPRF.prf_number}</h3>
                    <p className="text-sm text-gray-600">{selectedPRF.title}</p>
                  </div>
                </div>
                <p className="text-gray-700 mb-4">
                  {approvalAction === 'approve'
                    ? 'Are you sure you want to approve this purchase requisition?'
                    : 'Please provide a reason for rejecting this PRF.'}
                </p>
                {approvalAction === 'reject' && (
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Rejection Reason <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                      rows={3}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Enter reason for rejection"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 p-6 border-t">
                <Button variant="outline" onClick={() => setShowApprovalModal(false)}>
                  Cancel
                </Button>
                <Button
                  className={approvalAction === 'approve' ? 'bg-green-600 hover:bg-green-700 text-white' : 'bg-red-600 hover:bg-red-700 text-white'}
                  onClick={confirmApproval}
                  disabled={
                    (approvalAction === 'approve' && approveMutation.isPending) ||
                    (approvalAction === 'reject' && (rejectMutation.isPending || !rejectionReason.trim()))
                  }
                >
                  {(approveMutation.isPending || rejectMutation.isPending) ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : approvalAction === 'approve' ? (
                    <Check className="w-4 h-4 mr-2" />
                  ) : (
                    <Ban className="w-4 h-4 mr-2" />
                  )}
                  {approvalAction === 'approve' ? 'Approve' : 'Reject'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {showDeleteModal && selectedPRF && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg max-w-md w-full m-4">
              <div className="flex items-center justify-between p-6 border-b">
                <h2 className="text-xl font-semibold text-red-600">Confirm Deletion</h2>
                <Button variant="ghost" onClick={() => setShowDeleteModal(false)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6 text-red-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">Delete Purchase Requisition</h3>
                    <p className="text-sm text-gray-600">This action cannot be undone</p>
                  </div>
                </div>
                <p className="text-gray-700">
                  Are you sure you want to delete PRF <strong>{selectedPRF.prf_number}</strong>? This will permanently
                  remove all associated data.
                </p>
              </div>
              <div className="flex justify-end gap-2 p-6 border-t">
                <Button variant="outline" onClick={() => setShowDeleteModal(false)}>
                  Cancel
                </Button>
                <Button
                  className="bg-red-600 hover:bg-red-700 text-white"
                  onClick={confirmDelete}
                  disabled={deleteMutation.isPending}
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4 mr-2" />
                  )}
                  Delete PRF
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Bulk Delete Confirmation Modal */}
        <ConfirmDialog
          open={showBulkDeleteModal}
          onClose={() => setShowBulkDeleteModal(false)}
          onConfirm={() => bulkDeleteMutation.mutate(selection.selectedIds)}
          title="Delete Multiple PRFs"
          message={`Are you sure you want to delete ${selection.selectedCount} PRF${selection.selectedCount > 1 ? 's' : ''}? This action cannot be undone.`}
          confirmText={`Delete ${selection.selectedCount} PRF${selection.selectedCount > 1 ? 's' : ''}`}
          variant="danger"
          isLoading={bulkDeleteMutation.isPending}
        />

        {/* Bulk Action Bar */}
        {can('orders.delete_prf') && (
        <BulkActionBar
          selectedCount={selection.selectedCount}
          onClearSelection={selection.clearSelection}
          onBulkDelete={() => setShowBulkDeleteModal(true)}
          isDeleting={bulkDeleteMutation.isPending}
          entityName="PRF"
        />
        )}

        {/* PRF Reversal Modal */}
        {prfToReverse && (
          <PRFReversalModal
            prf={prfToReverse}
            isOpen={showReversalModal}
            onClose={() => {
              setShowReversalModal(false)
              setPrfToReverse(null)
            }}
          />
        )}
      </div>
    </AppLayout>
  )
}
