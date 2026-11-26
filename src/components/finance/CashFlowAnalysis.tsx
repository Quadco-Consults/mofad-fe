'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceLine,
} from 'recharts'
import {
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Loader2,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { financeApi, pctChange, type ReportPeriod } from '@/lib/api/finance'
import { formatCompactNumber, formatCurrency } from '@/lib/utils'

const RANGES: { value: ReportPeriod; label: string; previous?: ReportPeriod }[] = [
  { value: 'monthly', label: 'This month', previous: 'last_month' },
  { value: 'quarterly', label: 'This quarter', previous: 'last_quarter' },
  { value: 'last_90_days', label: 'Last 90 days' },
  { value: 'ytd', label: 'Year to date' },
]

const REFERENCE_LABELS: Record<string, string> = {
  customer_payment: 'Customer payments',
  supplier_payment: 'Supplier payments',
  expense_payment: 'Expense payments',
  loan_payment: 'Loan payments',
  other: 'Other',
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-3 border border-gray-200 rounded-lg shadow-lg">
        <p className="font-semibold text-gray-900 mb-1">{label}</p>
        {payload.map((entry: any, index: number) => (
          <p key={index} className="text-sm" style={{ color: entry.color }}>
            {entry.name}: {formatCurrency(entry.value)}
          </p>
        ))}
      </div>
    )
  }
  return null
}

function Change({ value }: { value: number | null }) {
  if (value == null) return null
  const up = value >= 0
  return (
    <span className={`flex items-center text-xs font-medium ${up ? 'text-green-600' : 'text-red-600'}`}>
      {up ? <TrendingUp className="h-3 w-3 mr-1" /> : <TrendingDown className="h-3 w-3 mr-1" />}
      {Math.abs(value).toFixed(1)}%
    </span>
  )
}

