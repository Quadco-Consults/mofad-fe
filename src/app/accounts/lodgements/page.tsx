'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  CheckCircle,
  XCircle,
  X,
  ArrowDownLeft,
  FileText,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { AppLayout } from '@/components/layout/AppLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Money } from '@/components/ui/Money'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'
import { useConfirm, usePrompt } from '@/components/ui/ConfirmProvider'

interface PRF {
  id: number
  prf_number: string
  title: string
  description: string | null
  estimated_total: number
  status: string
  client_type: string | null
  client_id: number | null
  customer_name: string | null
  requested_by_name: string | null
  created_at: string
  approved_at: string | null
  // Payment tracking fields
  total_lodged?: number
  outstanding_balance?: number
  payment_status?: 'unpaid' | 'partially_paid' | 'paid' | 'overpaid'
  lodgements?: LodgementSummary[]
}

interface LodgementSummary {
  id: number
  lodgement_number: string
  amount_lodged: number
  lodgement_date: string
  approval_status: string
  payment_method: string
}

interface Lodgement {
  id: number
  lodgement_number: string
  lodgement_type: string
  prf: number | null
  prf_number?: string
  customer_name?: string
  entity_name?: string
  amount_lodged: number
  expected_amount: number
  variance: number
  lodgement_date: string
  payment_method: string
  bank_name?: string
  deposit_slip_number?: string
  reference_number?: string
  description?: string
  notes?: string
  approval_status: string
  rejection_reason?: string
  lodged_by_name?: string
  approved_by_name?: string
  created_at: string
}

interface LodgementFormData {
  prf: number
  amount_lodged: number
  lodgement_date: string
  payment_method: string
  bank_name?: string
  account_number?: string
  deposit_slip_number?: string
  reference_number?: string
  transaction_reference?: string
  description?: string
  notes?: string
}

