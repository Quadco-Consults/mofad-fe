'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Receipt, ArrowRight, Loader2, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { financeApi } from '@/lib/api/finance'
import { formatCurrency } from '@/lib/utils'

export const AR_BUCKET_STYLES: Record<string, string> = {
  '0_30': 'bg-green-50 border-green-200 text-green-800',
  '31_60': 'bg-yellow-50 border-yellow-200 text-yellow-800',
  '61_90': 'bg-orange-50 border-orange-200 text-orange-800',
  over_90: 'bg-red-50 border-red-200 text-red-800',
}

/** Compact receivables summary for the finance dashboard; full view at /finance/receivables. */
export function AccountsReceivable() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['finance', 'ar-aging'],
    queryFn: () => financeApi.arAging(),
  })

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-blue-600" />
            Accounts Receivable
          </span>
          <Link href="/finance/receivables" className="text-sm font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading receivables...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 p-4 rounded-lg bg-red-50 text-red-700 text-sm">
            <AlertTriangle className="h-4 w-4" /> {(error as any)?.message || 'Failed to load receivables'}
          </div>
        ) : !data || data.customer_count === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">No customer currently owes a balance.</p>
        ) : (
          <>
            <div className="p-4 mb-4 bg-blue-50 rounded-lg border border-blue-200">
              <div className="text-sm text-blue-600 font-medium flex items-center gap-1">Total outstanding <StatHint /></div>
              <div className="text-2xl font-bold text-blue-900"><StatValue value={data.total_outstanding} /></div>
              <div className="text-xs text-blue-700 mt-1">
                {data.customer_count} customer{data.customer_count === 1 ? '' : 's'} · {data.document_count} open item{data.document_count === 1 ? '' : 's'}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              {data.buckets.map((b) => (
                <div key={b.key} className={`p-3 rounded-lg border ${AR_BUCKET_STYLES[b.key] || 'bg-gray-50 border-gray-200'}`}>
                  <div className="text-xs font-medium flex items-center gap-1">{b.label} <StatHint /></div>
                  <div className="text-lg font-bold"><StatValue value={b.amount} /></div>
                </div>
              ))}
            </div>
            <h4 className="text-sm font-semibold text-gray-700 mb-2">Largest balances</h4>
            <ul className="divide-y divide-gray-100">
              {data.customers.slice(0, 5).map((c) => (
                <li key={c.customer_id} className="flex items-center justify-between py-2 text-sm gap-3">
                  <span className="truncate text-gray-800">{c.name}</span>
                  <span className="text-right shrink-0">
                    <span className="font-semibold">{formatCurrency(c.outstanding)}</span>
                    <span className="block text-xs text-gray-500">oldest {c.oldest_days}d</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
