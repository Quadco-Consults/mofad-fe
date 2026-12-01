'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Package, X } from 'lucide-react'

import apiClient from '@/lib/apiClient'
import { formatCurrency } from '@/lib/utils'
import { useToast } from '@/components/ui/Toast'
import { CustomerCreditSummary } from '@/components/orders/CustomerCreditSummary'

interface IssuePrfModalProps {
  prfId: number | string
  onClose: () => void
  onIssued?: () => void
}

/**
 * Storekeeper issues the goods on an approved PRF. Stock leaves the warehouse and the order is
 * charged to the customer's account; the API blocks it when that would exceed the customer's credit
 * limit (customers without a limit must have paid first).
 */
export function IssuePrfModal({ prfId, onClose, onIssued }: IssuePrfModalProps) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [notes, setNotes] = useState('')

  const { data: prf, isLoading, error } = useQuery({
    queryKey: ['prf-detail', String(prfId)],
    queryFn: () => apiClient.getPrfById(prfId),
  })

  const issueMutation = useMutation({
    mutationFn: () => apiClient.post(`/prfs/${prfId}/issue-goods/`, { notes: notes.trim() }),
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ['prfs-for-issue'] })
      queryClient.invalidateQueries({ queryKey: ['prf-detail'] })
      queryClient.invalidateQueries({ queryKey: ['prfs'] })
      addToast({ type: 'success', title: 'Goods issued', message: response?.message || `${prf?.prf_number} issued` })
      onIssued?.()
      onClose()
    },
    onError: (err: any) => {
      addToast({ type: 'error', title: 'Could not issue goods', message: err?.message || 'Please try again' })
    },
  })

  const canIssue: { allowed: boolean; message: string } | undefined = prf?.can_issue_goods
  const items: any[] = prf?.items ?? []

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Issue goods{prf?.prf_number ? ` - ${prf.prf_number}` : ''}</h3>
            <p className="text-sm text-gray-500">{prf?.delivery_location_name ? `From ${prf.delivery_location_name}` : 'Approved PRF'}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading PRF...
          </div>
        ) : error || !prf ? (
          <div className="py-16 text-center text-gray-500">Could not load this PRF</div>
        ) : (
          <div className="p-6 space-y-5">
            {prf.customer_credit && <CustomerCreditSummary credit={prf.customer_credit} />}

            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-700">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Product</th>
                    <th className="px-3 py-2 text-right font-medium">Quantity</th>
                    <th className="px-3 py-2 text-right font-medium">Unit price</th>
                    <th className="px-3 py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2">
                        <div className="font-medium text-gray-900">{item.product_name}</div>
                        <div className="text-xs text-gray-500">{item.product_code}</div>
                      </td>
                      <td className="px-3 py-2 text-right">{Number(item.quantity_requested) || 0}</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(Number(item.unit_price_estimate) || 0)}</td>
                      <td className="px-3 py-2 text-right font-medium">{formatCurrency(Number(item.total_estimate) || 0)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan={3} className="px-3 py-2 text-right font-medium">Order total</td>
                    <td className="px-3 py-2 text-right font-bold">{formatCurrency(Number(prf.estimated_total) || 0)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {canIssue && !canIssue.allowed && !prf.customer_credit && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{canIssue.message}</p>
            )}

            <label className="block text-sm">
              <span className="text-gray-700">Issue notes (optional)</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)}
                placeholder="Collected by, vehicle, condition of goods..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </label>

            <div className="flex justify-end gap-3 border-t pt-4">
              <button onClick={onClose} disabled={issueMutation.isPending} className="px-5 py-2 text-gray-600 hover:text-gray-800">
                Cancel
              </button>
              <button
                onClick={() => issueMutation.mutate()}
                disabled={issueMutation.isPending || !canIssue?.allowed}
                className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center"
              >
                {issueMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Package className="w-4 h-4 mr-2" />}
                Issue goods
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
