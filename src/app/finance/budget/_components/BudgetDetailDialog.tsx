'use client'

import { useMutation, useQuery } from '@tanstack/react-query'
import { Edit, Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { StatHint, StatValue } from '@/components/ui/StatValue'
import { useToast } from '@/components/ui/Toast'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'
import { budgetApi, errorMessage, type Budget } from '@/lib/api/budget'

import { BUDGET_STATUS_BADGES, PerformanceBadge, UsageBar } from './badges'

type Action = 'approve' | 'close' | 'reopen'

const DONE: Record<Action, string> = {
  approve: 'Budget approved',
  close: 'Budget closed',
  reopen: 'Budget reopened as draft',
}

export function BudgetDetailDialog({
  id,
  onClose,
  onChanged,
  onEdit,
}: {
  id: number
  onClose: () => void
  onChanged: () => void
  onEdit: (budget: Budget) => void
}) {
  const { addToast } = useToast()
  const can = useCan()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['budget-vs-actual', id],
    queryFn: () => budgetApi.budgetVsActual(id),
  })

  const mutation = useMutation({
    mutationFn: (action: Action) => budgetApi[action](id),
    onSuccess: (budget, action) => {
      addToast({ type: 'success', title: DONE[action], message: budget.name })
      refetch()
      onChanged()
    },
    onError: (err) => addToast({ type: 'error', title: 'Action failed', message: errorMessage(err) }),
  })

  const edit = useMutation({
    mutationFn: () => budgetApi.get(id),
    onSuccess: (budget) => onEdit(budget),
    onError: (err) => addToast({ type: 'error', title: 'Could not open budget', message: errorMessage(err) }),
  })

  const budget = data?.budget
  const totals = data?.totals

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>{budget ? `${budget.name} (${budget.fiscal_year})` : 'Budget'}</DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6 space-y-5">
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading budget vs actual...
            </div>
          ) : error || !data || !budget || !totals ? (
            <p className="py-12 text-center text-red-600">{errorMessage(error, 'Failed to load budget')}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${BUDGET_STATUS_BADGES[budget.status]}`}>
                  {budget.status_display}
                </span>
                <span>{budget.period_type_display}</span>
                {budget.department_name && <span>· {budget.department_name}</span>}
                {budget.category && <span>· {budget.category}</span>}
                {budget.approved_by_name && budget.approved_at && (
                  <span>
                    · Approved by {budget.approved_by_name} on {formatDateTime(budget.approved_at)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Budgeted', value: totals.total_budgeted },
                  { label: 'Actual', value: totals.total_actual },
                  { label: 'Variance', value: totals.variance },
                  { label: 'Remaining', value: totals.remaining },
                ].map((card) => (
                  <div key={card.label} className="rounded-md border p-3">
                    <p className="text-xs text-gray-500 flex items-center gap-1">
                      {card.label} <StatHint />
                    </p>
                    <p className="text-lg font-semibold text-gray-900">
                      <StatValue value={card.value} />
                    </p>
                  </div>
                ))}
              </div>
              {totals.untracked_lines > 0 && (
                <p className="text-xs text-gray-500">
                  {totals.untracked_lines} line{totals.untracked_lines === 1 ? '' : 's'} use a descriptive category
                  with no expense data, so variance compares only the{' '}
                  {formatCurrency(Number(totals.tracked_budgeted))} that can be tracked.
                </p>
              )}

              <div className="overflow-x-auto border rounded-md">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Line</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Period</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Budgeted</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Actual</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Variance</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Used</th>
                      <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="px-3 py-2">
                          <p className="text-gray-900">{line.label}</p>
                          {line.notes && <p className="text-xs text-gray-500">{line.notes}</p>}
                        </td>
                        <td className="px-3 py-2 text-gray-700">{line.period_label}</td>
                        <td className="px-3 py-2 text-right">{formatCurrency(Number(line.budgeted))}</td>
                        <td className="px-3 py-2 text-right">
                          {line.actual_tracked ? formatCurrency(Number(line.actual)) : <span className="text-gray-400">—</span>}
                        </td>
                        <td
                          className={`px-3 py-2 text-right ${
                            line.variance === null ? 'text-gray-400' : Number(line.variance) > 0 ? 'text-red-600' : 'text-green-600'
                          }`}
                        >
                          {line.variance === null
                            ? '—'
                            : `${Number(line.variance) > 0 ? '+' : ''}${formatCurrency(Number(line.variance))}`}
                        </td>
                        <td className="px-3 py-2">
                          <UsageBar pct={line.pct_used} />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <PerformanceBadge performance={line.performance} label={line.performance_display} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                {budget.status === 'draft' && can('budget.change_budget') && (
                  <>
                    <Button variant="outline" onClick={() => edit.mutate()} loading={edit.isPending}>
                      <Edit className="h-4 w-4 mr-2" /> Edit
                    </Button>
                    <Button onClick={() => mutation.mutate('approve')} loading={mutation.isPending}>
                      Approve budget
                    </Button>
                  </>
                )}
                {budget.status === 'approved' && can('budget.change_budget') && (
                  <>
                    <Button variant="outline" onClick={() => mutation.mutate('reopen')} disabled={mutation.isPending}>
                      Reopen as draft
                    </Button>
                    <Button onClick={() => mutation.mutate('close')} loading={mutation.isPending}>
                      Close budget
                    </Button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
