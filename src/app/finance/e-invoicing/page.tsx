'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle, CheckCircle2, Circle, Download, Eye, FileKey, Loader2, Play, PlugZap, Save, Search, Send,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { useCan } from '@/hooks/usePermissions'
import {
  booksApi, EInvoiceRow, EInvoicingMode, EInvoicingOverview, FinanceSettings, NrsStatus, TaxClass,
} from '@/lib/api/books'
import { formatCurrency, formatDate } from '@/lib/utils'

const inputClass = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm'

/** NRS state codes (resources/states). */
const NG_STATES: [string, string][] = [
  ['NG-AB', 'Abia'], ['NG-AD', 'Adamawa'], ['NG-AK', 'Akwa Ibom'], ['NG-AN', 'Anambra'], ['NG-BA', 'Bauchi'],
  ['NG-BY', 'Bayelsa'], ['NG-BE', 'Benue'], ['NG-BO', 'Borno'], ['NG-CR', 'Cross River'], ['NG-DE', 'Delta'],
  ['NG-EB', 'Ebonyi'], ['NG-ED', 'Edo'], ['NG-EK', 'Ekiti'], ['NG-EN', 'Enugu'], ['NG-FC', 'FCT Abuja'],
  ['NG-GO', 'Gombe'], ['NG-IM', 'Imo'], ['NG-JI', 'Jigawa'], ['NG-KD', 'Kaduna'], ['NG-KN', 'Kano'],
  ['NG-KT', 'Katsina'], ['NG-KE', 'Kebbi'], ['NG-KO', 'Kogi'], ['NG-KW', 'Kwara'], ['NG-LA', 'Lagos'],
  ['NG-NA', 'Nasarawa'], ['NG-NI', 'Niger'], ['NG-OG', 'Ogun'], ['NG-ON', 'Ondo'], ['NG-OS', 'Osun'],
  ['NG-OY', 'Oyo'], ['NG-PL', 'Plateau'], ['NG-RI', 'Rivers'], ['NG-SO', 'Sokoto'], ['NG-TA', 'Taraba'],
  ['NG-YO', 'Yobe'], ['NG-ZA', 'Zamfara'],
]

const NRS_STYLE: Record<NrsStatus, string> = {
  not_sent: 'bg-gray-100 text-gray-700',
  pending: 'bg-blue-100 text-blue-800',
  accepted: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-700',
}
const KIND_LABEL = { invoice: 'Invoice', credit_note: 'Credit note', outlet_sale: 'Lube bay sale' }
const MODE_LABEL: Record<EInvoicingMode, string> = { off: 'Off', sandbox: 'Sandbox', live: 'Live' }

type Tab = 'documents' | 'settings' | 'items'

/**
 * E-invoicing with the NRS (owner, 2026-12-22): direct-sale invoices and credit notes, and lube bay
 * sales to the public, are validated by the NRS (MBS) and carry its IRN and QR code.
 */
