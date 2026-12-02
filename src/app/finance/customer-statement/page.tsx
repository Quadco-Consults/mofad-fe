'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import apiClient from '@/lib/apiClient'
import { booksApi } from '@/lib/api/books'
import { formatCurrency, formatDate } from '@/lib/utils'

const AGING = [
  { key: 'current', label: 'Not yet due' },
  { key: '1_30', label: '1-30 days' },
  { key: '31_60', label: '31-60 days' },
  { key: '61_90', label: '61-90 days' },
  { key: 'over_90', label: 'Over 90 days' },
]

/** A customer's statement of account: invoices, payments, running balance and ageing. */
function StatementContent() {
  const params = useSearchParams()
  const [customer, setCustomer] = useState(params.get('customer') || '')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const { data: customersData } = useQuery({
    queryKey: ['customers', 'statement-picker'],
    queryFn: () => apiClient.get('/customers/', { page_size: 500 }),
  })
  const customers: any[] = (customersData as any)?.results ?? (customersData as any)?.data?.results ?? (Array.isArray(customersData) ? customersData : [])

  const { data, isLoading, error } = useQuery({
    queryKey: ['statement', customer, dateFrom, dateTo],
    queryFn: () => booksApi.statement({ customer, date_from: dateFrom, date_to: dateTo }),
    enabled: !!customer,
  })

  return (
    <AppLayout>
      <div className="p-6 space-y-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customer Statement</h1>
          <p className="text-sm text-gray-600">Invoices and payments for a customer, with what they owe and how long it has been due.</p>
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Customer</span>
            <select value={customer} onChange={(e) => setCustomer(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 min-w-[260px]">
              <option value="">Choose a customer...</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">From</span>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">To</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2" />
          </label>
        </div>

        {!customer ? (
          <div className="bg-white rounded-xl border p-10 text-center text-gray-500">Choose a customer to see their statement.</div>
        ) : isLoading ? (
          <div className="p-10 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
        ) : error ? (
          <div className="p-10 text-center text-red-600">{(error as any)?.message || 'Could not load the statement.'}</div>
        ) : data ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {AGING.map((a) => (
                <div key={a.key} className="bg-white rounded-lg border p-3">
                  <p className="text-xs text-gray-500">{a.label}</p>
                  <p className={`font-bold ${a.key === 'current' ? 'text-gray-900' : 'text-red-700'}`}>{formatCurrency(data.aging?.[a.key] ?? 0)}</p>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-xl border overflow-hidden">
              <div className="px-5 py-3 border-b flex justify-between text-sm">
                <span className="font-semibold">{data.customer?.name}</span>
                <span>Balance owed: <span className="font-bold">{formatCurrency(data.closing_balance)}</span></span>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-4 py-2 text-left">Date</th>
                    <th className="px-4 py-2 text-left">Reference</th>
                    <th className="px-4 py-2 text-left">Description</th>
                    <th className="px-4 py-2 text-right">Invoiced</th>
                    <th className="px-4 py-2 text-right">Paid</th>
                    <th className="px-4 py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  <tr className="bg-gray-50">
                    <td className="px-4 py-2" colSpan={5}>Opening balance</td>
                    <td className="px-4 py-2 text-right font-medium">{formatCurrency(data.opening_balance)}</td>
                  </tr>
                  {data.transactions.map((row: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2">{formatDate(row.date)}</td>
                      <td className="px-4 py-2">{row.reference}</td>
                      <td className="px-4 py-2 text-gray-600">{row.description}</td>
                      <td className="px-4 py-2 text-right">{row.debit ? formatCurrency(row.debit) : ''}</td>
                      <td className="px-4 py-2 text-right text-green-700">{row.credit ? formatCurrency(row.credit) : ''}</td>
                      <td className="px-4 py-2 text-right font-medium">{formatCurrency(row.balance)}</td>
                    </tr>
                  ))}
                  <tr className="bg-gray-50 font-semibold">
                    <td className="px-4 py-2" colSpan={5}>Closing balance (negative = customer in credit)</td>
                    <td className="px-4 py-2 text-right">{formatCurrency(data.closing_balance)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </AppLayout>
  )
}

export default function CustomerStatementPage() {
  return (
    <Suspense fallback={null}>
      <StatementContent />
    </Suspense>
  )
}
