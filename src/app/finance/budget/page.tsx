'use client'

import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  BarChart3,
  CheckCircle,
  DollarSign,
  Edit,
  Eye,
  FileSpreadsheet,
  Loader2,
  PieChart as PieChartIcon,
  Plus,
  Search,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { StatHint, StatValue } from '@/components/ui/StatValue'
import { useToast } from '@/components/ui/Toast'
import { formatCompactNumber, formatCurrency } from '@/lib/utils'
import { budgetApi, errorMessage, type Budget, type BudgetListItem } from '@/lib/api/budget'

import { BudgetDetailDialog } from './_components/BudgetDetailDialog'
import { BudgetFormDialog } from './_components/BudgetFormDialog'
import { useCan } from '@/hooks/usePermissions'
import { BUDGET_STATUS_BADGES, PerformanceBadge, UsageBar } from './_components/badges'

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#6B7280', '#14B8A6']
const PAGE_SIZE = 10
const select =
  'px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white'

type View = 'budgets' | 'lines' | 'charts'

function useDebounced<T>(value: T, delay = 350): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}

const money = (value: unknown) => Number(value) || 0

export default function BudgetPage() {
  const queryClient = useQueryClient()
  const can = useCan()
  const { addToast } = useToast()

  const [year, setYear] = useState(new Date().getFullYear())
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [department, setDepartment] = useState('all')
  const [periodType, setPeriodType] = useState('all')
  const [performance, setPerformance] = useState('all')
  const [view, setView] = useState<View>('budgets')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebounced(search)

  const [formBudget, setFormBudget] = useState<Budget | 'new' | null>(null)
  const [viewingId, setViewingId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<BudgetListItem | null>(null)

  useEffect(() => setPage(1), [year, debouncedSearch, status, department, periodType])

  const filters = { fiscal_year: year, search: debouncedSearch, status, department, period_type: periodType }

  const { data: options } = useQuery({ queryKey: ['budget-options'], queryFn: budgetApi.options })
  const { data, isLoading, error } = useQuery({
    queryKey: ['budgets', page, filters],
    queryFn: () => budgetApi.list({ ...filters, page, size: PAGE_SIZE }),
  })
  const {
    data: overview,
    isLoading: overviewLoading,
    error: overviewError,
  } = useQuery({
    queryKey: ['budget-overview', filters],
    queryFn: () => budgetApi.overview(filters),
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['budgets'] })
    queryClient.invalidateQueries({ queryKey: ['budget-overview'] })
    queryClient.invalidateQueries({ queryKey: ['budget-vs-actual'] })
    queryClient.invalidateQueries({ queryKey: ['budget-options'] })
  }

  const deleteMutation = useMutation({
    mutationFn: (id: number) => budgetApi.remove(id),
    onSuccess: () => {
      refresh()
      addToast({ type: 'success', title: 'Budget deleted' })
      setDeleting(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Delete failed', message: errorMessage(err) })
      setDeleting(null)
    },
  })

  const openEditor = useMutation({
    mutationFn: (id: number) => budgetApi.get(id),
    onSuccess: (budget) => setFormBudget(budget),
    onError: (err) => addToast({ type: 'error', title: 'Could not open budget', message: errorMessage(err) }),
  })

  const budgets = data?.results ?? []
  const totalCount = data?.paginator?.count ?? data?.count ?? 0
  const totalPages = data?.paginator?.total_pages ?? Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const totals = overview?.totals
  const variance = money(totals?.variance)
  const filtered = Boolean(debouncedSearch) || [status, department, periodType].some((f) => f !== 'all')

  const lines = useMemo(
    () =>
      (overview?.lines ?? []).filter((line) =>
        performance === 'all'
          ? true
          : performance === 'untracked'
            ? !line.actual_tracked
            : line.performance === performance
      ),
    [overview, performance]
  )
  const categoryData = (overview?.by_category ?? []).map((c) => ({
    name: c.name,
    budgeted: money(c.budgeted),
    actual: money(c.actual),
    variance: money(c.variance),
  }))
  const monthlyData = (overview?.monthly ?? []).map((m) => ({
    name: m.label,
    budgeted: money(m.budgeted),
    actual: money(m.actual),
  }))
  const axisMoney = (value: number) => formatCompactNumber(value, { currency: true })

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Budget Management</h1>
            <p className="text-muted-foreground">
              Plan spending by expense type and compare it with approved and paid expenses
            </p>
          </div>
          <div className="flex gap-2">
            <select className={select} value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Fiscal year">
              {(options?.fiscal_years ?? [year]).map((y) => (
                <option key={y} value={y}>FY {y}</option>
              ))}
            </select>
            {can('budget.add_budget') && (
            <Button className="mofad-btn-primary" onClick={() => setFormBudget('new')} disabled={!options}>
              <Plus className="w-4 h-4 mr-2" />
              Create Budget
            </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground flex items-center gap-1">Total Budgeted <StatHint /></p>
                <p className="text-2xl font-bold text-primary"><StatValue value={totals?.total_budgeted} /></p>
                <p className="text-xs text-gray-500">{overview ? `${overview.budget_count} budgets, FY ${year}` : ' '}</p>
              </div>
              <Target className="w-8 h-8 text-primary/60" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground flex items-center gap-1">Actual Spend <StatHint /></p>
                <p className="text-2xl font-bold text-secondary"><StatValue value={totals?.total_actual} /></p>
                <p className="text-xs text-gray-500">
                  {totals?.pct_used != null ? `${totals.pct_used.toFixed(1)}% of tracked budget` : 'No tracked lines'}
                </p>
              </div>
              <DollarSign className="w-8 h-8 text-secondary/60" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground flex items-center gap-1">
                  {variance > 0 ? 'Overspend' : 'Underspend'} <StatHint />
                </p>
                <p className={`text-2xl font-bold ${variance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  <StatValue value={Math.abs(variance)} />
                </p>
                <p className={`text-xs ${variance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {totals?.variance_pct != null
                    ? `${totals.variance_pct > 0 ? '+' : ''}${totals.variance_pct.toFixed(1)}% vs budget`
                    : ' '}
                </p>
              </div>
              {variance > 0 ? (
                <TrendingUp className="w-8 h-8 text-red-600/60" />
              ) : (
                <TrendingDown className="w-8 h-8 text-green-600/60" />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground flex items-center gap-1">Budget Lines <StatHint /></p>
                <p className="text-2xl font-bold text-gray-900">
                  <StatValue value={totals?.line_count} format="number" />
                </p>
                <p className="text-xs">
                  <span className="text-green-600">{totals?.performance_counts.on_track ?? 0} on track</span>
                  {' · '}
                  <span className="text-orange-600">{totals?.performance_counts.at_risk ?? 0} at risk</span>
                  {' · '}
                  <span className="text-red-600">{totals?.performance_counts.over_budget ?? 0} over</span>
                </p>
              </div>
              <Activity className="w-8 h-8 text-primary/60" />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: 'budgets' as View, label: 'Budgets', icon: FileSpreadsheet },
            { key: 'lines' as View, label: 'Budget vs Actual', icon: CheckCircle },
            { key: 'charts' as View, label: 'Charts', icon: BarChart3 },
          ].map(({ key, label, icon: Icon }) => (
            <Button key={key} size="sm" variant={view === key ? 'default' : 'outline'} onClick={() => setView(key)}>
              <Icon className="w-4 h-4 mr-2" />
              {label}
            </Button>
          ))}
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search budgets and lines..."
                  className={`${select} w-full pl-9`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select className={select} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">All statuses</option>
                {options?.statuses.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <select className={select} value={department} onChange={(e) => setDepartment(e.target.value)}>
                <option value="all">All departments</option>
                {options?.departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <select className={select} value={periodType} onChange={(e) => setPeriodType(e.target.value)}>
                <option value="all">All period types</option>
                {options?.period_types.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
              {view === 'lines' && (
                <select className={select} value={performance} onChange={(e) => setPerformance(e.target.value)}>
                  <option value="all">All line statuses</option>
                  {options?.performance.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                  <option value="untracked">Not tracked</option>
                </select>
              )}
            </div>
          </CardContent>
        </Card>

        {view === 'budgets' && (
          <>
            <Card>
              <CardContent className="p-0">
                {isLoading ? (
                  <div className="flex items-center justify-center py-16 text-gray-500">
                    <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading budgets...
                  </div>
                ) : error ? (
                  <div className="py-16 text-center text-red-600">{errorMessage(error, 'Failed to load budgets')}</div>
                ) : budgets.length === 0 ? (
                  <div className="p-12 text-center">
                    <Target className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-1">No budgets for FY {year}</h3>
                    <p className="text-gray-500 mb-4">
                      {filtered ? 'Try adjusting your search or filters.' : 'Create a budget to start tracking spend against plan.'}
                    </p>
                    {!filtered && options && can('budget.add_budget') && (
                      <Button onClick={() => setFormBudget('new')}>
                        <Plus className="w-4 h-4 mr-2" /> Create Budget
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px]">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase">Budget</th>
                          <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase">Department</th>
                          <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Budgeted</th>
                          <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Actual</th>
                          <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Variance</th>
                          <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase">Used</th>
                          <th className="text-center py-3 px-4 text-xs font-medium text-gray-500 uppercase">Status</th>
                          <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {budgets.map((b) => {
                          const v = money(b.totals.variance)
                          return (
                            <tr key={b.id} className="hover:bg-gray-50">
                              <td className="py-3 px-4">
                                <button className="text-left" onClick={() => setViewingId(b.id)}>
                                  <p className="font-medium text-gray-900 hover:text-primary">{b.name}</p>
                                  <p className="text-xs text-gray-500">
                                    {b.period_type_display} · {b.totals.line_count} lines
                                    {b.category && ` · ${b.category}`}
                                  </p>
                                </button>
                              </td>
                              <td className="py-3 px-4 text-sm text-gray-700">{b.department_name || 'Company-wide'}</td>
                              <td className="py-3 px-4 text-right text-sm font-medium">
                                {formatCurrency(money(b.totals.total_budgeted))}
                              </td>
                              <td className="py-3 px-4 text-right text-sm">{formatCurrency(money(b.totals.total_actual))}</td>
                              <td className={`py-3 px-4 text-right text-sm ${v > 0 ? 'text-red-600' : 'text-green-600'}`}>
                                {v > 0 ? '+' : ''}
                                {formatCurrency(v)}
                              </td>
                              <td className="py-3 px-4">
                                <UsageBar pct={b.totals.pct_used} />
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${BUDGET_STATUS_BADGES[b.status]}`}>
                                  {b.status_display}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex justify-end gap-1">
                                  <button
                                    onClick={() => setViewingId(b.id)}
                                    className="p-2 text-gray-500 hover:text-blue-600 hover:bg-gray-100 rounded"
                                    title="Budget vs actual"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  {b.status === 'draft' && (
                                    <>
                                      {can('budget.change_budget') && (
                                      <button
                                        onClick={() => openEditor.mutate(b.id)}
                                        className="p-2 text-gray-500 hover:text-green-600 hover:bg-gray-100 rounded"
                                        title="Edit"
                                        disabled={!options}
                                      >
                                        <Edit className="w-4 h-4" />
                                      </button>
                                      )}
                                      {can('budget.delete_budget') && (
                                      <button
                                        onClick={() => setDeleting(b)}
                                        className="p-2 text-gray-500 hover:text-red-600 hover:bg-gray-100 rounded"
                                        title="Delete"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
            {totalPages > 1 && (
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            )}
          </>
        )}

        {view === 'lines' && (
          <Card>
            <CardContent className="p-0">
              {overviewLoading ? (
                <div className="flex items-center justify-center py-16 text-gray-500">
                  <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading budget vs actual...
                </div>
              ) : overviewError ? (
                <div className="py-16 text-center text-red-600">{errorMessage(overviewError, 'Failed to load')}</div>
              ) : lines.length === 0 ? (
                <div className="p-12 text-center text-gray-500">No budget lines match.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px]">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase">Line</th>
                        <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase">Budget</th>
                        <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase">Period</th>
                        <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Budgeted</th>
                        <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Actual</th>
                        <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Variance</th>
                        <th className="text-center py-3 px-4 text-xs font-medium text-gray-500 uppercase">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {lines.map((line) => (
                        <tr key={line.id} className="hover:bg-gray-50">
                          <td className="py-3 px-4">
                            <p className="font-medium text-gray-900">{line.label}</p>
                            <p className="text-xs text-gray-500">{line.department_name || 'Company-wide'}</p>
                          </td>
                          <td className="py-3 px-4 text-sm">
                            <button className="text-left hover:text-primary" onClick={() => setViewingId(line.budget)}>
                              {line.budget_name}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-700">{line.period_label}</td>
                          <td className="py-3 px-4 text-right text-sm font-medium">{formatCurrency(money(line.budgeted))}</td>
                          <td className="py-3 px-4 text-right text-sm">
                            {line.actual_tracked ? formatCurrency(money(line.actual)) : <span className="text-gray-400">—</span>}
                          </td>
                          <td className="py-3 px-4 text-right text-sm">
                            {line.variance === null ? (
                              <span className="text-gray-400">—</span>
                            ) : (
                              <div className={money(line.variance) > 0 ? 'text-red-600' : 'text-green-600'}>
                                {money(line.variance) > 0 ? '+' : ''}
                                {formatCurrency(money(line.variance))}
                                {line.variance_pct !== null && (
                                  <p className="text-xs">
                                    {line.variance_pct > 0 ? '+' : ''}
                                    {line.variance_pct.toFixed(1)}%
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <PerformanceBadge performance={line.performance} label={line.performance_display} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {view === 'charts' &&
          (overviewLoading ? (
            <div className="flex items-center justify-center py-16 text-gray-500">
              <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading charts...
            </div>
          ) : overviewError ? (
            <div className="py-16 text-center text-red-600">{errorMessage(overviewError, 'Failed to load')}</div>
          ) : !overview || overview.lines.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center text-gray-500">No budget data for FY {year} yet.</CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Monthly Budget vs Actual</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={monthlyData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis tickFormatter={axisMoney} />
                      <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                      <Legend />
                      <Line type="monotone" dataKey="budgeted" name="Budgeted" stroke="#3B82F6" strokeWidth={2} />
                      <Line type="monotone" dataKey="actual" name="Actual" stroke="#10B981" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Budget vs Actual by Category</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={categoryData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis tickFormatter={axisMoney} />
                      <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                      <Legend />
                      <Bar dataKey="budgeted" name="Budgeted" fill="#3B82F6" />
                      <Bar dataKey="actual" name="Actual" fill="#10B981" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <PieChartIcon className="h-4 w-4" /> Budget Distribution
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie data={categoryData} dataKey="budgeted" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={110}>
                        {categoryData.map((entry, index) => (
                          <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          ))}
      </div>

      {formBudget && options && (
        <BudgetFormDialog
          budget={formBudget === 'new' ? null : formBudget}
          options={options}
          defaultYear={year}
          onClose={() => setFormBudget(null)}
          onSaved={() => {
            refresh()
            setFormBudget(null)
          }}
        />
      )}

      {viewingId !== null && (
        <BudgetDetailDialog
          id={viewingId}
          onClose={() => setViewingId(null)}
          onChanged={refresh}
          onEdit={(budget) => {
            setViewingId(null)
            setFormBudget(budget)
          }}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete budget"
        message={`Delete the draft budget "${deleting?.name}" and all its lines?`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        onClose={() => setDeleting(null)}
      />
    </AppLayout>
  )
}
