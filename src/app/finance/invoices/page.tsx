'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileText, Loader2, Search, X } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { usePrompt } from '@/components/ui/ConfirmProvider'
import { useCan } from '@/hooks/usePermissions'
import { booksApi, Invoice } from '@/lib/api/books'
import { formatCurrency, formatDate } from '@/lib/utils'

const STATUS_STYLE: Record<string, string> = {
  issued: 'bg-blue-100 text-blue-800',
  partially_paid: 'bg-amber-100 text-amber-800',
  paid: 'bg-green-100 text-green-800',
  void: 'bg-gray-200 text-gray-600',
}

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Unpaid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'void', label: 'Void' },
]

const n = (v: any) => Number(v ?? 0)

/** Customer invoices - raised automatically when a direct-sale PRF is approved (prices include VAT). */
export default function InvoicesPage() {
  const [status, setStatus] = useState('open')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)

  const { data: summary } = useQuery({ queryKey: ['invoices', 'summary'], queryFn: booksApi.invoiceSummary })
  const { data, isLoading, error } = useQuery({
    queryKey: ['invoices', status, search],
    queryFn: () => booksApi.invoices({ status, search, page_size: 100 }),
  })
  const invoices = data?.results ?? []

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Customer Invoices</h1>
            <p className="text-sm text-gray-600">
              Raised automatically when a direct-sale PRF is approved. Prices include VAT; revenue is recognised when the goods are issued.
            </p>
          </div>
          <Link href="/finance/customer-statement">
            <Button variant="outline"><FileText className="w-4 h-4 mr-2" /> Customer statements</Button>
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Outstanding', value: formatCurrency(n(summary?.outstanding)), sub: `${summary?.open_count ?? 0} unpaid invoices`, tone: 'text-blue-700' },
            { label: 'Overdue', value: formatCurrency(n(summary?.overdue)), sub: `${summary?.overdue_count ?? 0} past due date`, tone: 'text-red-700' },
            { label: 'Invoiced this month', value: formatCurrency(n(summary?.invoiced_this_month)), sub: 'Including VAT', tone: 'text-gray-900' },
            { label: 'Output VAT this month', value: formatCurrency(n(summary?.vat_this_month)), sub: 'Owed to FIRS', tone: 'text-amber-700' },
          ].map((card) => (
            <div key={card.label} className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="text-sm text-gray-600">{card.label}</p>
              <p className={`text-xl font-bold ${card.tone}`}>{card.value}</p>
              <p className="text-xs text-gray-500">{card.sub}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-md border border-gray-200 overflow-hidden">
            {FILTERS.map((f) => (
              <button key={f.value} type="button" onClick={() => setStatus(f.value)}
                className={`px-3 py-2 text-sm ${status === f.value ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Invoice, customer or PRF..."
              className="pl-9 pr-3 py-2 border border-gray-300 rounded-md text-sm w-72" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {isLoading ? (
            <div className="p-10 text-center text-gray-500 flex items-center justify-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Loading invoices...</div>
          ) : error ? (
            <div className="p-10 text-center text-red-600">{(error as any)?.message || 'Could not load invoices.'}</div>
          ) : invoices.length === 0 ? (
            <div className="p-10 text-center text-gray-500">No invoices here.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Invoice</th>
                    <th className="px-4 py-3 text-left font-semibold">Customer</th>
                    <th className="px-4 py-3 text-left font-semibold">Date</th>
                    <th className="px-4 py-3 text-left font-semibold">Due</th>
                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                    <th className="px-4 py-3 text-right font-semibold">Balance</th>
                    <th className="px-4 py-3 text-center font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setOpenId(inv.id)}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-primary-700">{inv.invoice_number}</div>
                        <div className="text-xs text-gray-500">{inv.prf_number}</div>
                      </td>
                      <td className="px-4 py-3 text-gray-900">{inv.customer_name}</td>
                      <td className="px-4 py-3 text-gray-600">{formatDate(inv.invoice_date)}</td>
                      <td className={`px-4 py-3 ${inv.is_overdue ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                        {formatDate(inv.due_date)}{inv.is_overdue && ' · overdue'}
                      </td>
                      <td className="px-4 py-3 text-right">{formatCurrency(n(inv.total))}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatCurrency(n(inv.balance_due))}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_STYLE[inv.status]}`}>{inv.status_display}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {openId !== null && <InvoiceDetail id={openId} onClose={() => setOpenId(null)} />}
    </AppLayout>
  )
}

function InvoiceDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const can = useCan()
  const askFor = usePrompt()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const [downloading, setDownloading] = useState(false)
  const { data: inv, isLoading } = useQuery({ queryKey: ['invoice', id], queryFn: () => booksApi.invoice(id) })

  const voidMutation = useMutation({
    mutationFn: (reason: string) => booksApi.voidInvoice(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
      queryClient.invalidateQueries({ queryKey: ['invoice', id] })
      addToast({ type: 'success', title: 'Invoice voided', message: 'Its ledger entries were reversed.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not void', message: err?.message || 'Please try again.' }),
  })

  const download = async (invoice: Invoice) => {
    setDownloading(true)
    try {
      await booksApi.invoicePdf(invoice)
    } catch (err: any) {
      addToast({ type: 'error', title: 'Could not download', message: err?.message || 'Please try again.' })
    } finally {
      setDownloading(false)
    }
  }

  const askVoid = async () => {
    const reason = await askFor({
      title: 'Void invoice',
      message: `Void ${inv?.invoice_number}? Its ledger entries will be reversed. Only unpaid invoices can be voided.`,
      placeholder: 'Reason',
      required: true,
      confirmText: 'Void invoice',
    })
    if (reason) voidMutation.mutate(reason)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl my-8">
        <div className="flex items-center justify-between p-5 border-b">
          <div>
            <h2 className="text-lg font-semibold">{inv?.invoice_number ?? 'Invoice'}</h2>
            {inv && <p className="text-sm text-gray-600">{inv.customer_name} · {inv.prf_number}</p>}
          </div>
          <div className="flex items-center gap-2">
            {inv && (
              <Button size="sm" variant="outline" disabled={downloading} onClick={() => download(inv)}>
                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 mr-1" />} PDF
              </Button>
            )}
            {inv && inv.status !== 'void' && inv.payments.length === 0 && can('accounts.void_invoice') && (
              <Button size="sm" variant="outline" onClick={askVoid} disabled={voidMutation.isPending}>Void</Button>
            )}
            <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700" aria-label="Close"><X className="w-5 h-5" /></button>
          </div>
        </div>
        {isLoading || !inv ? (
          <div className="p-10 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
        ) : (
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <Info label="Invoice date" value={formatDate(inv.invoice_date)} />
              <Info label="Due date" value={formatDate(inv.due_date)} />
              <Info label="Status" value={inv.status_display} />
              <Info label="Revenue" value={inv.revenue_recognised ? 'Recognised (goods issued)' : 'Deferred until goods issue'} />
            </div>
            {inv.status === 'void' && <p className="text-sm text-red-600">Voided: {inv.void_reason}</p>}
            <table className="w-full text-sm border rounded">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left">Item</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Unit price</th>
                  <th className="px-3 py-2 text-right">Net</th>
                  <th className="px-3 py-2 text-right">VAT</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {inv.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2">{l.description}</td>
                    <td className="px-3 py-2 text-right">{n(l.quantity)}</td>
                    <td className="px-3 py-2 text-right">{formatCurrency(n(l.unit_price))}</td>
                    <td className="px-3 py-2 text-right">{formatCurrency(n(l.net_amount))}</td>
                    <td className="px-3 py-2 text-right">{formatCurrency(n(l.vat_amount))}</td>
                    <td className="px-3 py-2 text-right font-medium">{formatCurrency(n(l.total))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ml-auto max-w-xs space-y-1 text-sm">
              <Row label="Subtotal (excl. VAT)" value={inv.subtotal} />
              <Row label={`VAT @ ${n(inv.vat_rate)}%`} value={inv.vat_amount} />
              <Row label="Total" value={inv.total} bold />
              <Row label="Paid" value={inv.amount_paid} />
              <Row label="Balance due" value={inv.balance_due} bold />
            </div>
            <div>
              <h3 className="text-sm font-semibold mb-2">Payments applied</h3>
              {inv.payments.length === 0 ? (
                <p className="text-sm text-gray-500">None yet. Approved customer lodgements are applied automatically.</p>
              ) : (
                <ul className="text-sm divide-y border rounded">
                  {inv.payments.map((p) => (
                    <li key={p.id} className="px-3 py-2 flex justify-between">
                      <span>{formatDate(p.payment_date)} · {p.lodgement_number} {p.reference && `· ${p.reference}`}</span>
                      <span className="font-medium">{formatCurrency(n(p.amount))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link href={`/finance/customer-statement?customer=${inv.customer}`} className="text-sm text-primary-700 hover:underline">
              View {inv.customer_name}&apos;s statement →
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded p-2">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="font-medium text-gray-900">{value}</p>
    </div>
  )
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? 'font-semibold border-t pt-1' : ''}`}>
      <span className="text-gray-600">{label}</span>
      <span>{formatCurrency(n(value))}</span>
    </div>
  )
}
