'use client'

import Link from 'next/link'
import { AlertTriangle, CheckCircle } from 'lucide-react'

import { formatCurrency } from '@/lib/utils'

/** The customer's account position for issuing a PRF, as returned by the API (`customer_credit`). */
export interface CustomerCredit {
  customer_id: number
  customer_name: string
  order_amount: number
  owed_now: number
  owed_after_issue: number
  credit_limit: number
  pays_first: boolean
  allowed: boolean
  message: string
}

/**
 * What issuing this PRF does to the customer's account: what they owe now, after the issue, and
 * their credit limit. Customers without a credit limit pay before collecting goods.
 */
export function CustomerCreditSummary({ credit }: { credit: CustomerCredit }) {
  const figures = [
    { label: 'Owes now', value: credit.owed_now },
    { label: 'This order', value: credit.order_amount },
    { label: 'Owes after issue', value: credit.owed_after_issue },
    { label: 'Credit limit', value: credit.credit_limit },
  ]

  return (
    <div className={`rounded-lg border p-4 ${credit.allowed ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <Link href={`/customers/${credit.customer_id}`} className="font-medium text-gray-900 hover:underline">
            {credit.customer_name}
          </Link>
          <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-medium ${
            credit.pays_first ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
          }`}>
            {credit.pays_first ? 'Pays first' : 'Credit customer'}
          </span>
        </div>
        {credit.allowed ? (
          <span className="flex items-center gap-1 text-sm font-medium text-green-700">
            <CheckCircle className="w-4 h-4" /> Can collect
          </span>
        ) : (
          <span className="flex items-center gap-1 text-sm font-medium text-red-700">
            <AlertTriangle className="w-4 h-4" /> Blocked
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        {figures.map((figure) => (
          <div key={figure.label}>
            <div className="text-gray-600">{figure.label}</div>
            <div className="font-semibold text-gray-900">{formatCurrency(figure.value)}</div>
          </div>
        ))}
      </div>
      {!credit.allowed && credit.message && <p className="mt-3 text-sm text-red-700">{credit.message}</p>}
    </div>
  )
}