export default function EInvoicingPage() {
  const [tab, setTab] = useState<Tab>('documents')
  const can = useCan()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const { data: overview, isLoading } = useQuery({ queryKey: ['einvoicing-overview'], queryFn: booksApi.einvoicingOverview })

  const run = useMutation({
    mutationFn: (includeRejected: boolean) => booksApi.einvoicingRun(includeRejected),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['einvoicing-overview'] })
      queryClient.invalidateQueries({ queryKey: ['einvoices'] })
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
      addToast({ type: r.rejected ? 'warning' : 'success', title: 'Sent',
        message: `${r.accepted} validated, ${r.rejected} rejected, ${r.waiting} still waiting.` })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not send', message: err?.message || 'Please try again.' }),
  })

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">E-invoicing (NRS)</h1>
            <p className="text-sm text-gray-600">
              Direct-sale invoices and credit notes, and lube bay sales to the public, are validated by the Nigeria Revenue
              Service and carry its IRN and QR code. Nothing here holds up a sale.
            </p>
          </div>
          {overview && overview.mode !== 'off' && can('accounts.void_invoice') && (
            <Button onClick={() => run.mutate(false)} disabled={run.isPending}>
              {run.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />} Run now
            </Button>
          )}
        </div>

        {isLoading || !overview ? (
          <div className="p-10 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <Checklist overview={overview} />
            <Counts overview={overview} />
          </div>
        )}

        <div className="border-b flex gap-6 text-sm">
          {([['documents', 'E-invoices'], ['settings', 'Settings'], ['items', 'Items & VAT']] as [Tab, string][]).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setTab(key)}
              className={`pb-2 -mb-px border-b-2 ${tab === key ? 'border-primary-600 text-primary-700 font-medium' : 'border-transparent text-gray-600 hover:text-gray-900'}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'documents' && <Documents onRetryRejected={() => run.mutate(true)} retrying={run.isPending} />}
        {tab === 'settings' && overview && <SettingsTab overview={overview} />}
        {tab === 'items' && <ItemsTab />}
      </div>
    </AppLayout>
  )
}

function Checklist({ overview }: { overview: EInvoicingOverview }) {
  const live = overview.mode === 'live'
  return (
    <div className="xl:col-span-2 bg-white rounded-xl border p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold">Before e-invoices can be sent</h2>
        <span className="text-xs rounded-full border px-2 py-0.5 text-gray-600">Mode: {MODE_LABEL[overview.mode]}</span>
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {overview.checklist.map((c) => {
          const soft = c.warning || (c.live_only && !live)
          return (
            <li key={c.key} className="flex items-start gap-2">
              {c.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-green-600 shrink-0" />
                : soft ? <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-500 shrink-0" />
                  : <Circle className="w-4 h-4 mt-0.5 text-red-500 shrink-0" />}
              <span>
                {c.label}
                {!c.ok && c.detail && <span className="block text-xs text-gray-500">{c.detail}</span>}
                {!c.ok && c.live_only && !live && <span className="block text-xs text-gray-500">Needed for live mode.</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Counts({ overview }: { overview: EInvoicingOverview }) {
  const items = [
    { label: 'Validated by NRS', value: overview.counts.accepted, tone: 'text-green-700' },
    { label: 'Waiting to send', value: overview.counts.pending, tone: 'text-blue-700' },
    { label: 'Missing details', value: overview.counts.missing_details, tone: 'text-amber-700' },
    { label: 'Rejected', value: overview.counts.rejected, tone: 'text-red-700' },
  ]
  return (
    <div className="bg-white rounded-xl border p-4 grid grid-cols-2 gap-3 content-start">
      {items.map((i) => (
        <div key={i.label} className="bg-gray-50 rounded-lg p-3">
          <p className="text-xs text-gray-500">{i.label}</p>
          <p className={`text-2xl font-bold ${i.tone}`}>{i.value}</p>
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ documents
function Documents({ onRetryRejected, retrying }: { onRetryRejected: () => void; retrying: boolean }) {
  const can = useCan()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('')
  const [kind, setKind] = useState('')
  const [search, setSearch] = useState('')
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['einvoices', status, kind, search],
    queryFn: () => booksApi.einvoices({ status, kind, search }),
  })
  const [busy, setBusy] = useState<string | null>(null)

  const send = async (row: EInvoiceRow) => {
    setBusy(row.key)
    try {
      const result: any = row.kind === 'outlet_sale' ? await booksApi.sendOutletSale(row.id)
        : row.kind === 'invoice' ? await booksApi.sendInvoiceToNrs(row.id) : await booksApi.sendCreditNoteToNrs(row.id)
      queryClient.invalidateQueries({ queryKey: ['einvoices'] })
      queryClient.invalidateQueries({ queryKey: ['einvoicing-overview'] })
      if (result?.nrs_status === 'accepted') addToast({ type: 'success', title: 'Validated', message: result.irn })
      else addToast({ type: 'warning', title: result?.nrs_status_display || 'Not sent', message: result?.nrs_error || '' })
    } catch (err: any) {
      addToast({ type: 'error', title: 'Could not send', message: err?.message || 'Please try again.' })
    } finally {
      setBusy(null)
    }
  }

  const download = async (row: EInvoiceRow, preview = false) => {
    setBusy(`${preview ? 'view' : 'pdf'}-${row.key}`)
    try {
      if (row.kind === 'outlet_sale') await (preview ? booksApi.previewOutletReceipt : booksApi.outletReceiptPdf)(row.id, row.number)
      else if (row.kind === 'invoice') {
        const inv = { id: row.id, invoice_number: row.number }
        await (preview ? booksApi.previewInvoice(inv) : booksApi.invoicePdf(inv))
      } else {
        const note = { id: row.id, credit_note_number: row.number }
        await (preview ? booksApi.previewCreditNote(note) : booksApi.creditNotePdf(note))
      }
    } catch (err: any) {
      addToast({ type: 'error', title: 'Could not download', message: err?.message || 'Please try again.' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Number, customer, bay or IRN..."
            className="pl-9 pr-3 py-2 border border-gray-300 rounded-md text-sm w-72" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm">
          <option value="">Every status</option>
          <option value="accepted">Validated by NRS</option>
          <option value="pending">Waiting to send</option>
          <option value="missing_details">Missing details</option>
          <option value="rejected">Rejected</option>
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm">
          <option value="">Every document</option>
          <option value="invoice">Invoices</option>
          <option value="credit_note">Credit notes</option>
          <option value="outlet_sale">Lube bay sales</option>
        </select>
        {status === 'rejected' && can('accounts.void_invoice') && (
          <Button size="sm" variant="outline" onClick={onRetryRejected} disabled={retrying}>Retry all rejected</Button>
        )}
      </div>
      <div className="bg-white rounded-xl border overflow-x-auto">
        {isLoading ? (
          <div className="p-10 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-gray-500">No e-invoices here yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Number</th>
                <th className="px-4 py-3 text-left font-semibold">Date</th>
                <th className="px-4 py-3 text-left font-semibold">Buyer</th>
                <th className="px-4 py-3 text-left font-semibold">Type</th>
                <th className="px-4 py-3 text-right font-semibold">VAT</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.key} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-medium">{r.number}</p>
                    <p className="text-xs text-gray-500">{KIND_LABEL[r.kind]}{r.where && ` · ${r.where}`}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{formatDate(r.date)}</td>
                  <td className="px-4 py-3">
                    {r.buyer}
                    {r.buyer_tin && <p className="text-xs text-gray-500">TIN {r.buyer_tin}</p>}
                  </td>
                  <td className="px-4 py-3 text-xs">{r.invoice_kind}</td>
                  <td className="px-4 py-3 text-right">{formatCurrency(Number(r.vat))}</td>
                  <td className="px-4 py-3 text-right font-medium">{formatCurrency(Number(r.total))}</td>
                  <td className="px-4 py-3 max-w-xs">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${NRS_STYLE[r.nrs_status]}`}>
                      {r.nrs_error.startsWith('Fix before sending') && r.nrs_status === 'pending' ? 'Missing details' : r.nrs_status_display}
                      {r.nrs_status === 'accepted' && r.nrs_cleared_in === 'sandbox' && ' (sandbox)'}
                    </span>
                    {r.irn && <p className="font-mono text-[11px] text-gray-500 mt-1 break-all">{r.irn}</p>}
                    {r.nrs_error && <p className="text-xs text-red-600 mt-1">{r.nrs_error}</p>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <Button size="sm" variant="outline" title="Preview" disabled={busy !== null} onClick={() => download(r, true)}>
                      {busy === `view-${r.key}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                    </Button>
                    <Button size="sm" variant="outline" className="ml-2" title="Download PDF" disabled={busy !== null} onClick={() => download(r)}>
                      {busy === `pdf-${r.key}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    </Button>
                    {r.nrs_status !== 'accepted' && can('accounts.void_invoice') && (
                      <Button size="sm" variant="outline" className="ml-2" title="Send to NRS" disabled={busy !== null} onClick={() => send(r)}>
                        {busy === r.key ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      </Button>
                    )}
                    {r.link.invoice && (
                      <Link href="/finance/invoices" className="ml-2 text-xs text-primary-700 hover:underline">Invoices</Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ settings
function SettingsTab({ overview }: { overview: EInvoicingOverview }) {
  const can = useCan()
  const canEdit = can('accounts.change_financesettings')
  const confirmAction = useConfirm()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const { data: settings } = useQuery({ queryKey: ['finance-settings'], queryFn: booksApi.settings })
  const [form, setForm] = useState<Partial<FinanceSettings>>({})
  const [connection, setConnection] = useState<any>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (settings) setForm(settings)
  }, [settings])
  const set = (key: keyof FinanceSettings) => (value: any) => setForm((prev) => ({ ...prev, [key]: value }))
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['finance-settings'] })
    queryClient.invalidateQueries({ queryKey: ['einvoicing-overview'] })
    queryClient.invalidateQueries({ queryKey: ['einvoices'] })
  }

  const save = useMutation({
    mutationFn: () => booksApi.updateSettings({
      company_tin: form.company_tin, company_address: form.company_address, company_city: form.company_city,
      company_state_code: form.company_state_code, company_lga_code: form.company_lga_code,
      company_postal_zone: form.company_postal_zone, company_email: form.company_email, company_phone: form.company_phone,
      business_description: form.business_description, nrs_business_id: form.nrs_business_id,
      nrs_service_id: form.nrs_service_id, einvoicing_start_date: form.einvoicing_start_date || null,
      nrs_invoice_type_code: form.nrs_invoice_type_code, nrs_credit_note_type_code: form.nrs_credit_note_type_code,
    }),
    onSuccess: () => { refresh(); addToast({ type: 'success', title: 'Saved', message: 'E-invoicing settings updated.' }) },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not save', message: err?.message || 'Please try again.' }),
  })
  const mode = useMutation({
    mutationFn: booksApi.setEinvoicingMode,
    onSuccess: (r) => {
      refresh()
      addToast({ type: 'success', title: `E-invoicing: ${MODE_LABEL[r.mode]}`,
        message: r.mode === 'off' ? 'Nothing is sent.' : `${r.queued} queued${r.requeued ? `, ${r.requeued} sandbox clearances re-sent for real` : ''}.` })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not switch', message: err?.message || 'Please try again.' }),
  })
  const keys = useMutation({
    mutationFn: booksApi.uploadCryptoKeys,
    onSuccess: () => { refresh(); addToast({ type: 'success', title: 'Crypto keys uploaded', message: 'QR codes can now be made.' }) },
    onError: (err: any) => addToast({ type: 'error', title: 'Not uploaded', message: err?.message || 'Please try again.' }),
  })
  const test = useMutation({
    mutationFn: booksApi.testNrsConnection,
    onSuccess: (r) => { setConnection(r); refresh() },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not test', message: err?.message || 'Please try again.' }),
  })

  const chooseMode = async (next: EInvoicingMode) => {
    if (next === overview.mode) return
    const messages: Record<EInvoicingMode, string> = {
      off: 'Stop e-invoicing? Nothing will be sent to the NRS until it is switched on again.',
      sandbox: 'Use the sandbox? Documents are checked and stamped in the app; nothing reaches the NRS.',
      live: 'Go live? Every document from the start date is sent to the NRS, including those only cleared in the sandbox. Invoices can then only be corrected by credit note.',
    }
    const ok = await confirmAction({ title: `E-invoicing: ${MODE_LABEL[next]}`, message: messages[next], confirmText: MODE_LABEL[next] })
    if (ok) mode.mutate(next)
  }

  const onFile = async (file?: File) => {
    if (!file) return
    keys.mutate(await file.text())
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-xl border p-5 space-y-3">
        <h2 className="font-semibold">Mode</h2>
        <div className="inline-flex rounded-md border overflow-hidden">
          {(['off', 'sandbox', 'live'] as EInvoicingMode[]).map((m) => (
            <button key={m} type="button" disabled={!canEdit || mode.isPending} onClick={() => chooseMode(m)}
              className={`px-4 py-2 text-sm ${overview.mode === m ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-500">
          Off: nothing is sent. Sandbox: each document is checked against the NRS schema and stamped in the app, to rehearse.
          Live: documents go to the NRS. Invoices are corrected only by credit note while e-invoicing is on.
        </p>
      </section>

      <section className="bg-white rounded-xl border p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Crypto keys</h2>
            <p className="text-xs text-gray-500">
              crypto_keys.txt from the MBS dashboard (My Account → Manage Cryptographic Keys). It makes the QR code; it is not secret.
            </p>
          </div>
          {canEdit && (
            <>
              <input ref={fileRef} type="file" accept=".txt,.json,text/plain,application/json" className="hidden"
                onChange={(e) => onFile(e.target.files?.[0])} />
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={keys.isPending}>
                {keys.isPending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <FileKey className="w-4 h-4 mr-1" />}
                {settings?.nrs_keys_uploaded_at ? 'Replace crypto_keys.txt' : 'Upload crypto_keys.txt'}
              </Button>
            </>
          )}
        </div>
        <p className="text-sm">{settings?.nrs_keys_uploaded_at ? `Uploaded ${formatDate(settings.nrs_keys_uploaded_at)}.` : 'Not uploaded yet.'}</p>
      </section>

      <section className="bg-white rounded-xl border p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Connection to the NRS</h2>
            <p className="text-xs text-gray-500">
              The API keys are set on the server (NRS_BASE_URL, NRS_API_KEY, NRS_API_SECRET), never here. The test only reads.
            </p>
          </div>
          {canEdit && (
            <Button size="sm" variant="outline" onClick={() => test.mutate()} disabled={test.isPending}>
              {test.isPending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <PlugZap className="w-4 h-4 mr-1" />} Test connection
            </Button>
          )}
        </div>
        <p className={`text-sm ${settings?.nrs_connection_ok ? 'text-green-700' : 'text-gray-600'}`}>
          {settings?.nrs_connection_checked_at
            ? `${settings.nrs_connection_message} (checked ${formatDate(settings.nrs_connection_checked_at)})`
            : 'Not tested yet.'}
        </p>
        {connection && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
            <Fact label="Server address" value={connection.base_url || 'Not set'} />
            <Fact label="API key / secret" value={connection.api_key_set && connection.api_secret_set ? 'Set' : 'Missing'} />
            <Fact label="Crypto keys" value={connection.crypto_keys === 'ok' ? 'Valid' : connection.crypto_keys} />
            <Fact label="NRS reachable" value={connection.reachable === null ? '—' : connection.reachable ? 'Yes' : 'No'} />
            <Fact label="Keys accepted" value={connection.authenticated === null ? '—' : connection.authenticated ? 'Yes' : 'No'} />
          </div>
        )}
      </section>

      <section className="bg-white rounded-xl border p-5 space-y-4">
        <h2 className="font-semibold">MOFAD as the seller</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="NRS business ID"><input className={inputClass} disabled={!canEdit} value={form.nrs_business_id || ''} onChange={(e) => set('nrs_business_id')(e.target.value)} /></Field>
          <Field label="NRS service ID" hint="8 letters and digits. Fixed once documents carry IRNs.">
            <input className={`${inputClass} uppercase`} maxLength={8} disabled={!canEdit} value={form.nrs_service_id || ''} onChange={(e) => set('nrs_service_id')(e.target.value)} />
          </Field>
          <Field label="Company TIN" hint="e.g. 12345678-0001"><input className={inputClass} disabled={!canEdit} value={form.company_tin || ''} onChange={(e) => set('company_tin')(e.target.value)} /></Field>
          <Field label="Address"><input className={inputClass} disabled={!canEdit} value={form.company_address || ''} onChange={(e) => set('company_address')(e.target.value)} /></Field>
          <Field label="City"><input className={inputClass} disabled={!canEdit} value={form.company_city || ''} onChange={(e) => set('company_city')(e.target.value)} /></Field>
          <Field label="State">
            <select className={inputClass} disabled={!canEdit} value={form.company_state_code || ''} onChange={(e) => set('company_state_code')(e.target.value)}>
              <option value="">Choose...</option>
              {NG_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </Field>
          <Field label="LGA code" hint="Optional, e.g. NG-FC-AMA"><input className={inputClass} disabled={!canEdit} value={form.company_lga_code || ''} onChange={(e) => set('company_lga_code')(e.target.value)} /></Field>
          <Field label="Postal code"><input className={inputClass} disabled={!canEdit} value={form.company_postal_zone || ''} onChange={(e) => set('company_postal_zone')(e.target.value)} /></Field>
          <Field label="Email" hint="Required by the NRS"><input type="email" className={inputClass} disabled={!canEdit} value={form.company_email || ''} onChange={(e) => set('company_email')(e.target.value)} /></Field>
          <Field label="Phone"><input className={inputClass} disabled={!canEdit} value={form.company_phone || ''} onChange={(e) => set('company_phone')(e.target.value)} /></Field>
          <Field label="Business description"><input className={inputClass} disabled={!canEdit} value={form.business_description || ''} onChange={(e) => set('business_description')(e.target.value)} /></Field>
          <Field label="Report from" hint="Documents dated from this day go to the NRS">
            <input type="date" className={inputClass} disabled={!canEdit} value={form.einvoicing_start_date || ''} onChange={(e) => set('einvoicing_start_date')(e.target.value)} />
          </Field>
          <Field label="Invoice type code" hint="NRS: 381 Commercial Invoice"><input className={inputClass} maxLength={3} disabled={!canEdit} value={form.nrs_invoice_type_code || ''} onChange={(e) => set('nrs_invoice_type_code')(e.target.value)} /></Field>
          <Field label="Credit note type code" hint="NRS: 380 Credit Note"><input className={inputClass} maxLength={3} disabled={!canEdit} value={form.nrs_credit_note_type_code || ''} onChange={(e) => set('nrs_credit_note_type_code')(e.target.value)} /></Field>
        </div>
        {canEdit && (
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} Save
          </Button>
        )}
      </section>

      <section className="bg-white rounded-xl border p-5 space-y-3">
        <h2 className="font-semibold">Customers to complete</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Missing title="Business customers without a TIN" list={overview.business_customers_without_tin} />
          <Missing title="Business customers without an email" list={overview.business_customers_without_email} />
          <Missing title="Invoiced customers without an address" list={overview.invoiced_customers_without_address} />
        </div>
      </section>
    </div>
  )
}

function Missing({ title, list }: { title: string; list: { count: number; items: { id: number; name: string; code: string | null }[] } }) {
  return (
    <div className="border rounded-lg p-3">
      <p className="text-sm font-medium flex justify-between">
        <span>{title}</span>
        <span className={list.count ? 'text-amber-700' : 'text-green-700'}>{list.count}</span>
      </p>
      {list.count > 0 && (
        <ul className="mt-2 max-h-40 overflow-y-auto text-xs divide-y">
          {list.items.map((item) => (
            <li key={item.id} className="py-1">
              <Link href={`/customers/${item.id}`} className="text-primary-700 hover:underline">{item.name}</Link>
              {item.code && <span className="text-gray-400"> · {item.code}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ items & VAT
function ItemsTab() {
  const { data } = useQuery({ queryKey: ['tax-classes'], queryFn: booksApi.taxClasses })
  const rows = data?.results ?? []
  const groups = useMemo(() => ([
    ['product', 'Products (HS code)', rows.filter((r) => r.kind === 'product')],
    ['service', 'Lube bay services (service code)', rows.filter((r) => r.kind === 'service')],
  ] as [string, string, TaxClass[]][]), [rows])
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        One code per kind of item. A product&apos;s own HS code (on the product) overrides its category&apos;s. VAT is
        {data ? ` ${Number(data.vat_rate)}%` : ''} standard-rated on everything, prices include it. Suggested codes are a starting point:
        confirm each one with your tax adviser.
      </p>
      {groups.map(([key, title, items]) => (
        <div key={key} className="bg-white rounded-xl border overflow-x-auto">
          <h3 className="px-4 pt-4 font-semibold text-sm">{title}</h3>
          <table className="w-full text-sm mt-2">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-2 text-left font-semibold">Category</th>
                <th className="px-4 py-2 text-left font-semibold w-40">Code</th>
                <th className="px-4 py-2 text-left font-semibold">Description (as the NRS sees it)</th>
                <th className="px-4 py-2 text-left font-semibold w-24">Unit</th>
                <th className="px-4 py-2 text-right font-semibold w-20">Items</th>
                <th className="px-4 py-2 w-20" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((row) => <TaxClassRow key={row.id} row={row} />)}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

function TaxClassRow({ row }: { row: TaxClass }) {
  const can = useCan()
  const canEdit = can('accounts.change_financesettings')
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState({ code: row.code, description: row.description, unit: row.unit })
  useEffect(() => setDraft({ code: row.code, description: row.description, unit: row.unit }), [row])
  const dirty = draft.code !== row.code || draft.description !== row.description || draft.unit !== row.unit
  const save = useMutation({
    mutationFn: () => booksApi.updateTaxClass(row.id, draft),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tax-classes'] })
      queryClient.invalidateQueries({ queryKey: ['einvoicing-overview'] })
      addToast({ type: 'success', title: `${row.label} saved` })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not save', message: err?.message || 'Please try again.' }),
  })
  const missing = !row.code && row.in_use > 0
  return (
    <tr className={missing ? 'bg-amber-50/50' : ''}>
      <td className="px-4 py-2">{row.label}</td>
      <td className="px-4 py-2">
        <input className="w-full border border-gray-300 rounded px-2 py-1 font-mono text-xs" disabled={!canEdit}
          value={draft.code} placeholder={row.suggested_code ? `e.g. ${row.suggested_code}` : ''}
          onChange={(e) => setDraft({ ...draft, code: e.target.value })} />
        {!row.code && row.suggested_code && canEdit && (
          <button type="button" className="text-[11px] text-primary-700 hover:underline"
            onClick={() => setDraft({ ...draft, code: row.suggested_code })}>Use {row.suggested_code}</button>
        )}
      </td>
      <td className="px-4 py-2">
        <input className="w-full border border-gray-300 rounded px-2 py-1 text-xs" disabled={!canEdit}
          value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
      </td>
      <td className="px-4 py-2">
        <input className="w-full border border-gray-300 rounded px-2 py-1 text-xs uppercase" disabled={!canEdit} maxLength={10}
          value={draft.unit} placeholder={row.kind === 'product' ? 'Auto' : 'EA'}
          onChange={(e) => setDraft({ ...draft, unit: e.target.value })} />
      </td>
      <td className={`px-4 py-2 text-right ${missing ? 'text-amber-700 font-medium' : 'text-gray-600'}`}>{row.in_use}</td>
      <td className="px-4 py-2 text-right">
        {dirty && canEdit && (
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
          </Button>
        )}
      </td>
    </tr>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="block text-gray-700 font-medium mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-gray-500 mt-1">{hint}</span>}
    </label>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded p-2">
      <p className="text-gray-500">{label}</p>
      <p className="font-medium break-all">{value}</p>
    </div>
  )
}
