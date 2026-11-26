'use client'

import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { formatCurrency } from '@/lib/utils'
import {
  budgetApi,
  errorMessage,
  type Budget,
  type BudgetLine,
  type BudgetOptions,
  type BudgetPayload,
  type PeriodType,
} from '@/lib/api/budget'

const input =
  'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function periodChoices(periodType: PeriodType): { value: number; label: string }[] {
  if (periodType === 'monthly') return MONTHS.map((label, i) => ({ value: i + 1, label }))
  if (periodType === 'quarterly') return [1, 2, 3, 4].map((q) => ({ value: q, label: `Q${q}` }))
  return []
}

type DraftLine = BudgetLine & { key: string; source: 'type' | 'category' }

let lineSeq = 0
const newLine = (periodType: PeriodType, period: number | null = null): DraftLine => ({
  key: `line-${++lineSeq}`,
  source: 'type',
  expense_type: null,
  category: '',
  period: periodType === 'annual' ? null : period ?? 1,
  budgeted_amount: '',
  notes: '',
})

export function BudgetFormDialog({
  budget,
  options,
  defaultYear,
  onClose,
  onSaved,
}: {
  budget: Budget | null
  options: BudgetOptions
  defaultYear: number
  onClose: () => void
  onSaved: () => void
}) {
  const { addToast } = useToast()
  const [form, setForm] = useState({
    name: budget?.name ?? '',
    fiscal_year: budget?.fiscal_year ?? defaultYear,
    period_type: (budget?.period_type ?? 'monthly') as PeriodType,
    department: budget?.department ? String(budget.department) : '',
    category: budget?.category ?? '',
    description: budget?.description ?? '',
  })
  const [lines, setLines] = useState<DraftLine[]>(() =>
    budget
      ? budget.lines.map((line) => ({
          ...line,
          key: `line-${line.id}`,
          source: line.expense_type ? 'type' : 'category',
        }))
      : [newLine('monthly')]
  )

  const periods = periodChoices(form.period_type)
  const total = lines.reduce((sum, line) => sum + (Number(line.budgeted_amount) || 0), 0)

  const updateLine = (key: string, patch: Partial<DraftLine>) =>
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)))

  const changePeriodType = (periodType: PeriodType) => {
    setForm((prev) => ({ ...prev, period_type: periodType }))
    setLines((prev) =>
      prev.map((line) => ({
        ...line,
        period: periodType === 'annual' ? null : Math.min(line.period ?? 1, periodType === 'quarterly' ? 4 : 12),
      }))
    )
  }

  /** Copy a line into every period it doesn't already cover (same type/category and amount). */
  const spreadLine = (line: DraftLine) => {
    const covered = new Set(
      lines
        .filter((l) => l.source === line.source && l.expense_type === line.expense_type && l.category === line.category)
        .map((l) => l.period)
    )
    const extra = periods
      .filter((p) => !covered.has(p.value))
      .map((p) => ({ ...line, id: undefined, key: `line-${++lineSeq}`, period: p.value }))
    setLines((prev) => [...prev, ...extra])
  }

  const mutation = useMutation({
    mutationFn: (payload: BudgetPayload) => (budget ? budgetApi.update(budget.id, payload) : budgetApi.create(payload)),
    onSuccess: (saved) => {
      addToast({ type: 'success', title: budget ? 'Budget updated' : 'Budget created', message: saved.name })
      onSaved()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save budget', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (lines.length === 0) {
      addToast({ type: 'warning', title: 'No lines', message: 'Add at least one budget line.' })
      return
    }
    mutation.mutate({
      name: form.name,
      fiscal_year: Number(form.fiscal_year),
      period_type: form.period_type,
      department: form.department ? Number(form.department) : null,
      category: form.category,
      description: form.description,
      lines: lines.map(({ key: _key, source, ...line }) => ({
        id: line.id,
        expense_type: source === 'type' ? line.expense_type : null,
        category: source === 'category' ? line.category : '',
        period: form.period_type === 'annual' ? null : line.period,
        budgeted_amount: line.budgeted_amount || '0',
        notes: line.notes,
      })),
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{budget ? `Edit ${budget.name}` : 'Create Budget'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="px-6 pb-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block sm:col-span-2 lg:col-span-1">
              <span className="block text-sm font-medium text-gray-700 mb-1">Name *</span>
              <input
                className={input}
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Operations 2026"
                required
              />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Fiscal year *</span>
              <select
                className={input}
                value={form.fiscal_year}
                onChange={(e) => setForm((p) => ({ ...p, fiscal_year: Number(e.target.value) }))}
              >
                {options.fiscal_years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Period *</span>
              <select
                className={input}
                value={form.period_type}
                onChange={(e) => changePeriodType(e.target.value as PeriodType)}
              >
                {options.period_types.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Department</span>
              <select
                className={input}
                value={form.department}
                onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
              >
                <option value="">Company-wide</option>
                {options.departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Category</span>
              <input
                className={input}
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                placeholder="e.g. Operations, Marketing"
              />
            </label>
            <label className="block sm:col-span-2 lg:col-span-1">
              <span className="block text-sm font-medium text-gray-700 mb-1">Notes</span>
              <input
                className={input}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-medium text-gray-900">Budget lines</h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setLines((prev) => [...prev, newLine(form.period_type)])}
              >
                <Plus className="h-4 w-4 mr-1" /> Add line
              </Button>
            </div>
            <p className="text-xs text-gray-500">
              Lines on an expense type (or a category that names an expense category such as Utilities or
              Transport) are compared with approved and paid expenses. Other categories are budget-only.
            </p>
            <div className="space-y-2">
              {lines.map((line) => (
                <div key={line.key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start p-3 border rounded-md bg-gray-50">
                  <select
                    className={`${input} sm:col-span-2`}
                    value={line.source}
                    onChange={(e) => updateLine(line.key, { source: e.target.value as DraftLine['source'] })}
                  >
                    <option value="type">Expense type</option>
                    <option value="category">Category</option>
                  </select>
                  {line.source === 'type' ? (
                    <select
                      className={`${input} sm:col-span-4`}
                      value={line.expense_type ?? ''}
                      onChange={(e) =>
                        updateLine(line.key, { expense_type: e.target.value ? Number(e.target.value) : null })
                      }
                      required
                    >
                      <option value="">Select expense type</option>
                      {options.expense_types.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  ) : (
                    <>
                      <input
                        className={`${input} sm:col-span-4`}
                        list="budget-expense-categories"
                        value={line.category}
                        onChange={(e) => updateLine(line.key, { category: e.target.value })}
                        placeholder="e.g. Utilities"
                        required
                      />
                    </>
                  )}
                  {form.period_type !== 'annual' ? (
                    <select
                      className={`${input} sm:col-span-2`}
                      value={line.period ?? 1}
                      onChange={(e) => updateLine(line.key, { period: Number(e.target.value) })}
                    >
                      {periods.map((p) => (
                        <option key={p.value} value={p.value}>{p.label}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="sm:col-span-2 text-sm text-gray-500 py-2">Full year</span>
                  )}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={`${input} sm:col-span-2`}
                    value={line.budgeted_amount}
                    onChange={(e) => updateLine(line.key, { budgeted_amount: e.target.value })}
                    placeholder="Amount (₦)"
                    required
                  />
                  <div className="sm:col-span-2 flex items-center justify-end gap-1">
                    {form.period_type !== 'annual' && (
                      <button
                        type="button"
                        onClick={() => spreadLine(line)}
                        className="px-2 py-1 text-xs text-primary-700 hover:bg-white rounded border border-transparent hover:border-gray-200"
                        title="Copy this line into every other period"
                      >
                        All {form.period_type === 'monthly' ? 'months' : 'quarters'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                      className="p-2 text-red-600 hover:bg-red-50 rounded"
                      title="Remove line"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              <datalist id="budget-expense-categories">
                {options.expense_categories.map((c) => (
                  <option key={c.value} value={c.label} />
                ))}
              </datalist>
            </div>
            <p className="text-sm text-right text-gray-700">
              Total budgeted: <strong>{formatCurrency(total)}</strong>
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {budget ? 'Save changes' : 'Create budget'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
