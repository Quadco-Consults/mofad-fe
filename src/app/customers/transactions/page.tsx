'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Filter, Download, Plus, Eye, Edit, Trash2, TrendingUp, CreditCard, Clock, X } from 'lucide-react'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { AppLayout } from '@/components/layout/AppLayout'
import apiClient from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import { useToast } from '@/components/ui/Toast'
import { downloadCsv, csvDateStamp } from '@/lib/exportCsv'
import { usePrompt } from '@/components/ui/ConfirmProvider'

interface LodgementFormData {
  customer: number
  prf: number
  amount_lodged: number
  lodgement_date: string
  payment_method: string
  bank_name: string
  account_number: string
  deposit_slip_number: string
  reference_number: string
  description: string
  notes: string
}

const emptyLodgementForm = (customer = 0): LodgementFormData => ({
  customer,
  prf: 0,
  amount_lodged: 0,
  lodgement_date: new Date().toISOString().split('T')[0],
  payment_method: 'bank_transfer',
  bank_name: '',
  account_number: '',
  deposit_slip_number: '',
  reference_number: '',
  description: '',
  notes: '',
})

interface CustomerLodgement {
  id: number
  lodgement_number: string
  lodgement_type: string
  entity_name: string
  customer: number
  customer_name: string
  prf: number | null
  prf_number: string | null
  prf_total: string | null
  amount_lodged: string
  expected_amount: string
  variance: string
  lodgement_date: string
  payment_method: string
  bank_name: string
  deposit_slip_number: string
  reference_number: string
  transaction_reference: string
  description: string
  approval_status: 'pending' | 'awaiting_approval' | 'approved' | 'rejected' | 'cancelled'
  lodged_by_name: string
  created_at: string
}

