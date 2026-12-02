'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, TrendingDown } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useCan } from '@/hooks/usePermissions'
import { booksApi } from '@/lib/api/books'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * Monthly depreciation (IAS 16) from the asset register. Each completed month posts once per
 * asset; "Post missing entries" also catches up any months not yet posted.
 */
export function Depreciation() {
  const can = useCan()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const now = new Date()
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const [month, setMonth] = useState(`${last.getFullYear()}-${last.getMonth() + 1}`)

  const options = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 1 - i, 1)
    return { value: `${d.getFullYear()}-${d.getMonth() + 1}`, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` }
  })

  const run = useMutation({
    mutationFn: () => {
      const [y, m] = month.split('-').map(Number)
      return booksApi.runDepreciation(y, m)
    },
    onSuccess: (r: any) => {
      queryClient.invalidateQueries({ queryKey: ['ledger'] })
      addToast({
        type: 'success',
        title: 'Depreciation posted',
        message: r.posted ? `${r.posted} asset${r.posted === 1 ? '' : 's'} depreciated.` : 'Already posted for that month - nothing new.',
      })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not post', message: err?.message || 'Please try again.' }),
  })

  return (
    <section className="bg-white rounded-xl border p-5 space-y-3">
      <h2 className="font-semibold flex items-center gap-2"><TrendingDown className="w-5 h-5" /> Depreciation</h2>
      <p className="text-sm text-gray-600">
        Each asset in the asset register is depreciated by its own method and useful life. Post a completed month;
        posting it again changes nothing. Buying an asset and disposing of one post on their own.
      </p>
      {can('accounts.post_journalentry') && (
        <div className="flex flex-wrap items-center gap-3">
          <select value={month} onChange={(e) => setMonth(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm">
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <Button onClick={() => run.mutate()} disabled={run.isPending}>
            {run.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Post depreciation
          </Button>
        </div>
      )}
    </section>
  )
}
