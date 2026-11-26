'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { TrendingUp, DollarSign, PieChart as PieChartIcon, BarChart3, Loader2, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { financeApi } from '@/lib/api/finance'
import { formatCompactNumber, formatCurrency } from '@/lib/utils'

const EXPENSE_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4']

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-3 border border-gray-200 rounded-lg shadow-lg">
        {label && <p className="font-semibold text-gray-900">{label}</p>}
        {payload.map((entry: any, index: number) => (
          <p key={index} className="text-sm" style={{ color: entry.color || entry.payload?.fill }}>
            {entry.name}: {entry.dataKey === 'margin' ? `${Number(entry.value).toFixed(1)}%` : formatCurrency(entry.value)}
          </p>
        ))}
      </div>
    )
  }
  return null
}

const axisMoney = (v: number) => formatCompactNumber(v, { currency: true })

/**
 * Year-to-date revenue, expense and profit charts from the P&L report
 * (GET /reports/profit-loss/?period=ytd). Quarters are summed client-side.
 */
export function FinancialCharts() {
  const [activeChart, setActiveChart] = useState<'revenue' | 'profitability' | 'expenses'>('revenue')

  const { data, isLoading, error } = useQuery({
    queryKey: ['finance', 'profit-loss', 'ytd'],
    queryFn: () => financeApi.profitLoss({ period: 'ytd' }),
  })

  const monthly = data?.monthly_breakdown ?? []

  const quarterly = useMemo(() => {
    const quarters: Record<string, { quarter: string; revenue: number; expenses: number; profit: number; margin: number }> = {}
    for (const m of data?.monthly_breakdown ?? []) {
      const [y, mm] = (m.month_key || '').split('-').map(Number)
      if (!y || !mm) continue
      const key = `Q${Math.ceil(mm / 3)} ${y}`
      const q = (quarters[key] ||= { quarter: key, revenue: 0, expenses: 0, profit: 0, margin: 0 })
      q.revenue += m.revenue
      q.expenses += m.expenses
      q.profit += m.profit
    }
    return Object.values(quarters).map((q) => ({ ...q, margin: q.revenue ? (q.profit / q.revenue) * 100 : 0 }))
  }, [data])

  const expenseBreakdown = useMemo(() => {
    if (!data) return []
    const ox = data.operating_expenses
    return [
      { name: 'Cost of goods sold', value: data.cost_of_goods_sold },
      { name: 'Salaries', value: ox.salaries },
      { name: 'Rent', value: ox.rent },
      { name: 'Utilities', value: ox.utilities },
      { name: 'Marketing', value: ox.marketing },
      { name: 'Other operating', value: ox.other },
      { name: 'Lube bay expenses', value: ox.lubebay ?? 0 },
    ].filter((e) => e.value > 0)
  }, [data])

  const chartTabs = [
    { id: 'revenue', label: 'Revenue & Expenses', icon: TrendingUp },
    { id: 'profitability', label: 'Quarterly Profitability', icon: DollarSign },
    { id: 'expenses', label: 'Expense Breakdown', icon: PieChartIcon },
  ] as const

  const totalExpenses = expenseBreakdown.reduce((s, e) => s + e.value, 0)
  const bestMonth = monthly.reduce<(typeof monthly)[number] | null>((best, m) => (!best || m.revenue > best.revenue ? m : best), null)

  const renderChart = () => {
    if (activeChart === 'revenue') {
      if (monthly.length === 0) return <p className="py-16 text-center text-gray-500">No revenue or expenses recorded this year.</p>
      return (
        <ResponsiveContainer width="100%" height={360}>
          <ComposedChart data={monthly}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="month" stroke="#6b7280" fontSize={12} />
            <YAxis stroke="#6b7280" fontSize={12} tickFormatter={axisMoney} />
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            <Bar dataKey="revenue" name="Revenue" fill="#3B82F6" radius={[4, 4, 0, 0]} />
            <Bar dataKey="expenses" name="Expenses" fill="#F87171" radius={[4, 4, 0, 0]} />
            <Line type="monotone" dataKey="profit" name="Net" stroke="#10B981" strokeWidth={3} dot={{ r: 4 }} />
          </ComposedChart>
        </ResponsiveContainer>
      )
    }
    if (activeChart === 'profitability') {
      if (quarterly.length === 0) return <p className="py-16 text-center text-gray-500">No data for this year yet.</p>
      return (
        <ResponsiveContainer width="100%" height={360}>
          <LineChart data={quarterly}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="quarter" stroke="#6b7280" fontSize={12} />
            <YAxis yAxisId="money" stroke="#6b7280" fontSize={12} tickFormatter={axisMoney} />
            <YAxis yAxisId="pct" orientation="right" stroke="#6b7280" fontSize={12} tickFormatter={(v) => `${v}%`} />
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            <Line yAxisId="money" type="monotone" dataKey="revenue" name="Revenue" stroke="#3B82F6" strokeWidth={3} dot={{ r: 5 }} />
            <Line yAxisId="money" type="monotone" dataKey="profit" name="Net Profit" stroke="#8B5CF6" strokeWidth={3} dot={{ r: 5 }} />
            <Line yAxisId="pct" type="monotone" dataKey="margin" name="Margin" stroke="#10B981" strokeDasharray="5 5" strokeWidth={2} dot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      )
    }
    if (expenseBreakdown.length === 0) return <p className="py-16 text-center text-gray-500">No paid expenses recorded this year.</p>
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ResponsiveContainer width="100%" height={320}>
          <PieChart>
            <Pie data={expenseBreakdown} cx="50%" cy="50%" outerRadius={110} innerRadius={55} paddingAngle={3} dataKey="value" nameKey="name">
              {expenseBreakdown.map((entry, index) => (
                <Cell key={entry.name} fill={EXPENSE_COLORS[index % EXPENSE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={expenseBreakdown} layout="vertical" margin={{ left: 24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis type="number" tickFormatter={axisMoney} fontSize={12} />
            <YAxis type="category" dataKey="name" stroke="#6b7280" fontSize={12} width={120} />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="value" name="Amount" radius={[0, 4, 4, 0]}>
              {expenseBreakdown.map((entry, index) => (
                <Cell key={entry.name} fill={EXPENSE_COLORS[index % EXPENSE_COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    )
  }

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader>
        <CardTitle className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Financial Analytics
          </span>
          <span className="text-sm font-normal text-gray-500">Year to date</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2 mb-6">
          {chartTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveChart(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeChart === tab.id ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <tab.icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading financial data...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 p-4 rounded-lg bg-red-50 text-red-700 text-sm">
            <AlertTriangle className="h-4 w-4" /> {(error as any)?.message || 'Failed to load financial data'}
          </div>
        ) : (
          <>
            <div className="w-full">{renderChart()}</div>
            {data && (
              <div className="mt-6 p-4 bg-blue-50 rounded-lg grid grid-cols-1 md:grid-cols-3 gap-3 text-sm text-blue-900">
                <p>Revenue YTD: <strong>{formatCurrency(data.revenue.total)}</strong></p>
                <p>Expenses YTD: <strong>{formatCurrency(data.operating_expenses.total + data.cost_of_goods_sold)}</strong></p>
                <p>
                  {activeChart === 'expenses' && totalExpenses > 0 && expenseBreakdown[0]
                    ? <>Largest cost: <strong>{[...expenseBreakdown].sort((a, b) => b.value - a.value)[0].name}</strong></>
                    : bestMonth
                      ? <>Best month: <strong>{bestMonth.month}</strong> ({formatCurrency(bestMonth.revenue)})</>
                      : <>Net margin: <strong>{data.profit_margin.toFixed(1)}%</strong></>}
                </p>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
