'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Printer, XCircle, Loader2, AlertTriangle } from 'lucide-react'
import apiClient from '@/lib/apiClient'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useToast } from '@/components/ui/Toast'
import {
  downloadBlob,
  fetchPdf,
  openBlobInNewTab,
  orderDocumentPath,
  type OrderDocumentKind,
  type OrderDocumentSource,
} from '@/lib/api/operations'

interface Props {
  source: OrderDocumentSource
  id: string
  kind: OrderDocumentKind
  onClose: () => void
}

interface DocLine {
  key: string
  code: string
  name: string
  quantity: number
  unitPrice: number
  amount: number
}

const num = (v: any) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

// PRF items come from PRFItemNestedSerializer; PRO items from PROItemNestedSerializer or, for
// imported PROs, from order_snapshot (keys vary) - read each with fallbacks.
function toLines(source: OrderDocumentSource, items: any[]): DocLine[] {
  return (items || []).map((item: any, index: number) => {
    if (source === 'prf') {
      const quantity = num(item.quantity_approved ?? item.quantity_requested)
      const unitPrice = num(item.unit_price_estimate)
      return {
        key: String(item.id ?? index),
        code: item.product_code || '',
        name: item.product_name || '',
        quantity,
        unitPrice,
        amount: item.total_estimate != null ? num(item.total_estimate) : quantity * unitPrice,
      }
    }
    const quantity = num(item.quantity ?? item.qty)
    const unitPrice = num(item.unit_price ?? item.price)
    return {
      key: String(item.id ?? index),
      code: item.product_code || item.code || '',
      name: item.product_name || item.name || item.product || '',
      quantity,
      unitPrice,
      amount: item.total_price != null ? num(item.total_price) : quantity * unitPrice,
    }
  })
}

