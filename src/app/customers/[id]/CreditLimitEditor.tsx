'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Pencil, X } from 'lucide-react'

import apiClient from '@/lib/apiClient'
import { formatCurrency } from '@/lib/utils'
import { useToast } from '@/components/ui/Toast'
import { useCan } from '@/hooks/usePermissions'

interface CreditLimitEditorProps {
  customerId: number | string
  creditLimit: number
}

/**
 * Shows and edits a customer's credit limit. The limit decides how goods are issued: with 0 the
 * customer pays before collecting; above 0 they may collect on credit up to the limit.
 */
export function CreditLimitEditor({ customerId, creditLimit }: CreditLimitEditorProps) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')

  const saveMutation = useMutation({
    mutationFn: (limit: number) => apiClient.patch(`/customers/${customerId}/`, { credit_limit: limit }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-detail', customerId] })
      queryClient.invalidateQueries({ queryKey: ['prf-detail'] })
      addToast({ type: 'success', title: 'Credit limit updated' })
      setEditing(false)
    },
    onError: (err: any) => {
      addToast({ type: 'error', title: 'Could not update credit limit', message: err?.message || 'Please try again' })
    },
  })

  const startEditing = () => {
    setValue(String(Number(creditLimit) || 0))
    setEditing(true)
  }

  const save = () => {
    const limit = Number(value)
    if (!Number.isFinite(limit) || limit < 0) {
      addToast({ type: 'error', title: 'Invalid credit limit', message: 'Enter 0 or a positive amount' })
      return
    }
    saveMutation.mutate(limit)
  }

  const paysFirst = !(Number(creditLimit) > 0)

  return (
    <div>
      <div className="flex justify-between items-center gap-3">
        <span className="text-gray-600">Credit Limit</span>
        {editing ? (
          <div className="flex items-center gap-1">
            <input type="number" min="0" step="any" value={value} autoFocus
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false) }}
              className="w-36 px-2 py-1 border border-gray-300 rounded text-right focus:outline-none focus:ring-2 focus:ring-primary" />
            <button onClick={save} disabled={saveMutation.isPending} className="p-1 text-green-600 hover:text-green-800" aria-label="Save credit limit">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            </button>
            <button onClick={() => setEditing(false)} disabled={saveMutation.isPending} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Cancel">
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="font-semibold text-lg">{formatCurrency(Number(creditLimit) || 0)}</span>
            {can('customers.set_credit_limit_customer') && (
              <button onClick={startEditing} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Edit credit limit" title="Edit credit limit">
                <Pencil className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
      <p className="text-xs text-gray-500 mt-1">
        {paysFirst
          ? 'Pays first: goods are issued only once lodgements cover the order. Set a limit to allow credit.'
          : 'Credit customer: may collect goods until they owe this amount.'}
      </p>
    </div>
  )
}
