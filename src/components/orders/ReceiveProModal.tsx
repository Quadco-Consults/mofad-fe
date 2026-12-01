'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle, Loader2, X } from 'lucide-react'

import apiClient from '@/lib/apiClient'
import { formatCurrency } from '@/lib/utils'
import { useToast } from '@/components/ui/Toast'
import { GRN_REJECTION_CATEGORIES, type GRNRejectionCategory } from '@/types'

interface LineInput {
  received: string
  rejected: string
  category: GRNRejectionCategory | ''
  reason: string
  notes: string
  batch: string
}

const EMPTY_LINE: LineInput = { received: '', rejected: '', category: '', reason: '', notes: '', batch: '' }

const EMPTY_DOCUMENTS = {
  supplier_delivery_note: '',
  supplier_invoice_number: '',
  vehicle_number: '',
  driver_name: '',
  driver_phone: '',
  notes: '',
}

interface ReceiveProModalProps {
  proId: number | string
  onClose: () => void
  onReceived?: (result: any) => void
}

const toNumber = (value: string) => Number(value) || 0

/**
 * Receive a supplier delivery against an approved PRO.
 *
 * Records the supplier's delivery note and invoice numbers, and for every line what arrived, what was
 * rejected (leakage, damage, ...) with the reason, and the storekeeper's comment. Only the accepted
 * quantity goes into stock; the backend creates the GRN.
 */
