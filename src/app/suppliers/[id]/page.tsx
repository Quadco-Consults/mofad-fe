'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { AppLayout } from '@/components/layout/AppLayout'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import api from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import {
  ArrowLeft,
  Building,
  Phone,
  Mail,
  MapPin,
  Edit,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Calculator,
  CreditCard,
  Package,
  FileText,
  CheckCircle,
  AlertTriangle,
  Clock,
  Download,
  Printer,
  Loader2,
  Eye,
  X,
  Save
} from 'lucide-react'
import { downloadCsv, csvDateStamp } from '@/lib/exportCsv'
import { useToast } from '@/components/ui/Toast'

// Must match Supplier.PAYMENT_TERMS_CHOICES on the backend
const PAYMENT_TERMS_OPTIONS = ['Net 30', 'Net 60', 'Net 90', 'Cash on Delivery', 'Advance Payment']

interface SupplierEditForm {
  name: string
  contact_person: string
  email: string
  phone: string
  address: string
  tax_id: string
  payment_terms: string
  credit_limit: number | null
}

interface Supplier {
  id: number
  name: string
  contact_person?: string
  email?: string
  phone?: string
  address?: string
  tax_id?: string
  supplier_type?: string
  payment_terms?: string
  credit_limit?: number
  status: string
  current_balance: number
  total_value_ytd: number
  total_orders_ytd: number
  rating: number
  products_supplied?: string[]
  bank_account?: string
  notes?: string
  created_at: string
  updated_at: string
  created_by?: number
  updated_by?: number
}

