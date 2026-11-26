'use client'

import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQuery, useQueries } from '@tanstack/react-query'
import { Calendar, ChevronRight, TrendingUp, DollarSign, Loader2 } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import apiClient from '@/lib/apiClient'
import { formatCurrency } from '@/lib/utils'
import { StatValue, StatHint } from '@/components/ui/StatValue'

interface Lubebay {
  id: number
  name: string
  code: string
}

interface LstStats {
  total: number
  confirmed: number
  pending: number
  total_value: number
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export default function LubebayMonthlyPage() {
  const params = useParams()
  const router = useRouter()
  const lubebayId = params.id as string

  const { data: lubebay, error: lubebayError } = useQuery<Lubebay>({
    queryKey: ['lubebay-month', Number(lubebayId), 'bay'],
    queryFn: () => apiClient.get(`/lubebays/${lubebayId}/`),
  })

  // The last 12 calendar months, newest first
  const now = new Date()
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return { year: d.getFullYear(), month: d.getMonth() + 1, label: `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}` }
  })

  // Confirmed revenue per month (live rows only - months before 2026 are archived and show 0)
  const statsQueries = useQueries({
    queries: months.map(({ year, month }) => ({
      queryKey: ['lubebay-month', Number(lubebayId), 'stats', year, month],
      queryFn: () =>
        apiClient.get<LstStats>('/lubebay-service-transactions/stats/', { lubebay: lubebayId, year, month }),
    })),
  })

  const statsLoading = statsQueries.some((q) => q.isLoading)
  const statsError = statsQueries.find((q) => q.error)?.error as any
  const revenueByMonth = months.map((m, i) => ({ ...m, stats: statsQueries[i]?.data, failed: !!statsQueries[i]?.error }))
  const activeMonths = revenueByMonth.filter((m) => (m.stats?.total ?? 0) > 0)
  const totalRevenue = activeMonths.reduce((s, m) => s + Number(m.stats?.total_value || 0), 0)
  const averageRevenue = activeMonths.length ? totalRevenue / activeMonths.length : 0
  const best = activeMonths.reduce<(typeof revenueByMonth)[number] | null>(
    (top, m) => (!top || Number(m.stats?.total_value || 0) > Number(top.stats?.total_value || 0) ? m : top),
    null
  )

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
            <Link href="/channels/lubebays" className="hover:text-gray-900">Lubebays</Link>
            <span>/</span>
            <span className="text-gray-900 font-medium">{lubebay?.name || '...'}</span>
            <span>/</span>
            <span className="text-gray-900 font-medium">Monthly</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{lubebay?.name || 'Lubebay'} - Monthly Performance</h1>
          {lubebayError && <p className="text-sm text-red-600 mt-1">{(lubebayError as any).message || 'Failed to load lube bay'}</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 flex items-center gap-1">Average monthly revenue <StatHint /></p>
                <p className="text-2xl font-bold text-gray-900 mt-1"><StatValue value={averageRevenue} /></p>
                <p className="text-xs text-gray-500 mt-1">Confirmed, over months with activity</p>
              </div>
              <DollarSign className="w-7 h-7 text-green-600 opacity-60" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 flex items-center gap-1">Best month <StatHint /></p>
                <p className="text-xl font-bold text-gray-900 mt-1">{best ? best.label : statsLoading ? '...' : 'No activity yet'}</p>
                {best && <p className="text-sm text-gray-600"><StatValue value={Number(best.stats?.total_value || 0)} /></p>}
              </div>
              <TrendingUp className="w-7 h-7 text-blue-600 opacity-60" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 flex items-center gap-1">Revenue, last 12 months <StatHint /></p>
                <p className="text-2xl font-bold text-gray-900 mt-1"><StatValue value={totalRevenue} /></p>
                <p className="text-xs text-gray-500 mt-1">{activeMonths.length} month(s) with transactions</p>
              </div>
              <Calendar className="w-7 h-7 text-purple-600 opacity-60" />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Select a month</CardTitle>
          </CardHeader>
          <CardContent>
            {statsError && (
              <p className="text-sm text-red-600 mb-3">{statsError.message || 'Failed to load monthly figures'}</p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {revenueByMonth.map(({ year, month, label, stats, failed }) => (
                <button
                  key={`${year}-${month}`}
                  onClick={() => router.push(`/channels/lubebays/${lubebayId}/monthly/${year}/${month}`)}
                  className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-all group text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-blue-100 transition-colors">
                      <Calendar className="w-5 h-5 text-gray-600 group-hover:text-blue-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{label}</p>
                      <p className="text-sm text-gray-500">
                        {failed ? (
                          'Figures unavailable'
                        ) : !stats ? (
                          <Loader2 className="inline w-3 h-3 animate-spin" />
                        ) : stats.total > 0 ? (
                          `${formatCurrency(Number(stats.total_value || 0))} - ${stats.total} transaction(s)`
                        ) : year < 2026 ? (
                          'In the archive'
                        ) : (
                          'No transactions'
                        )}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-blue-600" />
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  )
}
