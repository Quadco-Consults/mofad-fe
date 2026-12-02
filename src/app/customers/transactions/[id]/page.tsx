'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CreditCard, User, Calendar, DollarSign, FileText } from 'lucide-react'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { Button } from '@/components/ui/Button'
import { AppLayout } from '@/components/layout/AppLayout'
import apiClient from '@/lib/apiClient'

interface CustomerLodgement {
  id: number
  lodgement_number: string
  lodgement_type: string
  customer: number | null
  customer_name: string | null
  prf: number | null
  prf_number: string | null
  expected_amount: string | number
  amount_lodged: string | number
  variance: string | number
  lodgement_date: string
  payment_method: string
  bank_name: string | null
  account_number: string | null
  deposit_slip_number: string | null
  reference_number: string | null
  transaction_reference: string | null
  description: string | null
  notes: string | null
  variance_reason: string | null
  approval_status: 'pending' | 'awaiting_approval' | 'approved' | 'rejected' | 'cancelled'
  rejection_reason: string | null
  lodged_by_name: string | null
  approved_by_name: string | null
  rejected_by_name: string | null
  created_at: string
  approved_at: string | null
  rejected_at: string | null
}

export default function CustomerLodgementViewPage() {
  const params = useParams()
  const router = useRouter()
  const lodgementId = params?.id as string

  const { data: lodgement, isLoading, error } = useQuery({
    queryKey: ['customer-lodgement', lodgementId],
    queryFn: () => apiClient.getLodgementById(lodgementId) as Promise<CustomerLodgement>,
    enabled: !!lodgementId,
  })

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
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'long'
    })
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  const getStatusBadge = (status: string) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
      awaiting_approval: 'bg-blue-100 text-blue-800 border-blue-200',
      approved: 'bg-green-100 text-green-800 border-green-200',
      rejected: 'bg-red-100 text-red-800 border-red-200',
      cancelled: 'bg-gray-100 text-gray-800 border-gray-200'
    }
    return styles[status as keyof typeof styles] || 'bg-gray-100 text-gray-800 border-gray-200'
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

  const formatPaymentMethod = (method: string) =>
    method ? method.charAt(0).toUpperCase() + method.slice(1).replace(/_/g, ' ') : '-'

  if (error) {
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            <p className="text-red-500">Error loading lodgement details. Please try again.</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => router.push('/customers/transactions')}
            >
              Back to Lodgements
            </Button>
          </div>
        </div>
      </AppLayout>
    )
  }

  if (isLoading) {
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            <p className="mt-2 text-gray-500">Loading lodgement details...</p>
          </div>
        </div>
      </AppLayout>
    )
  }

  if (!lodgement) {
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            <p className="text-gray-500">Lodgement not found.</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => router.push('/customers/transactions')}
            >
              Back to Lodgements
            </Button>
          </div>
        </div>
      </AppLayout>
    )
  }

  const amountLodged = parseFloat(String(lodgement.amount_lodged || 0))
  const expectedAmount = parseFloat(String(lodgement.expected_amount || 0))
  const variance = parseFloat(String(lodgement.variance || 0))

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              onClick={() => router.push('/customers/transactions')}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Lodgements
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Lodgement Details</h1>
              <p className="text-gray-600">View complete customer lodgement information</p>
            </div>
          </div>
        </div>

        {/* Lodgement Overview Card */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-lg flex items-center justify-center bg-green-100 text-green-800">
                  <CreditCard className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">{lodgement.lodgement_number}</h2>
                  <p className="text-gray-600">{lodgement.description || 'Customer lodgement'}</p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-green-600">
                  {formatCurrency(amountLodged)}
                </div>
                <span className={`inline-flex px-3 py-1 text-sm leading-5 font-semibold rounded-full border ${getStatusBadge(lodgement.approval_status || 'unknown')}`}>
                  {getStatusDisplay(lodgement.approval_status || 'unknown')}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 p-6">
            {/* Customer Information */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-gray-600">
                <User className="h-4 w-4" />
                <span className="text-sm font-medium">Customer</span>
              </div>
              <div>
                <p className="font-semibold text-gray-900">{lodgement.customer_name || '-'}</p>
                {lodgement.customer && <p className="text-xs text-gray-400">ID: {lodgement.customer}</p>}
              </div>
            </div>

            {/* Date */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-gray-600">
                <Calendar className="h-4 w-4" />
                <span className="text-sm font-medium">Lodgement Date</span>
              </div>
              <div>
                <p className="font-semibold text-gray-900">{formatDate(lodgement.lodgement_date)}</p>
                <p className="text-sm text-gray-600">by {lodgement.lodged_by_name || '-'}</p>
              </div>
            </div>

            {/* Payment Method */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-gray-600">
                <CreditCard className="h-4 w-4" />
                <span className="text-sm font-medium">Payment Method</span>
              </div>
              <div>
                <p className="font-semibold text-gray-900">{formatPaymentMethod(lodgement.payment_method)}</p>
                <p className="text-sm text-gray-600">{lodgement.bank_name || ''}</p>
              </div>
            </div>

            {/* PRF */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-gray-600">
                <FileText className="h-4 w-4" />
                <span className="text-sm font-medium">PRF</span>
              </div>
              <div>
                <p className="font-semibold text-gray-900">{lodgement.prf_number || 'N/A'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Financial Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <DollarSign className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600 flex items-center gap-1">Amount Lodged <StatHint /></p>
                <p className="text-xl font-bold text-green-600">
                  <StatValue value={amountLodged} />
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <DollarSign className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600 flex items-center gap-1">Expected Amount <StatHint /></p>
                <p className="text-xl font-bold text-gray-900">
                  <StatValue value={expectedAmount} />
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${variance >= 0 ? 'bg-green-100' : 'bg-red-100'}`}>
                <DollarSign className={`h-5 w-5 ${variance >= 0 ? 'text-green-600' : 'text-red-600'}`} />
              </div>
              <div>
                <p className="text-sm text-gray-600 flex items-center gap-1">Variance <StatHint /></p>
                <p className={`text-xl font-bold ${variance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  <StatValue value={variance} />
                </p>
                {lodgement.variance_reason && (
                  <p className="text-xs text-gray-500">{lodgement.variance_reason}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Additional Details */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">Additional Information</h3>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bank</label>
                <p className="text-gray-900">
                  {lodgement.bank_name || '-'}{lodgement.account_number ? ` (${lodgement.account_number})` : ''}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Deposit Slip / Teller No</label>
                <p className="text-gray-900 font-mono">{lodgement.deposit_slip_number || '-'}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Reference Number</label>
                <p className="text-gray-900 font-mono">{lodgement.reference_number || '-'}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Transaction Reference</label>
                <p className="text-gray-900 font-mono">{lodgement.transaction_reference || '-'}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Lodged By</label>
                <p className="text-gray-900">{lodgement.lodged_by_name || '-'}</p>
                <p className="text-xs text-gray-500">{formatDateTime(lodgement.created_at)}</p>
              </div>
              <div>
                {lodgement.approval_status === 'rejected' ? (
                  <>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Rejected By</label>
                    <p className="text-gray-900">{lodgement.rejected_by_name || '-'}</p>
                    {lodgement.rejected_at && <p className="text-xs text-gray-500">{formatDateTime(lodgement.rejected_at)}</p>}
                    {lodgement.rejection_reason && <p className="text-sm text-red-600 mt-1">{lodgement.rejection_reason}</p>}
                  </>
                ) : (
                  <>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Approved By</label>
                    <p className="text-gray-900">{lodgement.approved_by_name || '-'}</p>
                    {lodgement.approved_at && <p className="text-xs text-gray-500">{formatDateTime(lodgement.approved_at)}</p>}
                  </>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <p className="text-gray-900">{lodgement.description || '-'}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <p className="text-gray-900">{lodgement.notes || 'No additional notes'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
