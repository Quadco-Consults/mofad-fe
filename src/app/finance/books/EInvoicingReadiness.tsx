'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Loader2, PlugZap, Send } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useCan } from '@/hooks/usePermissions'
import { booksApi, NrsConnection, ReadinessList } from '@/lib/api/books'

/**
 * What is still missing before direct-sale invoices can be reported to the NRS (owner,
 * 2026-12-22). Nothing here blocks a sale: it is a to-do list for Finance.
 */
export function EInvoicingReadinessPanel() {
  const { data, isLoading } = useQuery({ queryKey: ['einvoicing-readiness'], queryFn: booksApi.einvoicingReadiness })

  if (isLoading || !data) {
    return <div className="text-sm text-gray-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Checking what the NRS needs...</div>
  }

  const ready = data.company.length === 0 && data.connection.length === 0 && data.products_without_hs_code.count === 0
    && data.business_customers_without_tin.count === 0 && data.business_customers_without_email.count === 0
    && data.invoiced_customers_without_address.count === 0

  return (
    <div className="space-y-3">
      {ready ? (
        <p className="flex items-center gap-2 text-sm text-green-700"><CheckCircle2 className="w-4 h-4" /> Everything the NRS needs is in place.</p>
      ) : (
        <p className="flex items-center gap-2 text-sm text-amber-700">
          <AlertTriangle className="w-4 h-4" /> Still missing before invoices can be reported. Sales carry on meanwhile.
        </p>
      )}
      {(data.company.length > 0 || data.connection.length > 0) && (
        <ul className="text-sm list-disc pl-5 text-gray-700">
          {[...data.company, ...data.connection].map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="px-2 py-1 rounded-full bg-blue-100 text-blue-800">{data.queue.pending} waiting to send</span>
        <span className="px-2 py-1 rounded-full bg-green-100 text-green-800">{data.queue.accepted} validated by NRS</span>
        <span className="px-2 py-1 rounded-full bg-red-100 text-red-700">{data.queue.rejected} rejected</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <Missing title="Products without an HS code" list={data.products_without_hs_code} href={(id) => `/products/${id}`} />
        <Missing title="Business customers without a TIN" list={data.business_customers_without_tin} href={(id) => `/customers/${id}`} />
        <Missing title="Business customers without an email" list={data.business_customers_without_email} href={(id) => `/customers/${id}`} />
        <Missing title="Invoiced customers without an address" list={data.invoiced_customers_without_address} href={(id) => `/customers/${id}`} />
      </div>
      {data.invoices_without_irn > 0 && (
        <p className="text-xs text-gray-500">{data.invoices_without_irn} invoices have no IRN yet. They get one when the NRS service ID is saved.</p>
      )}
    </div>
  )
}

function Missing({ title, list, href }: { title: string; list: ReadinessList; href: (id: number) => string }) {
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
              <Link href={href(item.id)} className="text-primary-700 hover:underline">{item.name}</Link>
              {item.code && <span className="text-gray-400"> · {item.code}</span>}
            </li>
          ))}
          {list.count > list.items.length && <li className="py-1 text-gray-500">and {list.count - list.items.length} more</li>}
        </ul>
      )}
    </div>
  )
}

/**
 * The server's link to the NRS: credentials are environment variables on the server (never typed
 * here). Finance can check the connection and send everything waiting now; a scheduled job also
 * sends every few minutes.
 */
export function NrsConnectionPanel({ enabled }: { enabled: boolean }) {
  const can = useCan()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const [result, setResult] = useState<NrsConnection | null>(null)

  const check = useMutation({
    mutationFn: booksApi.nrsConnection,
    onSuccess: setResult,
    onError: (err: any) => addToast({ type: 'error', title: 'Could not check', message: err?.message || 'Please try again.' }),
  })
  const send = useMutation({
    mutationFn: (includeRejected: boolean) => booksApi.nrsSend(includeRejected),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['einvoicing-readiness'] })
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
      addToast({ type: r.rejected ? 'warning' : 'success', title: 'Sent to the NRS',
        message: `${r.accepted} validated, ${r.rejected} rejected, ${r.waiting} still waiting, ${r.payments_reported} payment updates.` })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not send', message: err?.message || 'Please try again.' }),
  })

  if (!can('accounts.change_financesettings')) return null
  const ok = (v: boolean | null) => (v === null ? '—' : v ? 'Yes' : 'No')

  return (
    <div className="border rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium text-sm">Connection to the NRS</p>
          <p className="text-xs text-gray-500">
            Keys are set on the server (NRS_BASE_URL, NRS_API_KEY, NRS_API_SECRET, NRS_CRYPTO_KEYS), never here.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => check.mutate()} disabled={check.isPending}>
            {check.isPending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <PlugZap className="w-4 h-4 mr-1" />} Check connection
          </Button>
          {enabled && can('accounts.void_invoice') && (
            <>
              <Button size="sm" onClick={() => send.mutate(false)} disabled={send.isPending}>
                {send.isPending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Send className="w-4 h-4 mr-1" />} Send waiting now
              </Button>
              <Button size="sm" variant="outline" onClick={() => send.mutate(true)} disabled={send.isPending}>Retry rejected too</Button>
            </>
          )}
        </div>
      </div>
      {result && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
          <Fact label="Server address" value={result.base_url || 'Not set'} />
          <Fact label="API key / secret" value={result.api_key_set && result.api_secret_set ? 'Set' : 'Missing'} />
          <Fact label="Crypto keys" value={result.crypto_keys === 'ok' ? 'Valid' : result.crypto_keys} />
          <Fact label="NRS reachable" value={ok(result.reachable)} />
          <Fact label="Keys accepted" value={ok(result.authenticated)} />
          {result.message && <p className="col-span-full text-red-600">{result.message}</p>}
          {!!result.invoice_types?.length && (
            <p className="col-span-full text-gray-600">
              NRS invoice types: {result.invoice_types.filter((t) => ['380', '381'].includes(String(t.code))).map((t) => `${t.code} ${t.value}`).join(' · ')}
            </p>
          )}
        </div>
      )}
    </div>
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
