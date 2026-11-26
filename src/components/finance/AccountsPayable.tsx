'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { CreditCard, ArrowRight, Loader2, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { financeApi } from '@/lib/api/finance'
import { formatCurrency, formatDate } from '@/lib/utils'

export const AP_BUCKET_STYLES: Record<string, string> = {
  current: 'bg-green-50 border-green-200 text-green-800',
  '1_30': 'bg-yellow-50 border-yellow-200 text-yellow-800',
  '31_60': 'bg-orange-50 border-orange-200 text-orange-800',
  '61_90': 'bg-red-50 border-red-200 text-red-700',
  over_90: 'bg-red-100 border-red-300 text-red-900',
}

/** Compact payables summary for the finance dashboard; full view at /finance/payables. */
export function AccountsPayable() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['finance', 'ap-aging'],
    queryFn: () => financeApi.apAging(),
  })

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-orange-600" />
            Accounts Payable
          </span>
          <Link href="/finance/payables" className="text-sm font-medium text-orange-600 hover:text-orange-700 flex items-center gap-1">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading payables...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 p-4 rounded-lg bg-red-50 text-red-700 text-sm">
            <AlertTriangle className="h-4 w-4" /> {(error as any)?.message || 'Failed to load payables'}
          </div>
        ) : !data || data.document_count === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">No unpaid supplier orders (PROs).</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="col-span-2 p-4 bg-orange-50 rounded-lg border border-orange-200">
                <div className="text-sm text-orange-700 font-medium flex items-center gap-1">Total outstanding <StatHint /></div>
                <div className="text-2xl font-bold text-orange-900"><StatValue value={data.total_outstanding} /></div>
                <div className="text-xs text-orange-700 mt-1">
                  {data.document_count} PRO{data.document_count === 1 ? '' : 's'} · {data.supplier_count} supplier{data.supplier_count === 1 ? '' : 's'}
                </div>
              </div>
              <div className="p-3 rounded-lg border bg-red-50 border-red-200 text-red-800">
                <div className="text-xs font-medium flex items-center gap-1">Overdue <StatHint /></div>
                <div className="text-lg font-bold"><StatValue value={data.overdue} /></div>
              </div>
              <div className="p-3 rounded-lg border bg-blue-50 border-blue-200 text-blue-800">
                <div className="text-xs font-medium flex items-center gap-1">Vouchers in progress <StatHint /></div>
                <div className="text-lg font-bold"><StatValue value={data.in_payment} /></div>
              </div>
            </div>
            <h4 className="text-sm font-semibold text-gray-700 mb-2">Due next</h4>
            <ul className="divide-y divide-gray-100">
              {data.documents.slice(0, 5).map((d) => (
                <li key={d.id} className="flex items-center justify-between py-2 text-sm gap-3">
                  <span className="min-w-0">
                    <Link href={`/orders/pro/${d.id}`} className="font-medium text-gray-800 hover:underline">{d.pro_number}</Link>
                    <span className="block text-xs text-gray-500 truncate">{d.supplier_name}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="font-semibold">{formatCurrency(d.outstanding)}</span>
                    <span className={`block text-xs ${d.days_overdue > 0 ? 'text-red-600' : 'text-gray-500'}`}>
                      {d.days_overdue > 0 ? `${d.days_overdue}d overdue` : `due ${formatDate(d.due_date)}`}
                    </span>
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
