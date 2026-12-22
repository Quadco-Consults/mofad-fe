'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Download, Eye, FileText, Loader2, Search, Send, X } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useCan } from '@/hooks/usePermissions'
import { booksApi, Invoice, NrsStatus } from '@/lib/api/books'
import { formatCurrency, formatDate } from '@/lib/utils'

const STATUS_STYLE: Record<string, string> = {
  issued: 'bg-blue-100 text-blue-800',
  partially_paid: 'bg-amber-100 text-amber-800',
  paid: 'bg-green-100 text-green-800',
  credited: 'bg-purple-100 text-purple-800',
  void: 'bg-gray-200 text-gray-600',
}

const NRS_STYLE: Record<NrsStatus, string> = {
  not_sent: 'bg-gray-100 text-gray-700',
  pending: 'bg-blue-100 text-blue-800',
  accepted: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-700',
}

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Unpaid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'credited', label: 'Credited' },
  { value: 'void', label: 'Void' },
]

const n = (v: any) => Number(v ?? 0)

/** Customer invoices - raised automatically when a direct-sale PRF is approved (prices include VAT). */
export default function InvoicesPage() {
  const [status, setStatus] = useState('open')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)
  const { addToast } = useToast()
  const preview = (inv: Invoice) => booksApi.previewInvoice(inv).catch((err: any) =>
    addToast({ type: 'error', title: 'Could not open the invoice', message: err?.message || 'Please try again.' }))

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
            { label: 'Output VAT this month', value: formatCurrency(n(summary?.vat_this_month)), sub: 'Owed to NRS, less credit notes', tone: 'text-amber-700' },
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
                    <th className="px-4 py-3 text-center font-semibold">NRS</th>
                    <th className="px-4 py-3" />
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
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${NRS_STYLE[inv.nrs_status]}`}>{inv.nrs_status_display}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" title="Preview invoice" aria-label={`Preview ${inv.invoice_number}`}
                          onClick={(e) => { e.stopPropagation(); preview(inv) }}
                          className="p-1.5 rounded-md text-gray-500 hover:text-primary-700 hover:bg-primary-50">
                          <Eye className="w-4 h-4" />
                        </button>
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
  const { addToast } = useToast()
  const [downloading, setDownloading] = useState<string | null>(null)
  const [crediting, setCrediting] = useState(false)
  const { data: inv, isLoading } = useQuery({ queryKey: ['invoice', id], queryFn: () => booksApi.invoice(id) })

  const download = async (key: string, run: () => Promise<any>) => {
    setDownloading(key)
    try {
      await run()
    } catch (err: any) {
      addToast({ type: 'error', title: 'Could not open', message: err?.message || 'Please try again.' })
    } finally {
      setDownloading(null)
    }
  }

  const canCredit = inv && ['issued', 'partially_paid'].includes(inv.status) && n(inv.balance_due) > 0 && can('accounts.void_invoice')
  const queryClient = useQueryClient()
  const sendMutation = useMutation({
    mutationFn: (target: { kind: 'invoice' | 'credit'; id: number }) =>
      target.kind === 'invoice' ? booksApi.sendInvoiceToNrs(target.id) : booksApi.sendCreditNoteToNrs(target.id),
    onSuccess: (doc: any) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
      queryClient.invalidateQueries({ queryKey: ['invoice', id] })
      if (doc?.nrs_status === 'accepted') addToast({ type: 'success', title: 'Validated by the NRS', message: doc.irn })
      else addToast({ type: 'warning', title: doc?.nrs_status_display || 'Not sent', message: doc?.nrs_error || 'See the NRS panel.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not send', message: err?.message || 'Please try again.' }),
  })
  const canSend = can('accounts.void_invoice')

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
              <>
                <Button size="sm" disabled={downloading !== null} onClick={() => download('preview', () => booksApi.previewInvoice(inv))}>
                  {downloading === 'preview' ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Eye className="w-4 h-4 mr-1" />} Preview
                </Button>
                <Button size="sm" variant="outline" title="Download PDF" disabled={downloading !== null} onClick={() => download('invoice', () => booksApi.invoicePdf(inv))}>
                  {downloading === 'invoice' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                </Button>
              </>
            )}
            {canCredit && (
              <Button size="sm" variant="outline" onClick={() => setCrediting(true)}>Credit note</Button>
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
            <NrsPanel doc={inv} sending={sendMutation.isPending}
              onSend={canSend && inv.status !== 'void' && inv.nrs_status !== 'accepted' ? () => sendMutation.mutate({ kind: 'invoice', id: inv.id }) : undefined} />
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
                    <td className="px-3 py-2">
                      {l.description}
                      <span className="block text-xs text-gray-500">HS {l.hs_code || '—'}{n(l.credited_quantity) > 0 && ` · ${n(l.credited_quantity)} credited`}</span>
                    </td>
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
              {n(inv.amount_credited) > 0 && <Row label="Credited" value={inv.amount_credited} />}
              <Row label="Paid" value={inv.amount_paid} />
              <Row label="Balance due" value={inv.balance_due} bold />
            </div>
            {inv.credit_notes.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-2">Credit notes</h3>
                <ul className="text-sm divide-y border rounded">
                  {inv.credit_notes.map((c) => (
                    <li key={c.id} className="px-3 py-2 flex items-center justify-between gap-3">
                      <span>
                        <span className="font-medium">{c.credit_note_number}</span> · {formatDate(c.credit_date)} · {c.reason}
                        <span className="block text-xs text-gray-500">IRN {c.irn || 'not yet assigned'}</span>
                        <span className="flex items-center gap-2 mt-1">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${NRS_STYLE[c.nrs_status]}`}>{NRS_LABEL[c.nrs_status]}</span>
                          {c.nrs_error && <span className="text-xs text-red-600">{c.nrs_error}</span>}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        {canSend && c.nrs_status !== 'accepted' && (
                          <Button size="sm" variant="outline" disabled={sendMutation.isPending} title="Send to NRS"
                            onClick={() => sendMutation.mutate({ kind: 'credit', id: c.id })}>
                            <Send className="w-4 h-4" />
                          </Button>
                        )}
                        <span className="font-medium">{formatCurrency(n(c.total))}</span>
                        <Button size="sm" variant="outline" title="Preview credit note" disabled={downloading !== null}
                          onClick={() => download(`cnp-${c.id}`, () => booksApi.previewCreditNote(c))}>
                          {downloading === `cnp-${c.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                        </Button>
                        <Button size="sm" variant="outline" title="Download PDF" disabled={downloading !== null}
                          onClick={() => download(`cn-${c.id}`, () => booksApi.creditNotePdf(c))}>
                          {downloading === `cn-${c.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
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
      {crediting && inv && <CreditNoteDialog invoice={inv} onClose={() => setCrediting(false)} />}
    </div>
  )
}