function CustomerTransactionsPage() {
  const router = useRouter()
  const can = useCan()
  const askFor = usePrompt()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const { data: lodgementResponse, isLoading, error } = useQuery({
    queryKey: ['customer-lodgements'],
    queryFn: () => apiClient.get('/lodgements/', { lodgement_type: 'customer' })
  })

  const lodgements = (lodgementResponse?.results || []) as CustomerLodgement[]
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [customerTypeFilter, setCustomerTypeFilter] = useState<string>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(20)
  const [showAddModal, setShowAddModal] = useState(false)
  const [formData, setFormData] = useState<LodgementFormData>(emptyLodgementForm())
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [customerSearch, setCustomerSearch] = useState('')

  // Open the modal pre-filled when arriving from a customer page (?new=1&customer=<id>)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('new') === '1' && can('accounts.add_lodgement')) {
      setFormData(emptyLodgementForm(parseInt(params.get('customer') || '0') || 0))
      setShowAddModal(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Customers for the modal (substores/lubebays excluded)
  const { data: customersData, isLoading: customersLoading } = useQuery({
    queryKey: ['customers', customerSearch, 'exclude-stations'],
    queryFn: () => apiClient.get('/customers/', {
      search: customerSearch || undefined,
      page_size: 100,
      exclude_stations: 'true',
    }),
    enabled: showAddModal,
  })
  const customerOptions: { id: number; name: string }[] = (customersData?.results || customersData?.data?.results || [])

  // If the pre-selected customer isn't in the search results, load it so the select can show it
  const { data: preselectedCustomer } = useQuery({
    queryKey: ['customer-detail', formData.customer],
    queryFn: () => apiClient.get(`/customers/${formData.customer}/`),
    enabled: showAddModal && !!formData.customer && !customerOptions.some(c => c.id === formData.customer),
  })

  // The selected customer's PRFs (optional link)
  const { data: customerPrfsData, isLoading: customerPrfsLoading } = useQuery({
    queryKey: ['customer-prfs', formData.customer, 'for-lodgement'],
    queryFn: () => apiClient.getPrfs({ client_id: formData.customer, page_size: 100 }),
    enabled: showAddModal && !!formData.customer,
  })
  const customerPrfs: { id: number; prf_number: string; estimated_total?: string | number }[] =
    (customerPrfsData?.results || customerPrfsData?.data?.results || [])

  const closeAddModal = () => {
    setShowAddModal(false)
    setFormData(emptyLodgementForm())
    setFormErrors({})
    setCustomerSearch('')
  }

  const createMutation = useMutation({
    mutationFn: (data: LodgementFormData) => apiClient.createLodgement({
      lodgement_type: 'customer',
      customer: data.customer,
      prf: data.prf || undefined,
      amount_lodged: data.amount_lodged,
      lodgement_date: data.lodgement_date,
      payment_method: data.payment_method,
      bank_name: data.bank_name || undefined,
      account_number: data.account_number || undefined,
      deposit_slip_number: data.deposit_slip_number || undefined,
      reference_number: data.reference_number || undefined,
      description: data.description || undefined,
      notes: data.notes || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-lodgements'] })
      queryClient.invalidateQueries({ queryKey: ['prfs-for-lodgement'] })
      closeAddModal()
      addToast({ type: 'success', title: 'Success', message: 'Lodgement created successfully' })
    },
    onError: (error: any) => {
      addToast({ type: 'error', title: 'Error', message: error.message || 'Failed to create lodgement' })
    },
  })

  const handleCreateLodgement = () => {
    const errors: Record<string, string> = {}
    if (!formData.customer) errors.customer = 'Customer is required'
    if (!formData.amount_lodged || formData.amount_lodged <= 0) errors.amount_lodged = 'Amount must be greater than 0'
    if (!formData.lodgement_date) errors.lodgement_date = 'Date is required'
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return
    createMutation.mutate(formData)
  }

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, typeFilter, statusFilter, customerTypeFilter])

  const paymentMethods = Array.from(new Set(lodgements.filter(l => l?.payment_method).map(l => l.payment_method)))
  const customerTypes = Array.from(new Set(lodgements.filter(l => l?.customer_name).map(l => l.customer_name)))

  const allFilteredLodgements = lodgements.filter(lodgement => {
    if (!lodgement) return false

    const matchesSearch = (lodgement.lodgement_number || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (lodgement.customer_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (lodgement.description || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (lodgement.reference_number || '').toLowerCase().includes(searchTerm.toLowerCase())

    const matchesType = typeFilter === 'all' || lodgement.payment_method === typeFilter
    const matchesStatus = statusFilter === 'all' || lodgement.approval_status === statusFilter
    const matchesCustomerType = customerTypeFilter === 'all' || lodgement.customer_name?.toLowerCase().includes(customerTypeFilter.toLowerCase())

    return matchesSearch && matchesType && matchesStatus && matchesCustomerType
  })

  // Pagination calculations
  const totalCount = allFilteredLodgements.length
  const totalPages = Math.ceil(totalCount / pageSize) || 1
  const startIndex = (currentPage - 1) * pageSize
  const filteredLodgements = allFilteredLodgements.slice(startIndex, startIndex + pageSize)

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0
    }).format(amount)
  }

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-NG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  const getStatusBadge = (status: string) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-800',
      awaiting_approval: 'bg-blue-100 text-blue-800',
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
      cancelled: 'bg-gray-100 text-gray-800'
    }
    return styles[status as keyof typeof styles] || 'bg-gray-100 text-gray-800'
  }

  const getStatusDisplay = (status: string) => {
    const displays = {
      pending: 'Pending',
      awaiting_approval: 'Awaiting Approval',
      approved: 'Approved',
      rejected: 'Rejected',
      cancelled: 'Cancelled'
    }
    return displays[status as keyof typeof displays] || status
  }

  // Calculate summary stats
  const totalLodgements = lodgements?.length || 0
  const approvedLodgements = lodgements.filter(l => l?.approval_status === 'approved').length
  const pendingLodgements = lodgements.filter(l => l?.approval_status === 'pending' || l?.approval_status === 'awaiting_approval').length
  const totalAmountLodged = lodgements.filter(l => l?.approval_status === 'approved').reduce((sum, l) => sum + (parseFloat(l?.amount_lodged || '0')), 0)

  const handleView = (lodgement: CustomerLodgement) => {
    router.push(`/customers/transactions/${lodgement.id}`)
  }

  const handleApprove = async (lodgement: CustomerLodgement) => {
    try {
      await apiClient.post(`/lodgements/${lodgement.id}/approve/`)
      // Refetch data to update UI
      window.location.reload()
    } catch (error) {
      console.error('Failed to approve lodgement:', error)
      addToast({ type: 'error', title: 'Could not approve lodgement', message: 'Failed to approve lodgement. Please try again.' })
    }
  }

  const handleReject = async (lodgement: CustomerLodgement) => {
    const reason = await askFor({ title: 'Reject lodgement', message: 'Why is this lodgement being rejected?', confirmText: 'Reject', variant: 'danger' })
    if (reason) {
      try {
        await apiClient.post(`/lodgements/${lodgement.id}/reject/`, { reason })
        // Refetch data to update UI
        window.location.reload()
      } catch (error) {
        console.error('Failed to reject lodgement:', error)
        addToast({ type: 'error', title: 'Could not reject lodgement', message: 'Failed to reject lodgement. Please try again.' })
      }
    }
  }

  if (error) {
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            <p className="text-red-500">Error loading customer lodgements. Please try again.</p>
          </div>
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Customer Lodgements</h1>
            <p className="text-gray-600">Track and approve customer deposits against PRF orders</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={allFilteredLodgements.length === 0}
              onClick={() => downloadCsv(
                `customer-lodgements-${csvDateStamp()}.csv`,
                ['Lodgement #', 'PRF #', 'Customer', 'Customer ID', 'Amount lodged', 'Payment method', 'Lodgement date', 'Created at', 'Lodged by', 'Teller/Bank ref', 'Bank', 'Status'],
                allFilteredLodgements.map((l) => [
                  l.lodgement_number, l.prf_number, l.customer_name, l.customer, l.amount_lodged, l.payment_method,
                  l.lodgement_date, l.created_at, l.lodged_by_name, l.deposit_slip_number || l.reference_number, l.bank_name, l.approval_status,
                ]),
              )}
            >
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
            {can('accounts.add_lodgement') && (
            <Button className="mofad-btn-primary" onClick={() => { setFormData(emptyLodgementForm()); setShowAddModal(true) }}>
              <Plus className="h-4 w-4 mr-2" />
              Add Lodgement
            </Button>
            )}
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="mofad-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Lodgements</p>
                <p className="text-2xl font-bold text-gray-900">{totalLodgements}</p>
              </div>
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-blue-600" />
              </div>
            </div>
          </div>

          <div className="mofad-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Approved</p>
                <p className="text-2xl font-bold text-green-600">{approvedLodgements}</p>
              </div>
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-green-600" />
              </div>
            </div>
          </div>

          <div className="mofad-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Pending Approval</p>
                <p className="text-2xl font-bold text-yellow-600">{pendingLodgements}</p>
              </div>
              <div className="w-10 h-10 bg-yellow-100 rounded-lg flex items-center justify-center">
                <Clock className="h-5 w-5 text-yellow-600" />
              </div>
            </div>
          </div>

          <div className="mofad-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 flex items-center gap-1">Total Amount Lodged <StatHint /></p>
                <p className="text-2xl font-bold text-green-600"><StatValue value={totalAmountLodged} /></p>
              </div>
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <CreditCard className="h-5 w-5 text-green-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search lodgements..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">All Payment Methods</option>
            {paymentMethods.map(method => (
              <option key={method} value={method}>
                {method.charAt(0).toUpperCase() + method.slice(1).replace('_', ' ')}
              </option>
            ))}
          </select>

          <select
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="awaiting_approval">Awaiting Approval</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            value={customerTypeFilter}
            onChange={(e) => setCustomerTypeFilter(e.target.value)}
          >
            <option value="all">All Customer Types</option>
            {customerTypes.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>

          <Button variant="outline">
            <Filter className="h-4 w-4 mr-2" />
            More Filters
          </Button>
        </div>

        {/* Transactions Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
              <p className="mt-2 text-gray-500">Loading customer lodgements...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      ID
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Customer
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Total Lodged
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Lodged By
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Teller No/Bank ref
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Confirm
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredLodgements.map((lodgement) => (
                    <tr key={lodgement.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-primary-600">{lodgement.lodgement_number}</div>
                        <div className="text-xs text-gray-400">PRF: {lodgement.prf_number || 'N/A'}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-gray-900">{lodgement.customer_name}</div>
                        <div className="text-xs text-gray-400">ID: {lodgement.customer}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-green-600">
                          {formatCurrency(parseFloat(lodgement.amount_lodged))}
                        </div>
                        <div className="text-xs text-gray-500">{lodgement.payment_method?.replace('_', ' ')}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{formatDate(lodgement.lodgement_date)}</div>
                        <div className="text-xs text-gray-500">{formatDateTime(lodgement.created_at)}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{lodgement.lodged_by_name}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{lodgement.deposit_slip_number || lodgement.reference_number}</div>
                        <div className="text-xs text-gray-500">{lodgement.bank_name}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {(lodgement.approval_status === 'pending' || lodgement.approval_status === 'awaiting_approval') && can('accounts.approve_lodgement') ? (
                          <div className="flex space-x-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleApprove(lodgement)}
                              className="text-green-600 hover:text-green-700 text-xs px-2 py-1"
                            >
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleReject(lodgement)}
                              className="text-red-600 hover:text-red-700 text-xs px-2 py-1"
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-500">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs leading-5 font-semibold rounded-full ${getStatusBadge(lodgement.approval_status || 'unknown')}`}>
                          {getStatusDisplay(lodgement.approval_status || 'unknown')}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleView(lodgement)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Pagination */}
              {totalCount > 0 && (
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalCount={totalCount}
                  pageSize={pageSize}
                  onPageChange={setCurrentPage}
                  className="border-t border-gray-200"
                />
              )}
            </div>
          )}
        </div>

        {!isLoading && filteredLodgements.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500">No lodgements found matching your criteria.</p>
          </div>
        )}

        {/* Add Lodgement Modal */}
        {showAddModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="relative bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <button
                type="button"
                onClick={closeAddModal}
                className="absolute top-4 right-4 p-1 text-gray-400 hover:text-gray-600 rounded transition-colors z-10"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
              <h3 className="text-lg font-bold mb-4 pr-8">Add New Customer Lodgement</h3>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label>
                    <input
                      type="text"
                      placeholder="Search customers..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 mb-2"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                    />
                    <select
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 ${formErrors.customer ? 'border-red-500' : 'border-gray-300'}`}
                      value={formData.customer || ''}
                      onChange={(e) => setFormData({ ...formData, customer: parseInt(e.target.value) || 0, prf: 0 })}
                    >
                      <option value="">{customersLoading ? 'Loading customers...' : 'Select Customer'}</option>
                      {preselectedCustomer && !customerOptions.some(c => c.id === formData.customer) && (
                        <option value={formData.customer}>{(preselectedCustomer as any).name}</option>
                      )}
                      {customerOptions.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    {formErrors.customer && <p className="text-red-500 text-xs mt-1">{formErrors.customer}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">PRF (optional)</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.prf || ''}
                      onChange={(e) => setFormData({ ...formData, prf: parseInt(e.target.value) || 0 })}
                      disabled={!formData.customer}
                    >
                      <option value="">
                        {!formData.customer ? 'Select a customer first' : customerPrfsLoading ? 'Loading PRFs...' : 'No PRF'}
                      </option>
                      {customerPrfs.map(prf => (
                        <option key={prf.id} value={prf.id}>
                          {prf.prf_number}{prf.estimated_total ? ` - ${formatCurrency(Number(prf.estimated_total))}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Amount Lodged *</label>
                    <input
                      type="number"
                      step="0.01"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 ${formErrors.amount_lodged ? 'border-red-500' : 'border-gray-300'}`}
                      placeholder="0.00"
                      value={formData.amount_lodged || ''}
                      onChange={(e) => setFormData({ ...formData, amount_lodged: parseFloat(e.target.value) || 0 })}
                    />
                    {formErrors.amount_lodged && <p className="text-red-500 text-xs mt-1">{formErrors.amount_lodged}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Lodgement Date *</label>
                    <input
                      type="date"
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 ${formErrors.lodgement_date ? 'border-red-500' : 'border-gray-300'}`}
                      value={formData.lodgement_date}
                      onChange={(e) => setFormData({ ...formData, lodgement_date: e.target.value })}
                    />
                    {formErrors.lodgement_date && <p className="text-red-500 text-xs mt-1">{formErrors.lodgement_date}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.payment_method}
                      onChange={(e) => setFormData({ ...formData, payment_method: e.target.value })}
                    >
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="cash">Cash</option>
                      <option value="cheque">Cheque</option>
                      <option value="pos">POS</option>
                      <option value="mobile_money">Mobile Money</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.bank_name}
                      onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Account Number</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.account_number}
                      onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Deposit Slip Number</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                      value={formData.deposit_slip_number}
                      onChange={(e) => setFormData({ ...formData, deposit_slip_number: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Reference Number</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    value={formData.reference_number}
                    onChange={(e) => setFormData({ ...formData, reference_number: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  ></textarea>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                  <textarea
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    rows={2}
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  ></textarea>
                </div>
              </div>
              <div className="flex gap-2 justify-end mt-6">
                <Button variant="outline" onClick={closeAddModal}>Cancel</Button>
                <Button className="mofad-btn-primary" onClick={handleCreateLodgement} disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create Lodgement'}
                </Button>
              </div>
            </div>
          </div>
        )}

      </div>
    </AppLayout>
  )
}

export default CustomerTransactionsPage