export function ReceiveProModal({ proId, onClose, onReceived }: ReceiveProModalProps) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [documents, setDocuments] = useState(EMPTY_DOCUMENTS)
  const [lines, setLines] = useState<Record<string, LineInput>>({})

  const { data: pro, isLoading, error } = useQuery({
    queryKey: ['pro-details', String(proId)],
    queryFn: () => apiClient.getProById(proId),
  })

  const items: any[] = pro?.items ?? []
  const lineFor = (productId: string) => lines[productId] ?? EMPTY_LINE
  const updateLine = (productId: string, patch: Partial<LineInput>) =>
    setLines(prev => ({ ...prev, [productId]: { ...(prev[productId] ?? EMPTY_LINE), ...patch } }))

  // Per-line problems, keyed by product id
  const lineErrors: Record<string, string> = {}
  for (const item of items) {
    const productId = String(item.product)
    const line = lineFor(productId)
    const received = toNumber(line.received)
    const rejected = toNumber(line.rejected)
    const outstanding = Number(item.quantity_remaining ?? item.quantity) || 0
    if (received < 0 || rejected < 0) lineErrors[productId] = 'Quantities cannot be negative'
    else if (received > outstanding) lineErrors[productId] = `Only ${outstanding} outstanding on this line`
    else if (rejected > received) lineErrors[productId] = 'Rejected cannot exceed received'
    else if (rejected > 0 && !line.category) lineErrors[productId] = 'Choose why goods were rejected'
  }

  const linesToSend = items
    .map(item => ({ item, line: lineFor(String(item.product)) }))
    .filter(({ line }) => toNumber(line.received) > 0)

  const totalReceived = linesToSend.reduce((sum, { line }) => sum + toNumber(line.received), 0)
  const totalRejected = linesToSend.reduce((sum, { line }) => sum + toNumber(line.rejected), 0)
  const acceptedValue = linesToSend.reduce(
    (sum, { item, line }) => sum + (toNumber(line.received) - toNumber(line.rejected)) * (Number(item.unit_price) || 0),
    0,
  )
  const hasErrors = Object.keys(lineErrors).length > 0

  const receiveMutation = useMutation({
    mutationFn: () =>
      apiClient.receivePro(proId, {
        supplier_delivery_note: documents.supplier_delivery_note.trim() || undefined,
        supplier_invoice_number: documents.supplier_invoice_number.trim() || undefined,
        vehicle_number: documents.vehicle_number.trim() || undefined,
        driver_name: documents.driver_name.trim() || undefined,
        driver_phone: documents.driver_phone.trim() || undefined,
        notes: documents.notes.trim() || undefined,
        items: linesToSend.map(({ item, line }) => {
          const rejected = toNumber(line.rejected)
          return {
            product_id: Number(item.product),
            quantity_received: toNumber(line.received),
            quantity_rejected: rejected,
            rejection_category: rejected > 0 && line.category ? line.category : undefined,
            rejection_reason: rejected > 0 ? line.reason.trim() || undefined : undefined,
            notes: line.notes.trim() || undefined,
            batch_number: line.batch.trim() || undefined,
          }
        }),
      }),
    onSuccess: (result: any) => {
      queryClient.invalidateQueries({ queryKey: ['pros-for-receive'] })
      queryClient.invalidateQueries({ queryKey: ['pro-details'] })
      addToast({
        type: 'success',
        title: 'Goods received',
        message: result?.grn_number ? `${result.grn_number} created` : 'GRN created',
      })
      onReceived?.(result)
      onClose()
    },
    onError: (err: any) => {
      addToast({ type: 'error', title: 'Could not receive goods', message: err?.message || 'Please try again' })
    },
  })

  const inputClass = 'w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-green-500'

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Receive goods{pro?.pro_number ? ` - ${pro.pro_number}` : ''}</h3>
            <p className="text-sm text-gray-500">Record the delivery against the supplier's delivery note and invoice</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading PRO...
          </div>
        ) : error || !pro ? (
          <div className="py-16 text-center text-gray-500">Could not load this PRO</div>
        ) : (
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-lg text-sm">
              <div>
                <div className="text-gray-500">Supplier</div>
                <div className="font-medium text-gray-900">{pro.supplier_record_name || pro.supplier || '-'}</div>
              </div>
              <div>
                <div className="text-gray-500">Warehouse</div>
                <div className="font-medium text-gray-900">{pro.delivery_location_name || '-'}</div>
              </div>
              <div>
                <div className="text-gray-500">PRO total</div>
                <div className="font-medium text-gray-900">{formatCurrency(Number(pro.total_amount) || 0)}</div>
              </div>
              <div>
                <div className="text-gray-500">Status</div>
                <div className="font-medium text-gray-900 capitalize">{String(pro.status || '').replace(/_/g, ' ')}</div>
              </div>
            </div>

            <div>
              <h4 className="font-medium text-gray-900 mb-3">Delivery documents</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="block text-sm">
                  <span className="text-gray-700">Delivery note no.</span>
                  <input className={inputClass} value={documents.supplier_delivery_note}
                    onChange={e => setDocuments({ ...documents, supplier_delivery_note: e.target.value })} />
                </label>
                <label className="block text-sm">
                  <span className="text-gray-700">Supplier invoice no.</span>
                  <input className={inputClass} value={documents.supplier_invoice_number}
                    onChange={e => setDocuments({ ...documents, supplier_invoice_number: e.target.value })} />
                </label>
                <label className="block text-sm">
                  <span className="text-gray-700">Vehicle no.</span>
                  <input className={inputClass} value={documents.vehicle_number}
                    onChange={e => setDocuments({ ...documents, vehicle_number: e.target.value })} />
                </label>
                <label className="block text-sm">
                  <span className="text-gray-700">Driver name</span>
                  <input className={inputClass} value={documents.driver_name}
                    onChange={e => setDocuments({ ...documents, driver_name: e.target.value })} />
                </label>
                <label className="block text-sm">
                  <span className="text-gray-700">Driver phone</span>
                  <input className={inputClass} value={documents.driver_phone}
                    onChange={e => setDocuments({ ...documents, driver_phone: e.target.value })} />
                </label>
              </div>
            </div>

            <div>
              <h4 className="font-medium text-gray-900 mb-1">Items delivered</h4>
              <p className="text-sm text-gray-500 mb-3">
                Enter what arrived. Anything leaking, damaged or otherwise not taken into stock goes in Rejected, with the reason.
                Only the accepted quantity is added to stock; rejected goods stay outstanding on the PRO.
              </p>
              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                <table className="w-full min-w-[1000px] text-sm">
                  <thead className="bg-gray-50 text-gray-700">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Product</th>
                      <th className="px-3 py-2 text-right font-medium">Ordered</th>
                      <th className="px-3 py-2 text-right font-medium">Received so far</th>
                      <th className="px-3 py-2 text-right font-medium">Outstanding</th>
                      <th className="px-3 py-2 text-right font-medium w-24">Received now</th>
                      <th className="px-3 py-2 text-right font-medium w-24">Rejected</th>
                      <th className="px-3 py-2 text-left font-medium w-44">Rejection reason</th>
                      <th className="px-3 py-2 text-left font-medium w-64">Comment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-3 py-8 text-center text-gray-500">No items on this PRO</td>
                      </tr>
                    ) : (
                      items.map(item => {
                        const productId = String(item.product)
                        const line = lineFor(productId)
                        const outstanding = Number(item.quantity_remaining ?? item.quantity) || 0
                        const rejected = toNumber(line.rejected)
                        const lineError = lineErrors[productId]
                        return (
                          <tr key={productId} className={lineError ? 'bg-red-50' : ''}>
                            <td className="px-3 py-2 align-top">
                              <div className="font-medium text-gray-900">{item.product_name}</div>
                              <div className="text-xs text-gray-500">{item.product_code}</div>
                              {lineError && (
                                <div className="flex items-center gap-1 text-xs text-red-600 mt-1">
                                  <AlertTriangle className="w-3 h-3" /> {lineError}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right align-top">{Number(item.quantity) || 0}</td>
                            <td className="px-3 py-2 text-right align-top">{Number(item.quantity_delivered) || 0}</td>
                            <td className="px-3 py-2 text-right align-top font-medium">{outstanding}</td>
                            <td className="px-3 py-2 align-top">
                              <input type="number" min="0" max={outstanding} step="any" placeholder="0"
                                className={`${inputClass} text-right`} value={line.received} disabled={outstanding <= 0}
                                onChange={e => updateLine(productId, { received: e.target.value })} />
                            </td>
                            <td className="px-3 py-2 align-top">
                              <input type="number" min="0" step="any" placeholder="0"
                                className={`${inputClass} text-right`} value={line.rejected} disabled={!toNumber(line.received)}
                                onChange={e => updateLine(productId, { rejected: e.target.value })} />
                            </td>
                            <td className="px-3 py-2 align-top space-y-1">
                              <select className={inputClass} value={line.category} disabled={rejected <= 0}
                                onChange={e => updateLine(productId, { category: e.target.value as GRNRejectionCategory | '' })}>
                                <option value="">{rejected > 0 ? 'Select reason' : '-'}</option>
                                {GRN_REJECTION_CATEGORIES.map(c => (
                                  <option key={c.value} value={c.value}>{c.label}</option>
                                ))}
                              </select>
                              {rejected > 0 && (
                                <input className={inputClass} placeholder="Details (optional)" value={line.reason}
                                  onChange={e => updateLine(productId, { reason: e.target.value })} />
                              )}
                            </td>
                            <td className="px-3 py-2 align-top space-y-1">
                              <input className={inputClass} placeholder="Comment on this line" value={line.notes}
                                onChange={e => updateLine(productId, { notes: e.target.value })} />
                              <input className={inputClass} placeholder="Batch no. (optional)" value={line.batch}
                                onChange={e => updateLine(productId, { batch: e.target.value })} />
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <label className="block text-sm">
              <span className="text-gray-700">General remarks</span>
              <textarea rows={2} className={inputClass} value={documents.notes}
                onChange={e => setDocuments({ ...documents, notes: e.target.value })} />
            </label>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-t pt-4">
              <div className="text-sm text-gray-700 flex flex-wrap gap-x-6 gap-y-1">
                <span>Received: <strong>{totalReceived}</strong></span>
                <span>Into stock: <strong className="text-green-700">{totalReceived - totalRejected}</strong></span>
                <span>Rejected: <strong className={totalRejected > 0 ? 'text-red-600' : ''}>{totalRejected}</strong></span>
                <span>Accepted value: <strong>{formatCurrency(acceptedValue)}</strong></span>
              </div>
              <div className="flex gap-3 justify-end">
                <button onClick={onClose} disabled={receiveMutation.isPending}
                  className="px-5 py-2 text-gray-600 hover:text-gray-800">
                  Cancel
                </button>
                <button
                  onClick={() => receiveMutation.mutate()}
                  disabled={receiveMutation.isPending || hasErrors || linesToSend.length === 0}
                  className="px-5 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center"
                >
                  {receiveMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <CheckCircle className="w-4 h-4 mr-2" />
                  )}
                  Confirm receipt ({linesToSend.length} {linesToSend.length === 1 ? 'line' : 'lines'})
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
