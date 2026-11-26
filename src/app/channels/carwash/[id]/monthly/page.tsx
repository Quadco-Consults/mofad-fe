'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useQueries, useQuery } from '@tanstack/react-query'
import { AlertTriangle, Calendar, ChevronRight, DollarSign, Loader2, Receipt, TrendingUp } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import apiClient from '@/lib/apiClient'
import { formatCurrency } from '@/lib/utils'

interface CarWash {
  id: number
  name: string
  code: string
}

interface PeriodStats {
  period_transactions?: number
  period_revenue?: number
  period_expenses?: number
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

// The system's records start in January 2026; earlier history is archived.
const FIRST_MONTH = new Date(2026, 0, 1)

function monthsToShow() {
  const out: Array<{ year: number; month: number; label: string }> = []
  const now = new Date()
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    if (d < FIRST_MONTH) break
    out.push({ year: d.getFullYear(), month: d.getMonth() + 1, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` })
  }
  return out
}

export default function CarWashMonthlyPage() {
  const params = useParams()
  const carWashId = Number(params.id)
  const months = monthsToShow()

  const carWashQuery = useQuery<CarWash>({
    queryKey: ['carwash', carWashId],
    queryFn: () => apiClient.get(`/carwashes/${carWashId}/`),
    enabled: !!carWashId,
  })

  const monthStats = useQueries({
    queries: months.map(({ year, month }) => ({
      queryKey: ['carwash', carWashId, 'stats', year, month],
      queryFn: () => apiClient.get<PeriodStats>(`/carwashes/${carWashId}/stats/`, { year, month }),
      enabled: !!carWashId,
    })),
  })

  const loaded = monthStats.filter((q) => q.data)
  const statsLoading = monthStats.some((q) => q.isLoading)
  const statsError = monthStats.find((q) => q.error)?.error as { message?: string } | undefined
  const totalRevenue = loaded.reduce((s, q) => s + (Number(q.data?.period_revenue) || 0), 0)
  const totalExpenses = loaded.reduce((s, q) => s + (Number(q.data?.period_expenses) || 0), 0)
  const activeMonths = loaded.filter((q) => (Number(q.data?.period_revenue) || 0) > 0).length
  let best: { label: string; revenue: number } | null = null
  months.forEach((m, i) => {
    const revenue = Number(monthStats[i]?.data?.period_revenue) || 0
    if (revenue > 0 && (!best || revenue > best.revenue)) best = { label: m.label, revenue }
  })
  const bestMonth = best as { label: string; revenue: number } | null

  const carWash = carWashQuery.data

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <Link href="/channels/carwash" className="hover:text-gray-900">Car Washes</Link>
            <span>/</span>
            <Link href={`/channels/carwash/${carWashId}`} className="hover:text-gray-900">
              {carWash?.name || '...'}
            </Link>
            <span>/</span>
            <span className="font-medium text-gray-900">Monthly</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{carWash?.name || 'Car wash'} - Monthly Performance</h1>
          {carWashQuery.error && (
            <p className="mt-1 text-sm text-red-600">
              {(carWashQuery.error as { message?: string }).message || 'Could not load the car wash.'}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="flex items-center gap-1 text-sm font-medium text-gray-600">
                    Average monthly revenue <StatHint />
                  </p>
                  <p className="mt-1 text-2xl font-bold text-gray-900">
                    {statsLoading ? <Loader2 className="h-5 w-5 animate-spin text-gray-300" /> : (
                      <StatValue value={activeMonths ? totalRevenue / activeMonths : 0} />
                    )}
                  </p>
                  <p className="text-xs text-gray-500">over {activeMonths} month{activeMonths === 1 ? '' : 's'} with sales</p>
                </div>
                <DollarSign className="h-8 w-8 text-green-600/60" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="flex items-center gap-1 text-sm font-medium text-gray-600">Best month <StatHint /></p>
                  <p className="mt-1 text-xl font-bold text-gray-900">{bestMonth ? bestMonth.label : 'No sales yet'}</p>
                  {bestMonth && <p className="text-xs text-gray-500"><StatValue value={bestMonth.revenue} /></p>}
                </div>
                <TrendingUp className="h-8 w-8 text-blue-600/60" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="flex items-center gap-1 text-sm font-medium text-gray-600">Net (shown months) <StatHint /></p>
                  <p className={`mt-1 text-2xl font-bold ${totalRevenue - totalExpenses >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {statsLoading ? <Loader2 className="h-5 w-5 animate-spin text-gray-300" /> : (
                      <StatValue value={totalRevenue - totalExpenses} />
                    )}
                  </p>
                  <p className="text-xs text-gray-500">revenue less approved expenses</p>
                </div>
                <Receipt className="h-8 w-8 text-purple-600/60" />
              </div>
            </CardContent>
          </Card>
        </div>

        {statsError && (
          <p className="flex items-center gap-2 text-sm text-red-600">
            <AlertTriangle className="h-4 w-4" />
            {statsError.message || 'Some month figures could not be loaded.'}
          </p>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Select a month</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {months.map(({ year, month, label }, i) => {
                const s = monthStats[i]
                return (
                  <Link
                    key={`${year}-${month}`}
                    href={`/channels/carwash/${carWashId}/monthly/${year}/${month}`}
                    className="group flex items-center justify-between rounded-lg border border-gray-200 p-4 transition-all hover:border-primary-500 hover:bg-primary-50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-gray-100 p-2 group-hover:bg-primary-100">
                        <Calendar className="h-5 w-5 text-gray-600 group-hover:text-primary-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{label}</p>
                        {s?.isLoading ? (
                          <p className="text-sm text-gray-400">Loading...</p>
                        ) : s?.data ? (
                          <p className="text-sm text-gray-500">
                            {formatCurrency(Number(s.data.period_revenue) || 0)} · {s.data.period_transactions || 0} txns
                          </p>
                        ) : (
                          <p className="text-sm text-gray-400">No figures</p>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-primary-600" />
                  </Link>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  )
}