const NRS_LABEL: Record<NrsStatus, string> = {
  not_sent: 'Not sent', pending: 'Waiting to send', accepted: 'Validated by NRS', rejected: 'Rejected by NRS',
}

function NrsPanel({ doc, onSend, sending }: { doc: Invoice; onSend?: () => void; sending?: boolean }) {
  const problems = doc.nrs_problems ?? []
  return (
    <div className="border rounded-lg p-3 text-sm space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-gray-500">NRS e-invoice · IRN</p>
          <p className="font-mono font-medium break-all">{doc.irn || 'Not yet assigned (set the NRS service ID under Finance → E-invoicing)'}</p>
        </div>
        <span className="flex items-center gap-2">
          <span className={`px-2 py-1 rounded-full text-xs font-medium ${NRS_STYLE[doc.nrs_status]}`}>{doc.nrs_status_display}</span>
          {onSend && (
            <Button size="sm" variant="outline" onClick={onSend} disabled={sending}>
              {sending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Send className="w-4 h-4 mr-1" />}
              {doc.nrs_status === 'not_sent' ? 'Send to NRS' : 'Resend'}
            </Button>
          )}
        </span>
      </div>
      {doc.nrs_status === 'accepted' && (
        <p className="text-xs text-green-700">
          Validated {doc.nrs_validated_at ? formatDate(doc.nrs_validated_at) : ''}. {doc.nrs_qr ? 'The NRS QR code is printed on the PDF.' : ''}
          {doc.nrs_payment_status && ` Payment status reported: ${doc.nrs_payment_status}.`}
        </p>
      )}
      {doc.nrs_error && <p className="text-xs text-red-600">{doc.nrs_error}</p>}
      {doc.nrs_attempts > 0 && doc.nrs_status !== 'accepted' && (
        <p className="text-xs text-gray-500">{doc.nrs_attempts} attempt{doc.nrs_attempts === 1 ? '' : 's'}{doc.nrs_last_attempt_at ? `, last ${formatDate(doc.nrs_last_attempt_at)}` : ''}. Retried automatically.</p>
      )}
      {problems.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded p-2">
          <p className="flex items-center gap-1 text-xs font-medium text-amber-800"><AlertTriangle className="w-3.5 h-3.5" /> Needed before the NRS will accept it</p>
          <ul className="list-disc pl-5 text-xs text-amber-900">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Credit part or all of what is still owed: per-line quantities, defaulting to everything left. */
function CreditNoteDialog({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const left = (l: Invoice['lines'][number]) => n(l.quantity) - n(l.credited_quantity)
  const [qty, setQty] = useState<Record<number, string>>(
    () => Object.fromEntries(invoice.lines.map((l) => [l.id, String(left(l))])))
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  const unit = (l: Invoice['lines'][number]) => n(l.unit_price)
  const total = invoice.lines.reduce((sum, l) => sum + Math.min(n(qty[l.id]), left(l)) * unit(l), 0)

  const create = useMutation({
    mutationFn: () => booksApi.creditNote(invoice.id, {
      reason: reason.trim(),
      lines: Object.fromEntries(invoice.lines.map((l) => [String(l.id), n(qty[l.id])]).filter(([, q]) => Number(q) > 0)),
    }),
    onSuccess: (note) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
      queryClient.invalidateQueries({ queryKey: ['invoice', invoice.id] })
      addToast({ type: 'success', title: `Credit note ${note.credit_note_number}`, message: `${formatCurrency(n(note.total))} credited on ${invoice.invoice_number}.` })
      onClose()
    },
    onError: (err: any) => setError(err?.message || 'Could not issue the credit note.'),
  })

  const submit = () => {
    setError('')
    if (!reason.trim()) return setError('Give a reason for the credit note.')
    const bad = invoice.lines.find((l) => n(qty[l.id]) < 0 || n(qty[l.id]) > left(l))
    if (bad) return setError(`${bad.description}: enter between 0 and ${left(bad)}.`)
    if (total <= 0) return setError('Enter a quantity to credit.')
    create.mutate()
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-xl">
        <div className="p-5 border-b">
          <h3 className="text-lg font-semibold">Credit note on {invoice.invoice_number}</h3>
          <p className="text-sm text-gray-600">
            Reduces what {invoice.customer_name} owes. It is reported to the NRS like an invoice and can&apos;t be undone.
            Up to {formatCurrency(n(invoice.balance_due))} can be credited.
          </p>
        </div>
        <div className="p-5 space-y-4">
          <table className="w-full text-sm">
            <thead className="text-gray-600">
              <tr><th className="text-left py-1">Item</th><th className="text-right py-1">Left</th><th className="text-right py-1 w-28">Credit qty</th></tr>
            </thead>
            <tbody className="divide-y">
              {invoice.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2">{l.description}<span className="block text-xs text-gray-500">{formatCurrency(unit(l))} each</span></td>
                  <td className="py-2 text-right">{left(l)}</td>
                  <td className="py-2 text-right">
                    <input type="number" min="0" max={left(l)} step="any" disabled={left(l) <= 0}
                      className="w-24 border border-gray-300 rounded-md px-2 py-1 text-right"
                      value={qty[l.id] ?? ''} onChange={(e) => setQty((prev) => ({ ...prev, [l.id]: e.target.value }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Reason <span className="text-red-500">*</span></span>
            <textarea rows={2} className="w-full border border-gray-300 rounded-md px-3 py-2" value={reason}
              onChange={(e) => setReason(e.target.value)} placeholder="e.g. Two cartons returned damaged" />
          </label>
          <div className="flex justify-between text-sm font-semibold"><span>Credit (incl. VAT)</span><span>{formatCurrency(total)}</span></div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 p-5 border-t">
          <Button variant="outline" onClick={onClose} disabled={create.isPending}>Cancel</Button>
          <Button onClick={submit} disabled={create.isPending}>
            {create.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Issue credit note
          </Button>
        </div>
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
