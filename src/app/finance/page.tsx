'use client'

import Link from 'next/link'
import { useQuery, useQueryClient, useIsFetching } from '@tanstack/react-query'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { financeApi, pctChange } from '@/lib/api/finance'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import {
  TrendingUp,
  Receipt,
  CreditCard,
  Calculator,
  BarChart3,
  FileText,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Settings,
  Database,
  BookOpen,
  PiggyBank,
  Loader2,
  AlertTriangle,
} from 'lucide-react'
import { FinancialCharts } from '@/components/finance/FinancialCharts'
import { AccountsReceivable } from '@/components/finance/AccountsReceivable'
import { AccountsPayable } from '@/components/finance/AccountsPayable'
import { CashFlowAnalysis } from '@/components/finance/CashFlowAnalysis'

type Color = 'blue' | 'green' | 'red' | 'orange' | 'purple'

const COLORS: Record<Color, { light: string; icon: string }> = {
  blue: { light: 'bg-blue-50', icon: 'bg-blue-100 text-blue-600' },
  green: { light: 'bg-green-50', icon: 'bg-green-100 text-green-600' },
  red: { light: 'bg-red-50', icon: 'bg-red-100 text-red-600' },
  orange: { light: 'bg-orange-50', icon: 'bg-orange-100 text-orange-600' },
  purple: { light: 'bg-purple-50', icon: 'bg-purple-100 text-purple-600' },
}

interface MetricCardProps {
  title: string
  value: number | null | undefined
  format?: 'currency' | 'percent'
  change?: number | null
  /** '%' for a relative change, ' pts' for a change in percentage points. */
  changeUnit?: string
  /** For costs a rise is bad, so the arrow colour flips. */
  higherIsBetter?: boolean
  icon: any
  color: Color
  subtitle?: string
  loading?: boolean
  error?: unknown
}

