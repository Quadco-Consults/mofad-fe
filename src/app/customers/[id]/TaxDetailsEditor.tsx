'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Pencil } from 'lucide-react'

import apiClient from '@/lib/apiClient'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useCan } from '@/hooks/usePermissions'

export const CUSTOMER_CATEGORIES = [
  { value: 'distributor', label: 'Distributor (bulk buyer)', business: true },
  { value: 'corporate', label: 'Corporate client', business: true },
  { value: 'retail', label: 'Retail customer', business: false },
  { value: 'individual', label: 'Individual', business: false },
]

interface Props {
  customerId: number | string
  taxId?: string | null
  category?: string | null
  isOwnBranch?: boolean
}

/**
 * What the NRS e-invoice needs about a customer (owner, 2026-12-22): business customers need a TIN;
 * our own branches (e.g. GUDU SHOP) get no tax invoice at all.
 */
export function TaxDetailsEditor({ customerId, taxId, category, isOwnBranch }: Props) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const can = useCan()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ tax_id: '', customer_category: 'retail', is_own_branch: false })

  const isBusiness = CUSTOMER_CATEGORIES.find((c) => c.value === (editing ? form.customer_category : category))?.business

  const save = useMutation({
    mutationFn: () => apiClient.patch(`/customers/${customerId}/`, { ...form, tax_id: form.tax_id.trim() || null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-detail', customerId] })
      queryClient.invalidateQueries({ queryKey: ['einvoicing-readiness'] })
      addToast({ type: 'success', title: 'Tax details saved' })
      setEditing(false)
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not save', message: err?.message || 'Please try again' }),
  })

  const start = () => {
    setForm({ tax_id: taxId || '', customer_category: category || 'retail', is_own_branch: !!isOwnBranch })
    setEditing(true)
  }

  if (!editing) {
    return (
      <div className="space-y-2 text-sm">
        <div className="flex justify-between items-center gap-3">
          <span className="text-gray-600">TIN</span>
          <span className="flex items-center gap-2">
            <span className="font-medium">{taxId || '—'}</span>
            {can('customers.change_customer') && (
              <button onClick={start} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Edit tax details" title="Edit tax details">
                <Pencil className="w-4 h-4" />
              </button>
            )}
          </span>
        </div>
        <div className="flex justify-between"><span className="text-gray-600">Category</span>
          <span className="font-medium">{CUSTOMER_CATEGORIES.find((c) => c.value === category)?.label || category || '—'}</span></div>
        {isOwnBranch ? (
          <p className="text-xs text-gray-600 bg-gray-50 rounded p-2">Our own branch: supplies to it get no tax invoice and nothing is reported to the NRS.</p>
        ) : isBusiness && !taxId ? (
          <p className="text-xs text-amber-700 bg-amber-50 rounded p-2">Business customer with no TIN: the NRS needs it on their e-invoices.</p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-3 text-sm">
      <label className="block">
        <span className="block text-gray-700 font-medium mb-1">TIN</span>
        <input className="w-full border border-gray-300 rounded-md px-3 py-2" value={form.tax_id}
          onChange={(e) => setForm({ ...form, tax_id: e.target.value })} placeholder="e.g. 12345678-0001" />
      </label>
      <label className="block">
        <span className="block text-gray-700 font-medium mb-1">Category</span>
        <select className="w-full border border-gray-300 rounded-md px-3 py-2" value={form.customer_category}
          onChange={(e) => setForm({ ...form, customer_category: e.target.value })}>
          {CUSTOMER_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={form.is_own_branch} onChange={(e) => setForm({ ...form, is_own_branch: e.target.checked })} />
        <span>Our own branch<span className="block text-xs text-gray-500">e.g. GUDU SHOP. No tax invoice; not reported to the NRS.</span></span>
      </label>
      {isBusiness && !form.is_own_branch && !form.tax_id.trim() && (
        <p className="text-xs text-amber-700">Business customers need a TIN on NRS e-invoices. You can still save without it.</p>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={() => setEditing(false)} disabled={save.isPending}>Cancel</Button>
        <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} Save
        </Button>
      </div>
    </div>
  )
}