export function OrderDocumentModal({ source, id, kind, onClose }: Props) {
  const { addToast } = useToast()
  const [busy, setBusy] = useState<'download' | 'print' | null>(null)

  const { data: doc, isLoading, error } = useQuery({
    queryKey: ['storekeeper-document', source, id],
    queryFn: () => (source === 'prf' ? apiClient.getPrfById(id) : apiClient.getProById(id)),
  })

  const title = kind === 'invoice' ? 'Invoice' : 'Waybill'
  const lines = doc ? toLines(source, doc.items) : []
  const linesTotal = lines.reduce((sum, l) => sum + l.amount, 0)

  // Party and numbers per source document
  const isPrf = source === 'prf'
  const orderNumber: string = doc ? (isPrf ? doc.prf_number : doc.pro_number) : ''
  const documentNumber: string = doc
    ? isPrf
      ? (kind === 'invoice' ? doc.invoice_number : doc.waybill_number) || doc.prf_number
      : doc.pro_number
    : ''
  const partyLabel = isPrf ? (kind === 'invoice' ? 'Bill To' : 'Deliver To') : 'Supplier'
  const partyName: string = doc ? (isPrf ? doc.customer_name || doc.department || '-' : doc.supplier || '-') : ''
  const partyLines: string[] = doc
    ? isPrf
      ? [doc.delivery_location_name].filter(Boolean)
      : [doc.supplier_contact, doc.supplier_email, doc.supplier_phone].filter(Boolean)
    : []
  const deliveryLines: string[] = doc
    ? [doc.delivery_location_name, isPrf ? null : doc.delivery_address].filter(Boolean)
    : []
  const documentDate = doc ? doc.approved_at || doc.created_at : null
  const total = doc ? (isPrf ? num(doc.estimated_total) || linesTotal : num(doc.total_amount) || linesTotal) : 0

  const runPdf = async (mode: 'download' | 'print') => {
    setBusy(mode)
    try {
      const { blob, filename } = await fetchPdf(orderDocumentPath(source, id, kind))
      if (mode === 'download') {
        const name = filename || `${title}_${documentNumber || id}.pdf`
        downloadBlob(blob, name)
        addToast({ type: 'success', title: `${title} downloaded`, message: name })
      } else {
        openBlobInNewTab(blob)
      }
    } catch (err: any) {
      addToast({ type: 'error', title: 'Error', message: err?.message || `Failed to generate ${title.toLowerCase()}` })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-4 sm:p-6 max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-semibold text-gray-900">
            {title} {documentNumber ? `#${documentNumber}` : ''}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <XCircle className="w-6 h-6" />
          </button>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-gray-500">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2" />
            Loading {isPrf ? 'PRF' : 'PRO'} details...
          </div>
        ) : error || !doc ? (
          <div className="py-12 text-center">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto mb-2" />
            <p className="text-red-600">{(error as any)?.message || `Failed to load ${isPrf ? 'PRF' : 'PRO'} details`}</p>
          </div>
        ) : (
          <div className="bg-white border rounded-lg p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-6">
              <div>
                <div className="text-2xl font-bold text-orange-600 mb-1">MOFAD</div>
                <div className="text-sm text-gray-600">Energy Solutions Limited</div>
              </div>
              <div className="sm:text-right">
                <div className="text-lg font-semibold">{title}</div>
                <div className="text-sm text-gray-600">
                  {isPrf ? 'PRF' : 'PRO'}: {orderNumber}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">{partyLabel}:</h4>
                <p className="text-gray-700">{partyName}</p>
                {partyLines.map((line, i) => (
                  <p key={i} className="text-gray-700">{line}</p>
                ))}
              </div>
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">{isPrf ? 'Issued From' : 'Deliver To'}:</h4>
                {deliveryLines.length > 0 ? (
                  deliveryLines.map((line, i) => <p key={i} className="text-gray-700">{line}</p>)
                ) : (
                  <p className="text-gray-500">Not specified</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6 text-sm">
              <div>
                <span className="text-gray-500">{title} No:</span>
                <div className="font-medium">{documentNumber || '-'}</div>
              </div>
              <div>
                <span className="text-gray-500">Date:</span>
                <div className="font-medium">{documentDate ? formatDateTime(documentDate) : '-'}</div>
              </div>
              <div>
                <span className="text-gray-500">Status:</span>
                <div className="font-medium capitalize">{String(doc.status || '-').replace(/_/g, ' ')}</div>
              </div>
              <div>
                <span className="text-gray-500">Items:</span>
                <div className="font-medium">{lines.length}</div>
              </div>
            </div>

            <div className="mb-6 overflow-x-auto">
              <table className="w-full border">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="border p-3 text-left text-sm font-semibold">Product Code</th>
                    <th className="border p-3 text-left text-sm font-semibold">Description</th>
                    <th className="border p-3 text-right text-sm font-semibold">Quantity</th>
                    {kind === 'invoice' && (
                      <>
                        <th className="border p-3 text-right text-sm font-semibold">Price/Unit</th>
                        <th className="border p-3 text-right text-sm font-semibold">Amount</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={kind === 'invoice' ? 5 : 3} className="border p-4 text-center text-gray-500">
                        No items on this {isPrf ? 'PRF' : 'PRO'}
                      </td>
                    </tr>
                  ) : (
                    lines.map((line) => (
                      <tr key={line.key}>
                        <td className="border p-3">{line.code || '-'}</td>
                        <td className="border p-3">{line.name || '-'}</td>
                        <td className="border p-3 text-right">{line.quantity.toLocaleString()}</td>
                        {kind === 'invoice' && (
                          <>
                            <td className="border p-3 text-right">{formatCurrency(line.unitPrice)}</td>
                            <td className="border p-3 text-right">{formatCurrency(line.amount)}</td>
                          </>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {kind === 'invoice' ? (
              <div className="flex justify-end mb-6">
                <div className="w-full sm:w-72">
                  {!isPrf && (
                    <>
                      <div className="flex justify-between py-1">
                        <span>Subtotal:</span>
                        <span>{formatCurrency(num(doc.subtotal) || linesTotal)}</span>
                      </div>
                      {num(doc.tax_amount) > 0 && (
                        <div className="flex justify-between py-1">
                          <span>Tax:</span>
                          <span>{formatCurrency(num(doc.tax_amount))}</span>
                        </div>
                      )}
                      {num(doc.discount_amount) > 0 && (
                        <div className="flex justify-between py-1">
                          <span>Discount:</span>
                          <span>-{formatCurrency(num(doc.discount_amount))}</span>
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex justify-between py-2 border-t font-semibold">
                    <span>Total:</span>
                    <span>{formatCurrency(total)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
                <div>
                  <h4 className="font-semibold text-gray-900 mb-2">Delivered By:</h4>
                  <div className="border border-gray-300 p-3 rounded">
                    <p>Sign:</p>
                    <div className="h-12"></div>
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 mb-2">Received By:</h4>
                  <div className="border border-gray-300 p-3 rounded">
                    <p>Sign:</p>
                    <div className="h-12"></div>
                  </div>
                </div>
              </div>
            )}

            {doc.approved_by_name && (
              <div className="text-center text-sm text-gray-600 mb-6">
                <p><strong>Approved by: {doc.approved_by_name}</strong></p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-center gap-3">
              <button
                className="px-6 py-2 bg-orange-500 text-white rounded hover:bg-orange-600 disabled:opacity-60"
                onClick={() => runPdf('download')}
                disabled={busy !== null}
              >
                {busy === 'download' ? <Loader2 className="w-4 h-4 inline mr-2 animate-spin" /> : <Download className="w-4 h-4 inline mr-2" />}
                Download {title} PDF
              </button>
              <button
                className="px-6 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-60"
                onClick={() => runPdf('print')}
                disabled={busy !== null}
              >
                {busy === 'print' ? <Loader2 className="w-4 h-4 inline mr-2 animate-spin" /> : <Printer className="w-4 h-4 inline mr-2" />}
                Open / Print {title}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default OrderDocumentModal
