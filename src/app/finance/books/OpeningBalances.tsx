'use client'

import { Fragment, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Loader2, Scale } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { useCan } from '@/hooks/usePermissions'
import { booksApi } from '@/lib/api/books'
import { formatCurrency, formatDate } from '@/lib/utils'

const ROWS = [
  { key: 'inventory', label: 'Stock', source: 'Warehouse and bay stock at cost' },
  { key: 'trade_receivables', label: 'Debtors', source: 'Customer balances owed' },
  { key: 'trade_payables', label: 'Creditors', source: 'Goods received from suppliers, less payments' },
  { key: 'prepayments', label: 'Advances to suppliers', source: 'Paid ahead of delivery' },
  { key: 'ppe_cost', label: 'Property, plant & equipment', source: 'Asset register, at cost (assets held at go-live)' },
  { key: 'ppe_depreciation', label: 'Accumulated depreciation', source: 'Asset register, to the day before go-live' },
]

/**
 * Opening balances from the system's own records (owner, 2026-12-02): stock from the warehouses,
 * debtors from the customer list, creditors from supplier orders. Bank balances are entered here.
 */
export function OpeningBalances() {
  const can = useCan()
  const confirmAction = useConfirm()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState<string | null>(null)
  const [banks, setBanks] = useState<Record<string, string>>({})
  const { data, isLoading } = useQuery({ queryKey: ['opening-balances'], queryFn: booksApi.openingBalances })

  const post = useMutation({
    mutationFn: () => booksApi.postOpeningBalances(banks),
    onSuccess: (r: any) => {
      queryClient.invalidateQueries()
      addToast({ type: 'success', title: 'Opening balances posted', message: `Journal ${r.entry_number} for ${formatCurrency(r.total)}.` })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not post', message: err?.message || 'Please try again.' }),
  })

  if (isLoading || !data) return <div className="p-6 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline" /></div>

  const bankTotal = Object.values(banks).reduce((sum, v) => sum + (Number(v) || 0), 0)
  const submit = async () => {
    if (await confirmAction({
      title: 'Post opening balances',
      message: `Post one opening journal dated ${data.go_live ? formatDate(data.go_live) : 'the go-live date'}: stock, debtors and creditors from the system, and ${formatCurrency(bankTotal)} in the bank. The other side goes to "Opening balances" equity.`,
      confirmText: 'Post',
    })) post.mutate()
  }

  return (
    <section className="bg-white rounded-xl border overflow-hidden">
      <div className="px-5 py-4 border-b">
        <h2 className="font-semibold flex items-center gap-2"><Scale className="w-5 h-5" /> Opening balances</h2>
        <p className="text-xs text-gray-500">Taken from the system&apos;s own records. Only the difference to what the ledger already holds is posted.</p>
      </div>
      {data.posted ? (
        <p className="px-5 py-3 text-sm bg-green-50 text-green-800">
          Posted as {data.posted.entry_number} on {formatDate(data.posted.date)} ({formatCurrency(data.posted.total)}). Reverse that journal to post them again.
        </p>
      ) : !data.go_live ? (
        <p className="px-5 py-3 text-sm bg-amber-50 text-amber-800">Set and save the go-live date first.</p>
      ) : null}
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-600">
          <tr>
            <th className="px-4 py-2 text-left">Balance</th>
            <th className="px-4 py-2 text-left">From</th>
            <th className="px-4 py-2 text-right">System figure</th>
            <th className="px-4 py-2 text-right">In the ledger</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {ROWS.map((row) => {
            const f = data.figures[row.key]
            const expanded = open === row.key
            return (
              <Fragment key={row.key}>
                <tr className="hover:bg-gray-50 cursor-pointer" onClick={() => setOpen(expanded ? null : row.key)}>
                  <td className="px-4 py-2 font-medium flex items-center gap-1">
                    {f.lines.length > 0 ? (expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />) : <span className="w-4" />}
                    {row.label}
                  </td>
                  <td className="px-4 py-2 text-gray-500">{row.source}</td>
                  <td className="px-4 py-2 text-right font-semibold">{formatCurrency(f.system)}</td>
                  <td className="px-4 py-2 text-right text-gray-600">{formatCurrency(f.ledger)}</td>
                </tr>
                {expanded && f.lines.map((line: any, i: number) => (
                  <tr key={`${row.key}-${i}`} className="bg-gray-50/60">
                    <td className="px-4 py-1.5 pl-10 text-gray-700" colSpan={2}>{line.name}</td>
                    <td className="px-4 py-1.5 text-right">{formatCurrency(line.amount)}</td>
                    <td />
                  </tr>
                ))}
              </Fragment>
            )
          })}
          {data.banks.map((bank: any) => (
            <tr key={bank.id}>
              <td className="px-4 py-2 font-medium pl-9">{bank.name}</td>
              <td className="px-4 py-2 text-gray-500">Enter the balance on your bank statement at go-live</td>
              <td className="px-4 py-2 text-right">
                <input type="number" step="0.01" placeholder="0.00" disabled={!!data.posted}
                  value={banks[bank.id] ?? ''} onChange={(e) => setBanks({ ...banks, [bank.id]: e.target.value })}
                  className="w-40 border border-gray-300 rounded px-2 py-1 text-right" />
              </td>
              <td className="px-4 py-2 text-right text-gray-600">{formatCurrency(bank.balance)}</td>
            </tr>
          ))}
          {data.banks.length === 0 && (
            <tr><td colSpan={4} className="px-4 py-2 text-gray-500 pl-9">Add your bank accounts below to enter their balances.</td></tr>
          )}
        </tbody>
      </table>
      {can('accounts.post_journalentry') && !data.posted && data.go_live && (
        <div className="px-5 py-4 border-t flex justify-end">
          <Button onClick={submit} disabled={post.isPending}>
            {post.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Post opening balances
          </Button>
        </div>
      )}
    </section>
  )
}