function MetricCard({ title, value, format = 'currency', change, changeUnit = '%', higherIsBetter = true, icon: Icon, color, subtitle, loading, error }: MetricCardProps) {
  const scheme = COLORS[color]
  const good = change != null && (change >= 0) === higherIsBetter
  return (
    <Card className={`${scheme.light} border-0`}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div className={`p-3 rounded-xl ${scheme.icon}`}>
            <Icon className="h-6 w-6" />
          </div>
          {change != null && (
            <div className={`flex items-center ${good ? 'text-green-600' : 'text-red-600'}`} title="Change vs last month">
              {change >= 0 ? <ArrowUpRight className="h-4 w-4 mr-1" /> : <ArrowDownRight className="h-4 w-4 mr-1" />}
              <span className="text-sm font-semibold">{Math.abs(change).toFixed(1)}{changeUnit}</span>
            </div>
          )}
        </div>
        <h3 className="text-sm font-medium text-gray-600 flex items-center gap-1">
          {title}{format === 'currency' && <StatHint />}
        </h3>
        <p className="text-2xl font-bold text-gray-900 mt-1">
          {loading ? (
            <span className="inline-block h-7 w-28 bg-gray-200 rounded animate-pulse" />
          ) : error ? (
            <span className="text-sm font-medium text-red-600">Failed to load</span>
          ) : value == null ? (
            '—'
          ) : format === 'percent' ? (
            `${value.toFixed(1)}%`
          ) : (
            <StatValue value={value} />
          )}
        </p>
        {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
      </CardContent>
    </Card>
  )
}

function SageAccountCard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['finance', 'sage-account'],
    queryFn: () => financeApi.sageAccount(),
  })
  const account = data?.account
  const summary = data?.summary
  return (
    <Card className="border-0 bg-gradient-to-r from-slate-50 to-gray-50">
      <CardContent className="p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-lg bg-slate-200 text-slate-700">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">MOFAD SAGE Central Account</h3>
            <p className="text-sm text-gray-500">
              {account ? `${account.account_code} · ${account.account_name}` : 'Main operating account in the chart of accounts'}
            </p>
          </div>
        </div>
        {isLoading ? (
          <div className="flex items-center text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading...</div>
        ) : error ? (
          <p className="text-sm text-red-600">{(error as any)?.message || 'Failed to load the central account.'}</p>
        ) : !account || !summary ? (
          <p className="text-sm text-gray-500">
            No central (SAGE) account has been set up in the chart of accounts yet. Add one with a code or name containing
            &quot;SAGE&quot; in the <Link href="/finance/general-ledger" className="text-blue-600 hover:underline">General Ledger</Link>.
          </p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-gray-500 flex items-center gap-1">Balance <StatHint /></p>
              <p className="font-semibold"><StatValue value={summary.current_balance} /></p>
            </div>
            <div>
              <p className="text-gray-500 flex items-center gap-1">Total debits <StatHint /></p>
              <p className="font-semibold"><StatValue value={summary.total_debits} /></p>
            </div>
            <div>
              <p className="text-gray-500 flex items-center gap-1">Total credits <StatHint /></p>
              <p className="font-semibold"><StatValue value={summary.total_credits} /></p>
            </div>
            <div>
              <p className="text-gray-500">Transactions</p>
              <p className="font-semibold">{summary.transaction_count}</p>
              {account.updated_at && <p className="text-xs text-gray-400">Updated {formatDateTime(account.updated_at)}</p>}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function FinancePage() {
  const queryClient = useQueryClient()
  const refreshing = useIsFetching({ queryKey: ['finance'] }) > 0

  const thisMonth = useQuery({
    queryKey: ['finance', 'profit-loss', 'monthly'],
    queryFn: () => financeApi.profitLoss({ period: 'monthly' }),
  })
  const lastMonth = useQuery({
    queryKey: ['finance', 'profit-loss', 'last_month'],
    queryFn: () => financeApi.profitLoss({ period: 'last_month' }),
  })
  const accounts = useQuery({
    queryKey: ['finance', 'account-summary'],
    queryFn: () => financeApi.accountSummary(),
  })
  const ar = useQuery({ queryKey: ['finance', 'ar-aging'], queryFn: () => financeApi.arAging() })
  const ap = useQuery({ queryKey: ['finance', 'ap-aging'], queryFn: () => financeApi.apAging() })

  const cur = thisMonth.data
  const prev = lastMonth.data
  const curExpenses = cur ? cur.operating_expenses.total + cur.cost_of_goods_sold : null
  const prevExpenses = prev ? prev.operating_expenses.total + prev.cost_of_goods_sold : null

  const handleRefresh = () => queryClient.invalidateQueries({ queryKey: ['finance'] })

  const plLoading = thisMonth.isLoading
  const plError = thisMonth.error

  return (
    <AppLayout>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Financial Management</h1>
            <p className="text-gray-600">Revenue, expenses, receivables, payables and cash position from live 2026 data</p>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="self-start lg:self-auto flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Central account */}
        <SageAccountCard />

        {/* Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <MetricCard
            title="Cash & Bank"
            value={accounts.data?.cash_and_bank}
            icon={Wallet}
            color="green"
            subtitle="Current balance of cash & bank accounts"
            loading={accounts.isLoading}
            error={accounts.error}
          />
          <MetricCard
            title="Accounts Receivable"
            value={ar.data?.total_outstanding}
            icon={Receipt}
            color="blue"
            subtitle={ar.data ? `${ar.data.customer_count} customers owing` : undefined}
            loading={ar.isLoading}
            error={ar.error}
          />
          <MetricCard
            title="Accounts Payable"
            value={ap.data?.total_outstanding}
            icon={CreditCard}
            color="orange"
            subtitle={ap.data ? `${ap.data.document_count} unpaid PROs` : undefined}
            loading={ap.isLoading}
            error={ap.error}
          />
          <MetricCard
            title="Net Profit Margin"
            value={cur?.profit_margin}
            format="percent"
            change={cur && prev ? cur.profit_margin - prev.profit_margin : null}
            changeUnit=" pts"
            icon={TrendingUp}
            color="purple"
            subtitle={cur && prev ? `This month · last month ${prev.profit_margin.toFixed(1)}%` : 'This month'}
            loading={plLoading}
            error={plError}
          />
          <MetricCard
            title="Revenue"
            value={cur?.revenue.total}
            change={cur && prev ? pctChange(cur.revenue.total, prev.revenue.total) : null}
            icon={BarChart3}
            color="green"
            subtitle={prev ? `This month · last month ${formatCurrency(prev.revenue.total)}` : 'This month'}
            loading={plLoading}
            error={plError}
          />
          <MetricCard
            // Cost of sales (stock cost of products sold) plus operating expenses.
            title="Costs & Expenses"
            value={curExpenses}
            change={curExpenses != null && prevExpenses != null ? pctChange(curExpenses, prevExpenses) : null}
            higherIsBetter={false}
            icon={Calculator}
            color="red"
            subtitle={prevExpenses != null ? `This month · last month ${formatCurrency(prevExpenses)}` : 'This month'}
            loading={plLoading}
            error={plError}
          />
        </div>
        {(thisMonth.error || lastMonth.error) && (
          <p className="flex items-center gap-2 text-sm text-red-600">
            <AlertTriangle className="h-4 w-4" />
            {((thisMonth.error || lastMonth.error) as any)?.message || 'Failed to load the profit & loss figures.'}
          </p>
        )}

        {/* Financial Charts */}
        <FinancialCharts />

        {/* Cash Flow Analysis */}
        <CashFlowAnalysis />

        {/* Accounts Management */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <AccountsReceivable />
          <AccountsPayable />
        </div>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Settings className="h-5 w-5 mr-2" />
              Quick Financial Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { href: '/finance/general-ledger', label: 'Journal Entries', icon: BookOpen },
                { href: '/accounts/expenses', label: 'Expenses', icon: Calculator },
                { href: '/reports', label: 'Financial Reports', icon: FileText },
                { href: '/finance/budget', label: 'Budgets', icon: PiggyBank },
              ].map((action) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className="h-20 flex flex-col items-center justify-center rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sm font-medium text-gray-700"
                >
                  <action.icon className="h-6 w-6 mb-2" />
                  {action.label}
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  )
}