function LodgementsPage() {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()
  const confirmAction = useConfirm()
  const askFor = usePrompt()

  // Tab state
  const [activeTab, setActiveTab] = useState<'prfs' | 'lodgements'>('prfs')

  // Pagination state
  const [prfPage, setprfPage] = useState(1)
  const [lodgementPage, setLodgementPage] = useState(1)
  const [pageSize] = useState(20)

  // Filter state
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [lodgementStatus, setLodgementStatus] = useState('')
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all')

  // Modal state
  const [showAddModal, setShowAddModal] = useState(false)
  const [showViewModal, setShowViewModal] = useState(false)
  const [selectedPRF, setSelectedPRF] = useState<PRF | null>(null)
  const [selectedLodgement, setSelectedLodgement] = useState<Lodgement | null>(null)

  // Form state
  const [formData, setFormData] = useState<LodgementFormData>({
    prf: 0,
    amount_lodged: 0,
    lodgement_date: new Date().toISOString().split('T')[0],
    payment_method: 'bank_transfer',
  })
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  // Fetch PRFs with payment status
  const { data: prfData, isLoading: prfsLoading, refetch: refetchPRFs } = useQuery({
    queryKey: ['prfs-for-lodgement', prfPage, pageSize, searchTerm, statusFilter, paymentStatusFilter],
    queryFn: async () => {
      const params: Record<string, any> = {
        page: prfPage,
        page_size: pageSize,
        status: 'approved,fulfilled,partially_fulfilled', // Only show approved PRFs
      }
      if (searchTerm) params.search = searchTerm
      return apiClient.getPrfs(params)
    },
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  })

  // Fetch lodgements
  const { data: lodgementsData, isLoading: lodgementsLoading, refetch: refetchLodgements } = useQuery({
    queryKey: ['customer-lodgements', lodgementPage, pageSize, searchTerm, lodgementStatus],
    queryFn: async () => {
      const params: Record<string, any> = {
        page: lodgementPage,
        page_size: pageSize,
        // Remove lodgement_type filter to show all lodgements
      }
      if (searchTerm) params.search = searchTerm
      if (lodgementStatus) params.approval_status = lodgementStatus
      return apiClient.getLodgements(params)
    },
    enabled: activeTab === 'lodgements',
  })

  // Helper to extract array from API response
  const extractResults = (data: any) => {
    if (!data) return []
    if (Array.isArray(data)) return data
    if (data.results && Array.isArray(data.results)) return data.results
    return []
  }

  const prfs = extractResults(prfData)
  const lodgements = extractResults(lodgementsData)
  const prfTotalCount = prfData?.paginator?.count || prfData?.count || prfs.length
  const prfTotalPages = Math.ceil(prfTotalCount / pageSize) || 1
  const lodgementTotalCount = lodgementsData?.paginator?.count || lodgementsData?.count || lodgements.length
  const lodgementTotalPages = Math.ceil(lodgementTotalCount / pageSize) || 1

  // Refetch PRFs when switching to PRF tab
  useEffect(() => {
    if (activeTab === 'prfs') {
      refetchPRFs()
    }
  }, [activeTab, refetchPRFs])

  // Calculate payment status for each PRF
  const getPRFWithPaymentStatus = (prf: PRF) => {
    const total = Number(prf.estimated_total || 0)
    const lodged = Number(prf.total_lodged || 0)
    const outstanding = total - lodged

    let paymentStatus: 'unpaid' | 'partially_paid' | 'paid' | 'overpaid' = 'unpaid'
    if (lodged === 0) paymentStatus = 'unpaid'
    else if (lodged < total) paymentStatus = 'partially_paid'
    else if (lodged === total) paymentStatus = 'paid'
    else paymentStatus = 'overpaid'

    return {
      ...prf,
      total_lodged: lodged,
      outstanding_balance: outstanding,
      payment_status: paymentStatus,
    }
  }

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: LodgementFormData) => {
      // Validate that the PRF has a customer
      if (!selectedPRF?.client_id) {
        throw new Error('This PRF does not have a customer assigned. Please update the PRF with a customer before creating a lodgement.')
      }

      const payload = {
        ...data,
        lodgement_type: 'customer' as const,
        customer: selectedPRF.client_id,
        expected_amount: selectedPRF?.estimated_total || 0,
      }
      return apiClient.createLodgement(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prfs-for-lodgement'] })
      queryClient.invalidateQueries({ queryKey: ['customer-lodgements'] })
      setShowAddModal(false)
      resetForm()
      addToast({ type: 'success', title: 'Success', message: 'Lodgement created successfully' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to create lodgement' })
    },
  })

  const approveMutation = useMutation({
    mutationFn: (id: number) => apiClient.approveLodgement(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prfs-for-lodgement'] })
      queryClient.invalidateQueries({ queryKey: ['customer-lodgements'] })
      setShowViewModal(false)
      setSelectedLodgement(null)
      addToast({ type: 'success', title: 'Success', message: 'Lodgement approved successfully' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to approve lodgement' })
    },
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => apiClient.rejectLodgement(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prfs-for-lodgement'] })
      queryClient.invalidateQueries({ queryKey: ['customer-lodgements'] })
      setShowViewModal(false)
      setSelectedLodgement(null)
      addToast({ type: 'success', title: 'Success', message: 'Lodgement rejected successfully' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to reject lodgement' })
    },
  })

  const resetForm = () => {
    setFormData({
      prf: 0,
      amount_lodged: 0,
      lodgement_date: new Date().toISOString().split('T')[0],
      payment_method: 'bank_transfer',
    })
    setFormErrors({})
    setSelectedPRF(null)
  }

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {}

    if (!formData.amount_lodged || formData.amount_lodged <= 0) {
      errors.amount_lodged = 'Amount must be greater than 0'
    }
    if (!formData.lodgement_date) {
      errors.lodgement_date = 'Date is required'
    }

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateForm()) return
    createMutation.mutate(formData)
  }

  const handleCreateLodgement = (prf: PRF) => {
    // Validate that the PRF has a customer
    if (!prf.client_id) {
      addToast({
        type: 'error',
        title: 'No Customer',
        message: 'This PRF does not have a customer assigned. Please update the PRF with a customer before creating a lodgement.'
      })
      return
    }

    const prfWithStatus = getPRFWithPaymentStatus(prf)
    setSelectedPRF(prfWithStatus)
    setFormData({
      ...formData,
      prf: prf.id,
      amount_lodged: prfWithStatus.outstanding_balance || 0,
    })
    setShowAddModal(true)
  }

  const getPaymentStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      unpaid: 'bg-red-100 text-red-800',
      partially_paid: 'bg-yellow-100 text-yellow-800',
      paid: 'bg-green-100 text-green-800',
      overpaid: 'bg-blue-100 text-blue-800',
    }
    return styles[status] || 'bg-gray-100 text-gray-800'
  }

  const getPaymentStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      unpaid: 'Unpaid',
      partially_paid: 'Partially Paid',
      paid: 'Paid',
      overpaid: 'Overpaid',
    }
    return labels[status] || status
  }

  const getPaymentMethodLabel = (method: string) => {
    const labels: Record<string, string> = {
      cash: 'Cash',
      bank_transfer: 'Bank Transfer',
      cheque: 'Cheque',
      pos: 'POS',
      mobile_money: 'Mobile Money',
    }
    return labels[method] || method
  }

  const handleApproveLodgement = async (lodgement: Lodgement) => {
    if (await confirmAction({ title: 'Approve lodgement', message: 'Approve this lodgement?', confirmText: 'Approve', variant: 'info' })) {
      approveMutation.mutate(lodgement.id)
    }
  }

  const handleRejectLodgement = async (lodgement: Lodgement) => {
    const reason = await askFor({ title: 'Reject lodgement', message: 'Why is this lodgement being rejected?', confirmText: 'Reject', variant: 'danger' })
    if (reason && reason.trim()) {
      rejectMutation.mutate({ id: lodgement.id, reason: reason.trim() })
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Lodgements"
          subtitle="Match customer payments to their approved orders, and approve lodgements."
        />

        <div role="tablist" aria-label="View" className="inline-flex rounded-lg border border-gray-300 bg-white p-1">
          {([['prfs', 'Orders to collect'], ['lodgements', 'Lodgement history']] as const).map(([key, label]) => (
            <button key={key} role="tab" type="button" aria-selected={activeTab === key}
              onClick={() => { setActiveTab(key); setSearchTerm('') }}
              className={`rounded-md px-4 py-2 text-sm ${activeTab === key ? 'bg-primary-600 font-semibold text-white' : 'text-gray-700 hover:bg-gray-50'}`}>
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'prfs' && (
          <DataTable<any>
            key="prfs"
            caption="Approved orders and what has been paid"
            columns={[
              {
                key: 'prf_number', header: 'Order', sortable: true,
                render: (prf) => (
                  <div>
                    <div className="font-mono font-semibold text-gray-900">{prf.prf_number}</div>
                    <div className="text-xs text-gray-600">{prf.title}</div>
                  </div>
                ),
              },
              { key: 'customer_name', header: 'Customer', sortable: true, value: (prf) => prf.customer_name || '' },
              { key: 'estimated_total', header: 'Order total', align: 'right', sortable: true, value: (prf) => Number(prf.estimated_total || 0), render: (prf) => <Money value={prf.estimated_total} className="font-semibold" /> },
              { key: 'paid', header: 'Paid', align: 'right', value: (prf) => getPRFWithPaymentStatus(prf).total_lodged || 0, render: (prf) => <Money value={getPRFWithPaymentStatus(prf).total_lodged || 0} /> },
              {
                key: 'outstanding', header: 'Outstanding', align: 'right', sortable: true, value: (prf) => getPRFWithPaymentStatus(prf).outstanding_balance || 0,
                render: (prf) => {
                  const o = getPRFWithPaymentStatus(prf).outstanding_balance || 0
                  return o > 0 ? <Money value={o} className="font-semibold text-red-700" /> : o < 0 ? <span className="text-sm text-blue-700">Overpaid <Money value={-o} /></span> : <span className="text-gray-400">—</span>
                },
              },
              {
                key: 'payment_status', header: 'Payment', value: (prf) => getPaymentStatusLabel(getPRFWithPaymentStatus(prf).payment_status!),
                render: (prf) => {
                  const st = getPRFWithPaymentStatus(prf).payment_status!
                  const tone = st === 'paid' ? 'paid' : st === 'partially_paid' ? 'partially_paid' : st === 'overpaid' ? 'approved' : 'pending'
                  return <StatusBadge status={tone} label={getPaymentStatusLabel(st)} />
                },
              },
              { key: 'created_at', header: 'Raised', sortable: true, render: (prf) => formatDate(prf.created_at) },
              {
                key: 'actions', header: 'Actions', value: () => '',
                render: (prf) => {
                  const withStatus = getPRFWithPaymentStatus(prf)
                  return (
                    <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {withStatus.payment_status !== 'paid' && prf.client_id && can('accounts.add_lodgement') && (
                        <Button size="sm" onClick={() => handleCreateLodgement(prf)}>Record payment</Button>
                      )}
                    </div>
                  )
                },
              },
            ]}
            rows={prfs}
            rowKey={(prf) => prf.id}
            loading={prfsLoading}
            server={{ search: searchTerm, onSearch: (v) => { setSearchTerm(v); setprfPage(1) }, filter: '', onFilter: () => {} }}
            searchPlaceholder="Search by order number, customer or title"
            exportName="orders-to-collect"
            onRowClick={(prf) => { setSelectedPRF(getPRFWithPaymentStatus(prf)); setShowViewModal(true) }}
            emptyTitle="No approved orders to collect"
            footer={prfTotalPages > 1 ? <Pagination currentPage={prfPage} totalPages={prfTotalPages} totalCount={prfTotalCount} pageSize={pageSize} onPageChange={setprfPage} /> : undefined}
          />
        )}

        {activeTab === 'lodgements' && (
          <DataTable<Lodgement>
            key="lodgements"
            caption="Lodgements"
            columns={[
              {
                key: 'lodgement_number', header: 'Lodgement', sortable: true,
                render: (l) => <span className="font-mono font-semibold text-gray-900">{l.lodgement_number}</span>,
              },
              {
                key: 'who', header: 'From', sortable: true, value: (l) => l.entity_name || l.customer_name || l.lodged_by_name || '',
                render: (l) => (
                  <div>
                    <div className="font-medium text-gray-900">{l.entity_name || l.customer_name || l.lodged_by_name || 'Unknown'}</div>
                    {l.lodgement_type && <div className="text-xs capitalize text-gray-600">{l.lodgement_type.replace('_', ' ')}{l.prf_number ? ` · ${l.prf_number}` : ''}</div>}
                  </div>
                ),
              },
              {
                key: 'amount_lodged', header: 'Amount', align: 'right', sortable: true, value: (l) => Number(l.amount_lodged || 0),
                render: (l) => (
                  <div>
                    <Money value={l.amount_lodged} className="font-semibold" />
                    {Number(l.variance) !== 0 && <div className="text-xs text-gray-600">Variance <Money value={l.variance} /></div>}
                  </div>
                ),
              },
              { key: 'payment_method', header: 'Method', value: (l) => getPaymentMethodLabel(l.payment_method) },
              { key: 'lodgement_date', header: 'Date', sortable: true, render: (l) => formatDate(l.lodgement_date) },
              { key: 'approval_status', header: 'Status', render: (l) => <StatusBadge status={l.approval_status} /> },
              {
                key: 'actions', header: 'Actions', value: () => '',
                render: (l) => (
                  <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {(l.approval_status === 'pending' || l.approval_status === 'awaiting_approval') && can('accounts.approve_lodgement') && (
                      <>
                        <Button variant="outline" size="sm" onClick={() => handleRejectLodgement(l)} disabled={rejectMutation.isPending}>Reject</Button>
                        <Button size="sm" onClick={() => handleApproveLodgement(l)} disabled={approveMutation.isPending}>Approve</Button>
                      </>
                    )}
                  </div>
                ),
              },
            ]}
            rows={lodgements}
            rowKey={(l) => l.id}
            loading={lodgementsLoading}
            server={{ search: searchTerm, onSearch: (v) => { setSearchTerm(v); setLodgementPage(1) }, filter: lodgementStatus, onFilter: (v) => { setLodgementStatus(v); setLodgementPage(1) } }}
            searchPlaceholder="Search by number, customer or reference"
            filters={[
              { value: 'pending', label: 'Waiting for approval' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
            ]}
            exportName="lodgements"
            onRowClick={(l) => { setSelectedLodgement(l); setShowViewModal(true) }}
            emptyTitle="No lodgements recorded yet"
            footer={lodgementTotalPages > 1 ? <Pagination currentPage={lodgementPage} totalPages={lodgementTotalPages} totalCount={lodgementTotalCount} pageSize={pageSize} onPageChange={setLodgementPage} /> : undefined}
          />
        )}

        {/* Create Lodgement Modal */}
        {showAddModal && selectedPRF && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-4 border-b">
                <div>
                  <h2 className="text-lg font-semibold">Create Payment Lodgement</h2>
                  <p className="text-sm text-gray-600">PRF: {selectedPRF.prf_number}</p>
                </div>
                <button onClick={() => { setShowAddModal(false); resetForm() }}>
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>

              {/* PRF Summary */}
              <div className="p-4 bg-gray-50 border-b">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-gray-600">Invoice Total</p>
                    <p className="font-bold text-lg">{formatCurrency(Number(selectedPRF.estimated_total || 0))}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Already Paid</p>
                    <p className="font-medium text-green-600">{formatCurrency(selectedPRF.total_lodged || 0)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-gray-600">Outstanding Balance</p>
                    <p className={`font-bold text-xl ${(selectedPRF.outstanding_balance || 0) > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {formatCurrency(selectedPRF.outstanding_balance || 0)}
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Amount Lodged *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 ${formErrors.amount_lodged ? 'border-red-500' : 'border-gray-300'}`}
                      value={formData.amount_lodged || ''}
                      onChange={(e) => setFormData({ ...formData, amount_lodged: parseFloat(e.target.value) || 0 })}
                    />
                    {formErrors.amount_lodged && <p className="text-red-500 text-xs mt-1">{formErrors.amount_lodged}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
                    <input
                      type="date"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 ${formErrors.lodgement_date ? 'border-red-500' : 'border-gray-300'}`}
                      value={formData.lodgement_date}
                      onChange={(e) => setFormData({ ...formData, lodgement_date: e.target.value })}
                    />
                    {formErrors.lodgement_date && <p className="text-red-500 text-xs mt-1">{formErrors.lodgement_date}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method</label>
                  <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    value={formData.payment_method}
                    onChange={(e) => setFormData({ ...formData, payment_method: e.target.value })}
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="pos">POS</option>
                    <option value="mobile_money">Mobile Money</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.bank_name || ''}
                      onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Account Number</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.account_number || ''}
                      onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Deposit Slip #</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.deposit_slip_number || ''}
                      onChange={(e) => setFormData({ ...formData, deposit_slip_number: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Reference #</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.reference_number || ''}
                      onChange={(e) => setFormData({ ...formData, reference_number: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    value={formData.description || ''}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                  <textarea
                    rows={2}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    value={formData.notes || ''}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4">
                  <Button type="button" variant="outline" onClick={() => { setShowAddModal(false); resetForm() }}>
                    Cancel
                  </Button>
                  <Button type="submit" className="mofad-btn-primary" disabled={createMutation.isPending}>
                    {createMutation.isPending ? 'Creating...' : 'Create Lodgement'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* View PRF Details Modal */}
        {showViewModal && selectedPRF && activeTab === 'prfs' && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-4 border-b">
                <h2 className="text-lg font-semibold">PRF Payment Details</h2>
                <button onClick={() => { setShowViewModal(false); setSelectedPRF(null) }}>
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>
              <div className="p-4 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                    <FileText className="w-6 h-6 text-blue-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg">{selectedPRF.prf_number}</h3>
                    <p className="text-gray-600">{selectedPRF.title}</p>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${getPaymentStatusBadge(selectedPRF.payment_status!)}`}>
                    {getPaymentStatusLabel(selectedPRF.payment_status!)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                  <div>
                    <p className="text-sm text-gray-600">Invoice Total</p>
                    <p className="font-bold text-xl text-gray-900">{formatCurrency(Number(selectedPRF.estimated_total || 0))}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Total Paid</p>
                    <p className="font-bold text-xl text-green-600">{formatCurrency(selectedPRF.total_lodged || 0)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm text-gray-600">Outstanding Balance</p>
                    <p className={`font-bold text-2xl ${(selectedPRF.outstanding_balance || 0) > 0 ? 'text-red-600' : (selectedPRF.outstanding_balance || 0) < 0 ? 'text-blue-600' : 'text-green-600'}`}>
                      {formatCurrency(selectedPRF.outstanding_balance || 0)}
                      {(selectedPRF.outstanding_balance || 0) < 0 && <span className="text-sm font-normal"> (Overpaid)</span>}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Customer</p>
                    <p className="font-medium">{selectedPRF.customer_name || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Created</p>
                    <p className="font-medium">{formatDateTime(selectedPRF.created_at)}</p>
                  </div>
                </div>

                {selectedPRF.description && (
                  <div className="pt-4 border-t">
                    <p className="text-sm text-gray-600 mb-1">Description</p>
                    <p className="text-gray-900">{selectedPRF.description}</p>
                  </div>
                )}

                {/* Payment History */}
                {selectedPRF.lodgements && selectedPRF.lodgements.length > 0 && (
                  <div className="pt-4 border-t">
                    <h4 className="font-semibold mb-3">Payment History</h4>
                    <div className="space-y-2">
                      {selectedPRF.lodgements.map((lodgement: LodgementSummary) => (
                        <div key={lodgement.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                          <div>
                            <p className="font-medium text-sm">{lodgement.lodgement_number}</p>
                            <p className="text-xs text-gray-600">{formatDate(lodgement.lodgement_date)} • {getPaymentMethodLabel(lodgement.payment_method)}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-green-600">{formatCurrency(lodgement.amount_lodged)}</p>
                            <span className={`text-xs px-2 py-0.5 rounded-full ${lodgement.approval_status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                              {lodgement.approval_status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-4">
                  {selectedPRF.payment_status !== 'paid' && can('accounts.add_lodgement') && (
                    <Button
                      className="mofad-btn-primary"
                      onClick={() => {
                        setShowViewModal(false)
                        handleCreateLodgement(selectedPRF)
                      }}
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Create Payment
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => { setShowViewModal(false); setSelectedPRF(null) }}>
                    Close
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* View Lodgement Details Modal */}
        {showViewModal && selectedLodgement && activeTab === 'lodgements' && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-4 border-b">
                <h2 className="text-lg font-semibold">Lodgement Details</h2>
                <button onClick={() => { setShowViewModal(false); setSelectedLodgement(null) }}>
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>
              <div className="p-4 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                    <ArrowDownLeft className="w-6 h-6 text-green-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg">{selectedLodgement.lodgement_number}</h3>
                    <p className="text-gray-600">PRF: {selectedLodgement.prf_number || 'N/A'}</p>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                    selectedLodgement.approval_status === 'approved' ? 'bg-green-100 text-green-800' :
                    selectedLodgement.approval_status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-red-100 text-red-800'
                  }`}>
                    {selectedLodgement.approval_status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4">
                  <div>
                    <p className="text-sm text-gray-600">Amount Lodged</p>
                    <p className="font-bold text-green-600 text-lg">{formatCurrency(selectedLodgement.amount_lodged)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Expected Amount</p>
                    <p className="font-medium">{formatCurrency(selectedLodgement.expected_amount)}</p>
                  </div>
                  {selectedLodgement.variance !== 0 && (
                    <div className="col-span-2">
                      <p className="text-sm text-gray-600">Variance</p>
                      <p className={`font-medium ${selectedLodgement.variance < 0 ? 'text-red-600' : 'text-blue-600'}`}>
                        {formatCurrency(selectedLodgement.variance)}
                      </p>
                    </div>
                  )}
                  <div>
                    <p className="text-sm text-gray-600">Payment Method</p>
                    <p className="font-medium">{getPaymentMethodLabel(selectedLodgement.payment_method)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Date</p>
                    <p className="font-medium">{formatDate(selectedLodgement.lodgement_date)}</p>
                  </div>
                  {selectedLodgement.bank_name && (
                    <div>
                      <p className="text-sm text-gray-600">Bank</p>
                      <p className="font-medium">{selectedLodgement.bank_name}</p>
                    </div>
                  )}
                  {selectedLodgement.deposit_slip_number && (
                    <div>
                      <p className="text-sm text-gray-600">Deposit Slip #</p>
                      <p className="font-medium">{selectedLodgement.deposit_slip_number}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-sm text-gray-600">Lodged By</p>
                    <p className="font-medium">{selectedLodgement.lodged_by_name || 'Unknown'}</p>
                  </div>
                  {selectedLodgement.approved_by_name && (
                    <div>
                      <p className="text-sm text-gray-600">Approved By</p>
                      <p className="font-medium">{selectedLodgement.approved_by_name}</p>
                    </div>
                  )}
                </div>

                {selectedLodgement.description && (
                  <div className="pt-4 border-t">
                    <p className="text-sm text-gray-600">Description</p>
                    <p className="font-medium">{selectedLodgement.description}</p>
                  </div>
                )}

                {selectedLodgement.rejection_reason && (
                  <div className="pt-4 border-t">
                    <p className="text-sm text-gray-600">Rejection Reason</p>
                    <p className="font-medium text-red-600">{selectedLodgement.rejection_reason}</p>
                  </div>
                )}

                <div className="flex justify-between items-center gap-2 pt-4 border-t">
                  {(selectedLodgement.approval_status === 'pending' || selectedLodgement.approval_status === 'awaiting_approval') && can('accounts.approve_lodgement') ? (
                    <div className="flex gap-2">
                      <Button
                        className="bg-green-600 hover:bg-green-700 text-white"
                        onClick={() => handleApproveLodgement(selectedLodgement)}
                        disabled={approveMutation.isPending}
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        {approveMutation.isPending ? 'Approving...' : 'Approve'}
                      </Button>
                      <Button
                        className="bg-red-600 hover:bg-red-700 text-white"
                        onClick={() => handleRejectLodgement(selectedLodgement)}
                        disabled={rejectMutation.isPending}
                      >
                        <XCircle className="h-4 w-4 mr-2" />
                        {rejectMutation.isPending ? 'Rejecting...' : 'Reject'}
                      </Button>
                    </div>
                  ) : (
                    <div></div>
                  )}
                  <Button variant="outline" onClick={() => { setShowViewModal(false); setSelectedLodgement(null) }}>
                    Close
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}

export default LodgementsPage