export default function SupplierDetailPage() {
  const { addToast } = useToast()
  const params = useParams()
  const router = useRouter()
  const can = useCan()
  const supplierId = params.id as string
  const [activeTab, setActiveTab] = useState<'overview' | 'orders' | 'payments'>('overview')
  const queryClient = useQueryClient()
  const [showEditModal, setShowEditModal] = useState(false)
  const [editForm, setEditForm] = useState<SupplierEditForm>({
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    address: '',
    tax_id: '',
    payment_terms: 'Net 30',
    credit_limit: null,
  })

  // Fetch supplier from API
  const { data: supplier, isLoading: supplierLoading } = useQuery({
    queryKey: ['supplier', supplierId],
    queryFn: () => api.getSupplierById(supplierId),
    enabled: !!supplierId
  })

  // Fetch PROs for this supplier
  const { data: prosData, isLoading: prosLoading } = useQuery({
    queryKey: ['supplier-pros', supplierId, supplier?.name],
    queryFn: () => api.getPros({ search: supplier?.name, page_size: 100 }),
    enabled: !!supplier?.name
  })

  const pros = prosData?.results || []

  // Fetch payments for this supplier
  const { data: paymentsData, isLoading: paymentsLoading } = useQuery({
    queryKey: ['supplier-payments', supplierId, supplier?.name],
    queryFn: () => api.getPayments({
      supplier_name: supplier?.name,
      reference_type: 'supplier_payment',
      page_size: 100
    }),
    enabled: !!supplier?.name
  })

  const payments = paymentsData?.results || []

  const updateSupplierMutation = useMutation({
    mutationFn: (data: any) => api.updateSupplier(supplierId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] })
      queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      setShowEditModal(false)
    },
    onError: (error: any) => {
      console.error('Failed to update supplier:', error)
      addToast({ type: 'error', title: 'Could not update supplier', message: error.message || 'Failed to update supplier' })
    }
  })

  const handleEditSupplier = () => {
    if (!supplier) return
    setEditForm({
      name: supplier.name,
      contact_person: supplier.contact_person || '',
      email: supplier.email || '',
      phone: supplier.phone || '',
      address: supplier.address || '',
      tax_id: supplier.tax_id || '',
      payment_terms: PAYMENT_TERMS_OPTIONS.includes(supplier.payment_terms) ? supplier.payment_terms : 'Net 30',
      credit_limit: supplier.credit_limit != null ? Number(supplier.credit_limit) : null,
    })
    setShowEditModal(true)
  }

  const handleSaveSupplier = () => {
    if (!editForm.name || !editForm.contact_person || !editForm.email || !editForm.phone) {
      addToast({ type: 'warning', title: 'Check the form', message: 'Please fill in all required fields: Name, Contact Person, Email, and Phone' })
      return
    }
    updateSupplierMutation.mutate({
      name: editForm.name,
      contact_person: editForm.contact_person,
      email: editForm.email,
      phone: editForm.phone,
      address: editForm.address || '',
      tax_id: editForm.tax_id || '',
      payment_terms: editForm.payment_terms,
      credit_limit: editForm.credit_limit || 0,
    })
  }

  const handleExport = () => {
    if (!supplier) return
    downloadCsv(
      `supplier-${supplier.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${csvDateStamp()}.csv`,
      ['Field', 'Value'],
      [
        ['Name', supplier.name],
        ['Contact Person', supplier.contact_person],
        ['Email', supplier.email],
        ['Phone', supplier.phone],
        ['Address', supplier.address],
        ['Tax ID', supplier.tax_id],
        ['Supplier Type', supplier.supplier_type],
        ['Payment Terms', supplier.payment_terms],
        ['Credit Limit', supplier.credit_limit],
        ['Current Balance', supplier.current_balance],
        ['Status', supplier.status],
        ['Total Value YTD', supplier.total_value_ytd],
        ['Total Orders YTD', supplier.total_orders_ytd],
      ],
    )
  }

  if (supplierLoading) {
    return (
      <AppLayout>
        <div className="p-6 flex items-center justify-center min-h-screen">
          <div className="text-center">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-600" />
            <p className="mt-4 text-gray-600">Loading supplier details...</p>
          </div>
        </div>
      </AppLayout>
    )
  }

  if (!supplier) {
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            <h2 className="text-2xl font-bold text-gray-900">Supplier Not Found</h2>
            <p className="text-gray-600 mt-2">The supplier you&apos;re looking for doesn&apos;t exist.</p>
            <button
              onClick={() => router.push('/suppliers')}
              className="mt-4 bg-orange-600 text-white px-4 py-2 rounded-lg hover:bg-orange-700 transition-colors"
            >
              Back to Suppliers
            </button>
          </div>
        </div>
      </AppLayout>
    )
  }

  // Calculate stats from real PRO data
  const totalOrders = pros.length
  const totalOrderValue = pros.reduce((sum: number, pro: any) => sum + (parseFloat(pro.total_amount) || 0), 0)
  const totalPaidValue = pros.reduce((sum: number, pro: any) => sum + (parseFloat(pro.received_value) || 0), 0)
  const totalOutstanding = totalOrderValue - totalPaidValue

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return <span className="px-2 py-1 text-xs rounded-full bg-green-100 text-green-800">Completed</span>
      case 'partial':
        return <span className="px-2 py-1 text-xs rounded-full bg-yellow-100 text-yellow-800">Partial</span>
      case 'pending':
        return <span className="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800">Pending</span>
      case 'cancelled':
        return <span className="px-2 py-1 text-xs rounded-full bg-red-100 text-red-800">Cancelled</span>
      default:
        return <span className="px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-800">{status}</span>
    }
  }

  const getBalanceDisplay = (balance: number) => {
    if (balance === 0) {
      return <span className="text-gray-600">Balanced</span>
    } else if (balance > 0) {
      return (
        <span className="text-red-600 flex items-center gap-1">
          <TrendingUp className="w-4 h-4" />
          They owe us {formatCurrency(balance)}
        </span>
      )
    } else {
      return (
        <span className="text-green-600 flex items-center gap-1">
          <TrendingDown className="w-4 h-4" />
          We owe them {formatCurrency(Math.abs(balance))}
        </span>
      )
    }
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/suppliers')}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-800"
            >
              <ArrowLeft className="h-5 w-5" />
              Back to Suppliers
            </button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{supplier.name}</h1>
              <p className="text-gray-600">{supplier.contact_person}</p>
            </div>
          </div>
          <div className="flex gap-3">
            <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
              <Download className="h-4 w-4" />
              Export
            </button>
            <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
              <Printer className="h-4 w-4" />
              Print
            </button>
            {can('suppliers.change_supplier') && (
            <button onClick={handleEditSupplier} className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700">
              <Edit className="h-4 w-4" />
              Edit Supplier
            </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="border-b border-gray-200">
            <nav className="flex space-x-8 px-6" aria-label="Tabs">
              {['overview', 'orders', 'payments'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab as typeof activeTab)}
                  className={`py-4 px-1 border-b-2 font-medium text-sm capitalize ${
                    activeTab === tab
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Financial Summary */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="bg-blue-50 p-4 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-blue-700">Total Orders</p>
                        <p className="text-2xl font-bold text-blue-900">{totalOrders}</p>
                      </div>
                      <Package className="h-8 w-8 text-blue-600" />
                    </div>
                  </div>
                  <div className="bg-purple-50 p-4 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-purple-700 flex items-center gap-1">Total Value <StatHint /></p>
                        <p className="text-2xl font-bold text-purple-900"><StatValue value={totalOrderValue} /></p>
                      </div>
                      <DollarSign className="h-8 w-8 text-purple-600" />
                    </div>
                  </div>
                  <div className="bg-green-50 p-4 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-green-700 flex items-center gap-1">Received Value <StatHint /></p>
                        <p className="text-2xl font-bold text-green-900"><StatValue value={totalPaidValue} /></p>
                      </div>
                      <CheckCircle className="h-8 w-8 text-green-600" />
                    </div>
                  </div>
                  <div className="bg-red-50 p-4 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-red-700 flex items-center gap-1">Pending Value <StatHint /></p>
                        <p className="text-2xl font-bold text-red-900"><StatValue value={totalOutstanding} /></p>
                      </div>
                      <Clock className="h-8 w-8 text-red-600" />
                    </div>
                  </div>
                </div>

                {/* Supplier Information */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <h3 className="font-semibold text-gray-900 mb-3">Contact Information</h3>
                    <div className="space-y-2">
                      <p className="flex items-center gap-2 text-sm">
                        <Mail className="w-4 h-4 text-gray-400" />
                        {supplier.email || 'Not provided'}
                      </p>
                      <p className="flex items-center gap-2 text-sm">
                        <Phone className="w-4 h-4 text-gray-400" />
                        {supplier.phone || 'Not provided'}
                      </p>
                      <p className="flex items-center gap-2 text-sm">
                        <MapPin className="w-4 h-4 text-gray-400" />
                        {supplier.address || 'Not provided'}
                      </p>
                    </div>
                  </div>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <h3 className="font-semibold text-gray-900 mb-3">Business Information</h3>
                    <div className="space-y-2">
                      <p className="text-sm">
                        <span className="font-medium">Tax ID:</span> {supplier.tax_id || 'Not provided'}
                      </p>
                      <p className="text-sm">
                        <span className="font-medium">Payment Terms:</span> {supplier.payment_terms || 'N/A'}
                      </p>
                      <p className="text-sm">
                        <span className="font-medium">Credit Limit:</span> {formatCurrency(supplier.credit_limit || 0)}
                      </p>
                      <p className="text-sm">
                        <span className="font-medium">Status:</span>{' '}
                        <span className={`${
                          supplier.status === 'active' ? 'text-green-600' :
                          supplier.status === 'suspended' ? 'text-yellow-600' :
                          supplier.status === 'blacklisted' ? 'text-red-600' :
                          'text-gray-600'
                        }`}>
                          {supplier.status ? supplier.status.charAt(0).toUpperCase() + supplier.status.slice(1) : 'Unknown'}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Balance Information */}
                <div className="bg-white border border-gray-200 rounded-lg p-6">
                  <h3 className="font-semibold text-gray-900 mb-4">Financial Balance</h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <Calculator className="h-8 w-8 text-gray-400" />
                        <div>
                          <p className="font-medium">Current Balance Status</p>
                          {getBalanceDisplay(supplier.current_balance || 0)}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-gray-600">Rating</p>
                        <p className="font-medium text-yellow-600">
                          {supplier.rating && typeof supplier.rating === 'number' ? `${Number(supplier.rating).toFixed(1)} / 5.0` : 'Not rated'}
                        </p>
                      </div>
                    </div>

                    {/* Credit Balance */}
                    {supplier.credit_balance && parseFloat(supplier.credit_balance) > 0 && (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                        <div className="flex items-center gap-3">
                          <DollarSign className="h-6 w-6 text-blue-600" />
                          <div>
                            <p className="text-sm font-medium text-blue-900">Available Credit Balance</p>
                            <p className="text-lg font-bold text-blue-600">
                              {formatCurrency(parseFloat(supplier.credit_balance))}
                            </p>
                            <p className="text-xs text-blue-700 mt-1">
                              Prepayments and overpayments available for future orders
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'orders' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Order History (PROs)</h3>
                  <span className="text-sm text-gray-600">{pros.length} orders</span>
                </div>
                {prosLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
                    <span className="ml-2 text-gray-600">Loading orders...</span>
                  </div>
                ) : pros.length === 0 ? (
                  <div className="text-center py-12 bg-gray-50 rounded-lg">
                    <Package className="w-12 h-12 mx-auto text-gray-400" />
                    <p className="mt-4 text-gray-600">No PROs found for this supplier</p>
                    <p className="text-sm text-gray-500 mt-2">
                      PROs with supplier &quot;{supplier.name}&quot; will appear here
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border border-gray-200 rounded-lg">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">PRO Number</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Title</th>
                          <th className="px-4 py-3 text-center text-sm font-medium text-gray-700">Items</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Created</th>
                          <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">Total Amount</th>
                          <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">Received Value</th>
                          <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">Pending Value</th>
                          <th className="px-4 py-3 text-center text-sm font-medium text-gray-700">Status</th>
                          <th className="px-4 py-3 text-center text-sm font-medium text-gray-700">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {pros.map((pro: any) => {
                          const totalAmount = parseFloat(pro.total_amount) || 0
                          const receivedValue = parseFloat(pro.received_value) || 0
                          const pendingValue = parseFloat(pro.pending_value) || 0

                          return (
                            <tr key={pro.id} className="hover:bg-gray-50">
                              <td className="px-4 py-3 text-sm font-medium text-blue-600">
                                {pro.pro_number}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-900">
                                {pro.title || 'Untitled PRO'}
                              </td>
                              <td className="px-4 py-3 text-center text-sm text-gray-600">
                                {pro.items_count || 0} items
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-600">
                                {new Date(pro.created_at).toLocaleDateString()}
                              </td>
                              <td className="px-4 py-3 text-sm font-medium text-gray-900 text-right">
                                {formatCurrency(totalAmount)}
                              </td>
                              <td className="px-4 py-3 text-sm font-medium text-green-600 text-right">
                                {formatCurrency(receivedValue)}
                              </td>
                              <td className="px-4 py-3 text-sm font-medium text-red-600 text-right">
                                {formatCurrency(pendingValue)}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span className={`px-2 py-1 text-xs rounded-full ${
                                  pro.status === 'approved' ? 'bg-green-100 text-green-800' :
                                  pro.status === 'pending_approval' ? 'bg-yellow-100 text-yellow-800' :
                                  pro.status === 'rejected' ? 'bg-red-100 text-red-800' :
                                  'bg-gray-100 text-gray-800'
                                }`}>
                                  {pro.status?.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <button
                                  onClick={() => router.push(`/orders/pro/${pro.id}`)}
                                  className="text-blue-600 hover:text-blue-800"
                                  title="View Details"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'payments' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Payment History</h3>
                  <span className="text-sm text-gray-600">{payments.length} payments</span>
                </div>
                {paymentsLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
                    <span className="ml-2 text-gray-600">Loading payments...</span>
                  </div>
                ) : payments.length === 0 ? (
                  <div className="text-center py-12 bg-gray-50 rounded-lg">
                    <CreditCard className="w-12 h-12 mx-auto text-gray-400" />
                    <p className="mt-4 text-gray-600">No payments found for this supplier</p>
                    <p className="text-sm text-gray-500 mt-2">
                      Payments made to &quot;{supplier.name}&quot; will appear here
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border border-gray-200 rounded-lg">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Payment Number</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Payment Date</th>
                          <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">Amount</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Method</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Reference</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Description</th>
                          <th className="px-4 py-3 text-center text-sm font-medium text-gray-700">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {payments.map((payment: any) => (
                          <tr key={payment.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 text-sm font-medium text-blue-600">
                              {payment.payment_number}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-600">
                              {new Date(payment.payment_date).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3 text-sm font-medium text-green-600 text-right">
                              {formatCurrency(parseFloat(payment.amount) || 0)}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900 capitalize">
                              {payment.payment_method?.replace('_', ' ') || 'N/A'}
                            </td>
                            <td className="px-4 py-3 text-sm text-blue-600">
                              {payment.reference_number || payment.transaction_reference || 'N/A'}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              {payment.description || 'No description'}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <span className={`px-2 py-1 text-xs rounded-full ${
                                payment.status === 'cleared' ? 'bg-green-100 text-green-800' :
                                payment.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                payment.status === 'bounced' ? 'bg-red-100 text-red-800' :
                                payment.status === 'cancelled' ? 'bg-gray-100 text-gray-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {payment.status?.charAt(0).toUpperCase() + payment.status?.slice(1) || 'Unknown'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Edit Supplier Modal (same fields as the suppliers list page's edit modal) */}
        {showEditModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900">Edit Supplier</h2>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Supplier Name *</label>
                    <input
                      type="text"
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                      placeholder="Company name"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Contact Person *</label>
                    <input
                      type="text"
                      value={editForm.contact_person}
                      onChange={(e) => setEditForm({ ...editForm, contact_person: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                      placeholder="Contact person name"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                      placeholder="supplier@example.com"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone *</label>
                    <input
                      type="tel"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                      placeholder="+234 xxx xxx xxxx"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                    <textarea
                      value={editForm.address}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                      rows={2}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                      placeholder="Company address"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Tax Number</label>
                    <input
                      type="text"
                      value={editForm.tax_id}
                      onChange={(e) => setEditForm({ ...editForm, tax_id: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                      placeholder="Tax identification number"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Payment Terms</label>
                    <select
                      value={editForm.payment_terms}
                      onChange={(e) => setEditForm({ ...editForm, payment_terms: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    >
                      {PAYMENT_TERMS_OPTIONS.map((term) => (
                        <option key={term} value={term}>{term}</option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Credit Limit (₦)</label>
                    <input
                      type="number"
                      value={editForm.credit_limit ?? ''}
                      onChange={(e) => setEditForm({ ...editForm, credit_limit: e.target.value ? parseFloat(e.target.value) : null })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                      placeholder="0.00"
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 p-6 border-t border-gray-200">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  disabled={updateSupplierMutation.isPending}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveSupplier}
                  disabled={updateSupplierMutation.isPending}
                  className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-lg hover:from-orange-600 hover:to-amber-600 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {updateSupplierMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Update Supplier
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
