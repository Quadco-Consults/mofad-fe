'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Money, formatMoney } from '@/components/ui/Money'
import { useQuery } from '@tanstack/react-query'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import apiClient from '@/lib/apiClient'
import { PaymentVoucherListItem } from '@/types'
import { Plus } from 'lucide-react'
import { useCan } from '@/hooks/usePermissions'


const statusLabels = {
  draft: 'Draft',
  finance_review: 'Finance Review',
  cfo_approval: 'CFO Approval',
  md_approval: 'MD Approval',
  approved: 'Approved',
  paid: 'Paid',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}


const paymentMethodLabels = {
  bank_transfer: 'Bank Transfer',
  cheque: 'Cheque',
  cash: 'Cash',
  mobile_money: 'Mobile Money',
}


const formatDate = (dateString: string) => {
  return new Date(dateString).toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export default function PaymentVouchersPage() {
  const router = useRouter()
  const can = useCan()
  const [filterPaymentMethod, setFilterPaymentMethod] = useState<string>('all')

  // All vouchers; the table searches and filters by status on the page.
  const { data: vouchersData, isLoading, error } = useQuery({
    queryKey: ['payment-vouchers', filterPaymentMethod],
    queryFn: async () => {
      const params: any = {}
      if (filterPaymentMethod !== 'all') params.payment_method = filterPaymentMethod
      return apiClient.getPaymentVouchers(params)
    },
  })

  // Fetch statistics
  const { data: stats } = useQuery({
    queryKey: ['payment-vouchers-stats'],
    queryFn: () => apiClient.getPaymentVoucherStats(),
  })

  const vouchers: PaymentVoucherListItem[] = vouchersData?.results || vouchersData || []

  // Calculate display stats
  const displayStats = stats || {
    total: vouchers.length,
    by_status: {
      draft: vouchers.filter(v => v.status === 'draft').length,
      pending: vouchers.filter(v => ['finance_review', 'cfo_approval', 'md_approval'].includes(v.status)).length,
      approved: vouchers.filter(v => v.status === 'approved').length,
      paid: vouchers.filter(v => v.status === 'paid').length,
      rejected: vouchers.filter(v => v.status === 'rejected').length,
      cancelled: vouchers.filter(v => v.status === 'cancelled').length,
    },
    total_amount: vouchers
      .filter(v => v.status === 'paid')
      .reduce((sum, v) => sum + parseFloat(v.amount), 0),
    pending_amount: vouchers
      .filter(v => v.status === 'approved')
      .reduce((sum, v) => sum + parseFloat(v.amount), 0),
  }

  const waiting = ['finance_review', 'cfo_approval', 'md_approval']
  const cards = [
    { label: 'Waiting for approval', value: String(displayStats.by_status.pending) },
    { label: 'Approved, to pay', value: formatMoney(displayStats.pending_amount) },
    { label: 'Paid', value: formatMoney(displayStats.total_amount) },
    { label: 'All vouchers', value: String(displayStats.total) },
  ]

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Payment vouchers"
          subtitle="Payments to suppliers and others, through finance review, CFO and MD approval, then payment."
          actions={can('orders.add_paymentvoucher') ? (
            <Button onClick={() => router.push('/admin/payment-vouchers/create')}><Plus className="mr-2 h-4 w-4" /> New voucher</Button>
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

        <DataTable<PaymentVoucherListItem>
          caption="Payment vouchers"
          columns={[
            { key: 'voucher_number', header: 'Voucher', sortable: true, render: (v) => <span className="font-mono font-semibold">{v.voucher_number}</span> },
            {
              key: 'payee_name', header: 'Payee', sortable: true,
              render: (v) => (
                <div>
                  <div className="font-medium text-gray-900">{v.payee_name}</div>
                  {v.memo_number && <div className="text-xs text-gray-600">{v.memo_number}{v.memo_title ? ` · ${v.memo_title}` : ''}</div>}
                </div>
              ),
            },
            { key: 'amount', header: 'Amount', align: 'right', sortable: true, value: (v) => Number(v.amount) || 0, render: (v) => <Money value={v.amount} className="font-semibold" /> },
            { key: 'payment_method', header: 'Method', value: (v) => paymentMethodLabels[v.payment_method as keyof typeof paymentMethodLabels] || v.payment_method },
            { key: 'status', header: 'Status', value: (v) => statusLabels[v.status as keyof typeof statusLabels] || v.status, render: (v) => <StatusBadge status={v.status} label={statusLabels[v.status as keyof typeof statusLabels]} /> },
            {
              key: 'created_at', header: 'Raised', sortable: true,
              render: (v) => (
                <div>
                  <div>{formatDate(v.created_at)}</div>
                  {v.created_by_name && <div className="text-xs text-gray-600">{v.created_by_name}</div>}
                </div>
              ),
            },
          ]}
          rows={vouchers}
          rowKey={(v) => v.id}
          loading={isLoading}
          error={error ? ((error as any)?.message || 'Could not load payment vouchers.') : null}
          searchText={(v) => `${v.voucher_number} ${v.payee_name} ${v.memo_number || ''} ${v.memo_title || ''}`}
          searchPlaceholder="Search voucher, payee or memo"
          filters={[
            { value: 'draft', label: 'Drafts', test: (v) => v.status === 'draft' },
            { value: 'waiting', label: 'Waiting for approval', test: (v) => waiting.includes(v.status) },
            { value: 'approved', label: 'To pay', test: (v) => v.status === 'approved' },
            { value: 'paid', label: 'Paid', test: (v) => v.status === 'paid' },
            { value: 'stopped', label: 'Rejected', test: (v) => ['rejected', 'cancelled'].includes(v.status) },
          ]}
          toolbar={
            <select aria-label="Payment method" value={filterPaymentMethod} onChange={(e) => setFilterPaymentMethod(e.target.value)}
              className="h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm">
              <option value="all">All methods</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="cheque">Cheque</option>
              <option value="cash">Cash</option>
              <option value="mobile_money">Mobile money</option>
            </select>
          }
          exportName="payment-vouchers"
          onRowClick={(v) => router.push(`/admin/payment-vouchers/${v.id}`)}
          emptyTitle="No payment vouchers yet"
        />
      </div>
    </AppLayout>
  )
}