/** Cash flow from recorded payments (incoming vs outgoing), with the cash & bank balance. */
export function CashFlowAnalysis() {
  const [range, setRange] = useState<ReportPeriod>('ytd')
  const previous = RANGES.find((r) => r.value === range)?.previous

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['finance', 'cash-flow', range],
    queryFn: () => financeApi.cashFlow({ period: range }),
  })
  const { data: prev } = useQuery({
    queryKey: ['finance', 'cash-flow', previous],
    queryFn: () => financeApi.cashFlow({ period: previous }),
    enabled: !!previous,
  })

  const series = useMemo(() => {
    let running = 0
    return (data?.monthly ?? []).map((m) => {
      running += m.net
      return { ...m, cumulative: running }
    })
  }, [data])

  const outflowsByPurpose = (data?.by_reference ?? []).filter((r) => r.payment_type === 'outgoing')
  const inflowsBySource = (data?.by_reference ?? []).filter((r) => r.payment_type === 'incoming')
  const negativeMonths = series.filter((m) => m.net < 0)

  const metrics = data
    ? [
        {
          title: 'Cash & Bank Balance',
          value: data.cash_balance,
          change: null,
          icon: Wallet,
          color: 'bg-green-100 text-green-600',
          description: `Current balance across ${data.cash_account_count} cash & bank account${data.cash_account_count === 1 ? '' : 's'}`,
        },
        {
          title: 'Cash Inflow',
          value: data.cash_inflows.total,
          change: prev ? pctChange(data.cash_inflows.total, prev.cash_inflows.total) : null,
          icon: ArrowUpRight,
          color: 'bg-blue-100 text-blue-600',
          description: `${data.cash_inflows.count} incoming payment${data.cash_inflows.count === 1 ? '' : 's'}`,
        },
        {
          title: 'Cash Outflow',
          value: data.cash_outflows.total,
          change: prev ? pctChange(data.cash_outflows.total, prev.cash_outflows.total) : null,
          icon: ArrowDownRight,
          color: 'bg-red-100 text-red-600',
          description: `${data.cash_outflows.count} outgoing payment${data.cash_outflows.count === 1 ? '' : 's'}`,
        },
        {
          title: 'Net Cash Flow',
          value: data.net_cash_flow,
          change: prev ? pctChange(data.net_cash_flow, prev.net_cash_flow) : null,
          icon: Activity,
          color: data.net_cash_flow >= 0 ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600',
          description: 'Inflow less outflow for the period',
        },
      ]
    : []

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader>
        <CardTitle className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-600" />
            Cash Flow Analysis
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {RANGES.map((r) => (
              <Button
                key={r.value}
                variant={range === r.value ? 'default' : 'outline'}
                size="sm"
                onClick={() => setRange(r.value)}
              >
                {r.label}
              </Button>
            ))}
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading cash flow...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 p-4 rounded-lg bg-red-50 text-red-700 text-sm">
            <AlertTriangle className="h-4 w-4" /> {(error as any)?.message || 'Failed to load cash flow'}
          </div>
        ) : data ? (
          <>
            {/* Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {metrics.map((metric) => (
                <div key={metric.title} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <div className={`p-2 rounded-lg ${metric.color}`}>
                      <metric.icon className="h-4 w-4" />
                    </div>
                    <Change value={metric.change} />
                  </div>
                  <h3 className="text-sm font-medium text-gray-600 mb-1 flex items-center gap-1">
                    {metric.title} <StatHint />
                  </h3>
                  <p className="text-xl font-bold text-gray-900 mb-1"><StatValue value={metric.value} /></p>
                  <p className="text-xs text-gray-500">{metric.description}</p>
                </div>
              ))}
            </div>
            {previous && prev && (
              <p className="text-xs text-gray-500 -mt-4 mb-6">Change compared with the previous {range === 'monthly' ? 'month' : 'quarter'}.</p>
            )}

            {series.length === 0 ? (
              <p className="py-12 text-center text-gray-500">No payments recorded in this period.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                  <div className="lg:col-span-2">
                    <h4 className="text-lg font-semibold mb-4">Monthly Cash Flow</h4>
                    <ResponsiveContainer width="100%" height={300}>
                      <ComposedChart data={series}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="month" stroke="#6b7280" fontSize={12} />
                        <YAxis stroke="#6b7280" fontSize={12} tickFormatter={(v) => formatCompactNumber(v, { currency: true })} />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend />
                        <Bar dataKey="inflow" name="Cash Inflow" fill="#10B981" radius={[2, 2, 0, 0]} />
                        <Bar dataKey="outflow" name="Cash Outflow" fill="#EF4444" radius={[2, 2, 0, 0]} />
                        <Line type="monotone" dataKey="net" name="Net Cash Flow" stroke="#3B82F6" strokeWidth={3} dot={{ r: 4 }} />
                        <Line type="monotone" dataKey="cumulative" name="Cumulative Net" stroke="#8B5CF6" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                        <ReferenceLine y={0} stroke="#6b7280" strokeDasharray="2 2" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold text-gray-700 mb-2">Inflows by source</h4>
                      {inflowsBySource.length === 0 ? (
                        <p className="text-sm text-gray-500">None</p>
                      ) : (
                        <ul className="space-y-1 text-sm">
                          {inflowsBySource.map((r) => (
                            <li key={r.reference_type} className="flex justify-between gap-2">
                              <span className="text-gray-600">{REFERENCE_LABELS[r.reference_type] || r.reference_type}</span>
                              <span className="font-medium">{formatCurrency(r.total)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-gray-700 mb-2">Outflows by purpose</h4>
                      {outflowsByPurpose.length === 0 ? (
                        <p className="text-sm text-gray-500">None</p>
                      ) : (
                        <ul className="space-y-1 text-sm">
                          {outflowsByPurpose.map((r) => (
                            <li key={r.reference_type} className="flex justify-between gap-2">
                              <span className="text-gray-600">{REFERENCE_LABELS[r.reference_type] || r.reference_type}</span>
                              <span className="font-medium">{formatCurrency(r.total)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {negativeMonths.length > 0 && (
                      <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg text-sm text-orange-800 flex gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                          Net outflow in {negativeMonths.map((m) => m.month).join(', ')}.
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-gray-600">
                        <th className="py-2 px-3 text-left">Month</th>
                        <th className="py-2 px-3 text-right">Inflow</th>
                        <th className="py-2 px-3 text-right">Outflow</th>
                        <th className="py-2 px-3 text-right">Net</th>
                        <th className="py-2 px-3 text-right">Cumulative</th>
                      </tr>
                    </thead>
                    <tbody>
                      {series.map((m) => (
                        <tr key={m.month_key} className="border-b">
                          <td className="py-2 px-3">{m.month}</td>
                          <td className="py-2 px-3 text-right text-green-700">{formatCurrency(m.inflow)}</td>
                          <td className="py-2 px-3 text-right text-red-700">{formatCurrency(m.outflow)}</td>
                          <td className={`py-2 px-3 text-right font-medium ${m.net < 0 ? 'text-red-600' : ''}`}>{formatCurrency(m.net)}</td>
                          <td className="py-2 px-3 text-right">{formatCurrency(m.cumulative)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <p className="mt-4 text-xs text-gray-500">
              Source: payments recorded in the system (customer receipts, supplier and expense payments); bounced and cancelled payments are excluded.
            </p>
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
