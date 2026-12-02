'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Check, Loader2, Search, Trash2 } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { FormField, fieldClass } from '@/components/ui/FormField'
import { Money, formatMoney } from '@/components/ui/Money'
import { useToast } from '@/components/ui/Toast'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import apiClient from '@/lib/apiClient'
import { useCan } from '@/hooks/usePermissions'
import { cn } from '@/lib/utils'

/**
 * New sales order (PRF) in three steps (MOFAD redesign, step 5):
 *   1. Who it is for and which warehouse issues it,
 *   2. Products from that warehouse's stock at list prices (VAT included),
 *   3. Review, pick reviewer and approver, send (or keep as a draft).
 * The order in progress is kept on this device, so a refresh or a dropped connection loses nothing.
 */

type ClientType = 'customer' | 'lubebay' | 'substore'

interface Line {
  product: number
  name: string
  code: string
  category: string
  price: number
  qty: number
  available: number
}

interface Draft {
  clientType: ClientType
  client: { id: number; name: string; detail: string; creditLimit?: number; owed?: number; terms?: string } | null
  warehouse: string
  deliveryDate: string
  notes: string
  lines: Line[]
  reviewer: string
  approver: string
}

const EMPTY: Draft = {
  clientType: 'customer', client: null, warehouse: '', deliveryDate: '', notes: '', lines: [], reviewer: '', approver: '',
}
const DRAFT_KEY = 'mofad.prf.new'
const VAT = 0.075
const asList = (d: any): any[] => (Array.isArray(d) ? d : d?.results ?? d?.data?.results ?? (Array.isArray(d?.data) ? d.data : []))

const TYPES: { value: ClientType; label: string; hint: string; permission: string }[] = [
  { value: 'customer', label: 'Customer', hint: 'A direct sale, invoiced when approved', permission: 'customers.view_customer' },
  { value: 'lubebay', label: 'Lube bay stock', hint: 'Send stock to one of our bays', permission: 'lubebays.view_lubebay' },
  { value: 'substore', label: 'Substore (old)', hint: 'Only for remaining substores', permission: 'substores.view_substore' },
]

/** List price: the Direct price scheme, else retail, else bulk. */
function listPrice(row: any): number {
  const direct = (row.product_price_schemes || []).find((s: any) => /direct/i.test(s.name || '') && Number(s.price) > 0)
  return Number(direct?.price) || Number(row.product_retail_selling_price) || Number(row.product_bulk_selling_price) || 0
}

export default function NewSalesOrderPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const confirm = useConfirm()
  const can = useCan()
  const types = TYPES.filter((t) => can(t.permission))
  const [step, setStep] = useState(1)
  const [d, setD] = useState<Draft>(EMPTY)
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [restorable, setRestorable] = useState<Draft | null>(null)
  const [clientSearch, setClientSearch] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const loaded = useRef(false)

  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }))

  // Offer to continue an unfinished order from this device.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
      if (saved?.client || saved?.lines?.length) setRestorable(saved)
    } catch {}
    loaded.current = true
  }, [])
  useEffect(() => {
    if (!loaded.current || restorable) return
    if (!d.client && !d.lines.length) return
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
    setSavedAt(new Date())
  }, [d, restorable])

  // --- data ---------------------------------------------------------------------------------
  const clientPath = d.clientType === 'customer' ? '/customers/' : d.clientType === 'lubebay' ? '/lubebays/' : '/substores/'
  const { data: clientsData, isLoading: clientsLoading } = useQuery({
    queryKey: ['prf-clients', d.clientType, clientSearch],
    queryFn: () => apiClient.get(clientPath, {
      search: clientSearch || undefined, page_size: 50,
      ...(d.clientType === 'customer' ? { exclude_stations: 'true' } : { is_active: 'true' }),
    }),
    enabled: step === 1 && !d.client,
  })
  const clients = asList(clientsData).filter((c: any) => !(c.customer_type_name || '').toLowerCase().includes('station'))

  const { data: warehousesData } = useQuery({
    queryKey: ['warehouses', 'active'],
    queryFn: () => apiClient.get('/warehouses/', { page_size: 100, is_active: true }),
  })
  const warehouses = asList(warehousesData)
  useEffect(() => {
    if (d.warehouse || !warehouses.length) return
    const main = warehouses.find((w: any) => (w.warehouse_type || '').toUpperCase() === 'MAIN') ?? warehouses[0]
    set({ warehouse: String(main.id) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouses.length])
  const warehouseName = warehouses.find((w: any) => String(w.id) === d.warehouse)?.name || ''

  const { data: stockData, isLoading: stockLoading } = useQuery({
    queryKey: ['warehouse-inventory', d.warehouse],
    queryFn: () => apiClient.getWarehouseInventory(d.warehouse),
    enabled: !!d.warehouse && step >= 2,
  })
  const stock: any[] = ((stockData as any)?.inventory ?? []).filter((r: any) => Number(r.quantity_available) > 0)
  // Keep each line's "available" in step with the warehouse's current stock.
  const availableOf = (product: number, fallback: number) => {
    const row = ((stockData as any)?.inventory ?? []).find((r: any) => r.product === product)
    return row ? Number(row.quantity_available) || 0 : fallback
  }

  const { data: reviewers = [] } = useQuery({
    queryKey: ['permission-holders', 'orders.review_prf'],
    queryFn: () => apiClient.getPermissionHolders('orders.review_prf'),
  })
  const { data: approvers = [] } = useQuery({
    queryKey: ['permission-holders', 'orders.approve_prf'],
    queryFn: () => apiClient.getPermissionHolders('orders.approve_prf'),
  })

  // --- figures -------------------------------------------------------------------------------
  const lines = d.lines.map((l) => ({ ...l, available: stockData ? availableOf(l.product, l.available) : l.available }))
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0)
  const net = total / (1 + VAT)
  const problems = lines.filter((l) => l.qty <= 0 || l.qty > l.available || !(l.price > 0))
  const overCredit = d.clientType === 'customer' && d.client && (d.client.creditLimit ?? 0) > 0
    && (d.client.owed ?? 0) + total > (d.client.creditLimit ?? 0)

  const addProduct = (row: any) => {
    if (lines.some((l) => l.product === row.product)) {
      addToast({ type: 'info', title: 'Already on the order', message: 'Change its quantity in the list.' })
      return
    }
    set({
      lines: [...d.lines, {
        product: row.product, name: row.product_name, code: row.product_code || '', category: row.product_category || '',
        price: listPrice(row), qty: 1, available: Number(row.quantity_available) || 0,
      }],
    })
    setProductSearch('')
  }
  const setQty = (product: number, qty: number) =>
    set({ lines: d.lines.map((l) => (l.product === product ? { ...l, qty } : l)) })

  const pq = productSearch.trim().toLowerCase()
  const productMatches = pq
    ? stock.filter((r) => `${r.product_name} ${r.product_code} ${r.product_category} ${r.product_brand || ''}`.toLowerCase().includes(pq)).slice(0, 12)
    : []

  // --- save ----------------------------------------------------------------------------------
  const save = useMutation({
    mutationFn: async (send: boolean) => {
      const c = d.client!
      const kind = d.clientType === 'customer' ? 'Customer Order' : d.clientType === 'lubebay' ? 'Lubebay Stock Request' : 'Substore Stock Request'
      const created: any = await apiClient.createPrf({
        title: `${kind} - ${c.name}`,
        description: d.notes || (d.clientType === 'customer' ? 'Customer purchase order' : `Internal stock transfer to ${d.clientType}`),
        department: d.clientType === 'customer' ? 'Sales' : 'Operations',
        purpose: `${kind} for ${c.name}`,
        priority: 'medium',
        expected_delivery_date: d.deliveryDate || undefined,
        estimated_total: total,
        client_type: d.clientType,
        client_id: c.id,
        delivery_location: Number(d.warehouse),
        reviewer: Number(d.reviewer) || undefined,
        approver: Number(d.approver) || undefined,
        items: lines.map((l) => ({ product: l.product, quantity_requested: l.qty, unit_price_estimate: l.price, specifications: '' })),
      } as any)
      const prf = created?.data ?? created
      if (send) await apiClient.post(`/prfs/${prf.id}/submit/`, {})
      return { prf, send }
    },
    onSuccess: ({ prf, send }) => {
      localStorage.removeItem(DRAFT_KEY)
      queryClient.invalidateQueries({ queryKey: ['prfs'] })
      queryClient.invalidateQueries({ queryKey: ['my-work'] })
      addToast({
        type: 'success',
        title: send ? `${prf.prf_number} sent for review` : `${prf.prf_number} saved as a draft`,
        message: send ? 'It will reach the reviewer in their My work.' : 'Open it from Sales orders to finish and send it.',
      })
      router.push(prf.id ? `/orders/prf/${prf.id}` : '/orders/prf')
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Not saved', message: err?.message || 'Please try again.' }),
  })

  const startOver = async () => {
    if (await confirm({ title: 'Start a new order?', message: 'What you have entered will be cleared.', confirmText: 'Start over', variant: 'danger' })) {
      localStorage.removeItem(DRAFT_KEY)
      setD(EMPTY)
      setStep(1)
      setSavedAt(null)
    }
  }

  // --- render --------------------------------------------------------------------------------
  const clientLabel = d.clientType === 'customer' ? 'customer' : d.clientType === 'lubebay' ? 'lube bay' : 'substore'
  const steps = [
    { n: 1, title: d.clientType === 'customer' ? 'Customer' : 'Destination', done: d.client ? `${d.client.name}${d.client.terms ? ` · ${d.client.terms}` : ''}` : '' },
    { n: 2, title: 'Products', done: lines.length ? `${lines.length} ${lines.length === 1 ? 'line' : 'lines'} · ${formatMoney(total)}` : 'Prices from the price list' },
    { n: 3, title: 'Review & send', done: 'Reviewer and approver' },
  ]
  const canGo = (n: number) => n === 1 || (n === 2 && !!d.client && !!d.warehouse) || (n === 3 && !!d.client && lines.length > 0 && !problems.length)

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          back={{ href: '/orders/prf', label: 'Sales orders' }}
          title={d.clientType === 'customer' ? 'New sales order' : 'New stock request'}
          subtitle={savedAt ? `Kept on this device · ${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : undefined}
          actions={(d.client || d.lines.length) ? <Button variant="outline" onClick={startOver}>Start over</Button> : undefined}
        />

        {restorable && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>You have an unfinished order{restorable.client ? ` for ${restorable.client.name}` : ''} on this device.</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => { localStorage.removeItem(DRAFT_KEY); setRestorable(null) }}>Discard</Button>
              <Button size="sm" onClick={() => { setD({ ...EMPTY, ...restorable }); setRestorable(null); setStep(restorable.lines?.length ? 2 : 1) }}>Continue it</Button>
            </div>
          </div>
        )}

        <ol className="grid gap-3 md:grid-cols-3" aria-label="Steps">
          {steps.map((s) => {
            const current = step === s.n
            const complete = step > s.n
            return (
              <li key={s.n}>
                <button type="button" disabled={!canGo(s.n)} onClick={() => setStep(s.n)} aria-current={current ? 'step' : undefined}
                  className={cn('flex w-full items-center gap-3 rounded-xl border bg-white px-4 py-3 text-left disabled:cursor-not-allowed',
                    current ? 'border-primary-600 ring-1 ring-primary-600' : 'border-gray-200')}>
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                    complete ? 'bg-primary-600 text-white' : current ? 'border-2 border-primary-600 text-primary-700' : 'border border-gray-300 text-gray-500')}>
                    {complete ? <Check className="h-4 w-4" /> : s.n}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900">{s.n}. {s.title}</span>
                    <span className="block truncate text-xs text-gray-600">{s.done}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <section className="space-y-5 rounded-xl border border-gray-200 bg-white p-5">
            {step === 1 && (
              <>
                <h2 className="text-lg font-bold text-gray-900">Who is it for?</h2>
                <div className={cn('grid gap-2', types.length > 1 && 'sm:grid-cols-3')} role="radiogroup" aria-label="Order type">
                  {types.map((t) => (
                    <button key={t.value} type="button" role="radio" aria-checked={d.clientType === t.value}
                      onClick={() => { if (t.value !== d.clientType) { set({ clientType: t.value, client: null }); setClientSearch('') } }}
                      className={cn('rounded-lg border px-3 py-2.5 text-left',
                        d.clientType === t.value ? 'border-2 border-primary-600 bg-primary-50' : 'border-gray-300 hover:bg-gray-50')}>
                      <span className="block text-sm font-semibold">{t.label}</span>
                      <span className="block text-xs text-gray-600">{t.hint}</span>
                    </button>
                  ))}
                </div>

                {d.client ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3">
                    <div>
                      <p className="font-semibold text-gray-900">{d.client.name}</p>
                      <p className="text-sm text-gray-600">{d.client.detail}</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => set({ client: null })}>Change</Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="relative block">
                      <span className="sr-only">Find the {clientLabel}</span>
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                      <input value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} placeholder={`Find the ${clientLabel} by name or code`}
                        className={cn(fieldClass, 'pl-9')} autoFocus />
                    </label>
                    <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
                      {clientsLoading ? (
                        <li className="flex items-center gap-2 p-4 text-sm text-gray-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</li>
                      ) : clients.length === 0 ? (
                        <li className="p-4 text-sm text-gray-600">No {clientLabel} matches.</li>
                      ) : clients.map((c: any) => {
                        const owed = Math.max(0, -Number(c.current_balance || 0))
                        const limit = Number(c.credit_limit || 0)
                        const detail = d.clientType === 'customer'
                          ? [c.customer_code, c.payment_terms, owed ? `owes ${formatMoney(owed)}` : null, limit ? `limit ${formatMoney(limit, { whole: true })}` : null].filter(Boolean).join(' · ')
                          : [c.code, c.location_name || c.address].filter(Boolean).join(' · ')
                        const name = c.name || c.business_name || c.customer_name
                        return (
                          <li key={c.id}>
                            <button type="button" className="w-full px-4 py-3 text-left hover:bg-gray-50"
                              onClick={() => set({ client: { id: c.id, name, detail, creditLimit: limit, owed, terms: c.payment_terms || undefined } })}>
                              <span className="block font-medium text-gray-900">{name}</span>
                              <span className="block text-xs text-gray-600">{detail}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Issue from" hint="The warehouse the storekeeper issues the goods from." required>
                    <select value={d.warehouse} onChange={(e) => set({ warehouse: e.target.value, lines: [] })}>
                      <option value="">Choose a warehouse</option>
                      {warehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select>
                  </FormField>
                  <FormField label="Wanted by" hint="Optional.">
                    <input type="date" value={d.deliveryDate} onChange={(e) => set({ deliveryDate: e.target.value })} />
                  </FormField>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="text-lg font-bold text-gray-900">What {d.clientType === 'customer' ? 'is the customer buying' : 'should we send'}?</h2>
                  <span className="text-sm text-gray-600">In {warehouseName}</span>
                </div>
                <div className="relative">
                  <label className="relative block">
                    <span className="sr-only">Add a product</span>
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                    <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Add a product: name, code, category or brand"
                      className={cn(fieldClass, 'pl-9')} autoFocus />
                  </label>
                  {pq && (
                    <ul className="absolute inset-x-0 top-12 z-20 max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                      {stockLoading ? (
                        <li className="p-4 text-sm text-gray-600">Loading stock…</li>
                      ) : productMatches.length === 0 ? (
                        <li className="p-4 text-sm text-gray-600">Nothing in stock at {warehouseName} matches.</li>
                      ) : productMatches.map((r) => (
                        <li key={r.product}>
                          <button type="button" onClick={() => addProduct(r)} className="flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left hover:bg-gray-50">
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-gray-900">{r.product_name}</span>
                              <span className="block text-xs text-gray-600">{r.product_code} · {r.product_category} · {Number(r.quantity_available)} available</span>
                            </span>
                            <span className={cn('whitespace-nowrap text-sm', listPrice(r) > 0 ? 'text-gray-900' : 'text-red-700')}>
                              {listPrice(r) > 0 ? formatMoney(listPrice(r)) : 'No price'}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {lines.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-600">Search above to add the first product.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm tabular-nums">
                      <thead className="text-xs text-gray-600">
                        <tr className="border-b border-gray-200">
                          <th scope="col" className="py-2 text-left font-semibold">Product</th>
                          <th scope="col" className="py-2 text-left font-semibold">Qty</th>
                          <th scope="col" className="py-2 text-right font-semibold">Unit price</th>
                          <th scope="col" className="py-2 text-right font-semibold">Amount</th>
                          <th scope="col"><span className="sr-only">Remove</span></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {lines.map((l) => {
                          const over = l.qty > l.available
                          return (
                            <tr key={l.product} className="align-top">
                              <td className="py-3 pr-3">
                                <span className="block font-semibold text-gray-900">{l.name}</span>
                                <span className="block text-xs text-gray-600">{l.code} · {l.category} · {l.available} available</span>
                              </td>
                              <td className="py-3 pr-3">
                                <input type="number" min={1} step={1} value={l.qty || ''} aria-label={`Quantity of ${l.name}`} aria-invalid={over || undefined}
                                  onChange={(e) => setQty(l.product, Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                                  className={cn(fieldClass, 'w-24', over && 'border-2 border-red-600')} />
                                {over && <span className="mt-1 block text-xs font-medium text-red-700">Only {l.available} in stock</span>}
                              </td>
                              <td className="py-3 text-right">
                                {l.price > 0 ? <Money value={l.price} /> : <span className="text-red-700">No price set</span>}
                              </td>
                              <td className="py-3 text-right font-semibold"><Money value={l.qty * l.price} /></td>
                              <td className="py-3 pl-2 text-right">
                                <button type="button" aria-label={`Remove ${l.name}`} onClick={() => set({ lines: d.lines.filter((x) => x.product !== l.product) })}
                                  className="rounded p-2 text-gray-500 hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="text-xs text-gray-600">Prices come from the price list and include 7.5% VAT. To change a price, update the price list.</p>
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="text-lg font-bold text-gray-900">Review and send</h2>
                <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 text-sm">
                  {lines.map((l) => (
                    <li key={l.product} className="flex justify-between gap-4 px-4 py-2.5">
                      <span>{l.qty} × {l.name}</span>
                      <Money value={l.qty * l.price} className="font-medium" />
                    </li>
                  ))}
                </ul>
                {overCredit && (
                  <p role="alert" className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    This order takes {d.client!.name} to {formatMoney((d.client!.owed ?? 0) + total)} owed, over their {formatMoney(d.client!.creditLimit ?? 0, { whole: true })} credit limit. The approver will see this.
                  </p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Reviewer" required hint="Checks the order first.">
                    <select value={d.reviewer} onChange={(e) => set({ reviewer: e.target.value })}>
                      <option value="">Choose the reviewer</option>
                      {(reviewers as any[]).map((u) => <option key={u.id} value={u.id}>{u.full_name || u.name || u.email}</option>)}
                    </select>
                  </FormField>
                  <FormField label="Approver" required hint={d.clientType === 'customer' ? "Approves it; the customer's invoice is raised then." : 'Approves the transfer.'}>
                    <select value={d.approver} onChange={(e) => set({ approver: e.target.value })}>
                      <option value="">Choose the approver</option>
                      {(approvers as any[]).map((u) => <option key={u.id} value={u.id}>{u.full_name || u.name || u.email}</option>)}
                    </select>
                  </FormField>
                </div>
                <FormField label="Notes" hint="Optional. Shown to the reviewer, approver and storekeeper.">
                  <textarea rows={3} value={d.notes} onChange={(e) => set({ notes: e.target.value })} className={cn(fieldClass, 'py-2')} />
                </FormField>
              </>
            )}
          </section>

          <aside className="h-fit space-y-4 rounded-xl border border-gray-200 bg-white p-5 lg:sticky lg:top-4">
            <h2 className="font-bold text-gray-900">Order summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-gray-600">{d.clientType === 'customer' ? 'Customer' : 'Send to'}</dt><dd className="text-right font-medium">{d.client?.name || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-gray-600">Issue from</dt><dd className="text-right font-medium">{warehouseName || '—'}</dd></div>
              <div className="flex justify-between gap-3 border-t border-gray-100 pt-2"><dt className="text-gray-600">Net of VAT</dt><dd><Money value={net} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-gray-600">VAT 7.5%</dt><dd><Money value={total - net} /></dd></div>
              <div className="flex justify-between gap-3 border-t border-gray-200 pt-2 text-base font-bold"><dt>Total</dt><dd><Money value={total} /></dd></div>
            </dl>

            {step === 2 && problems.length > 0 && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                Fix {problems.length} {problems.length === 1 ? 'line' : 'lines'} before continuing: {problems.map((l) => l.name).join(', ')}.
              </p>
            )}

            <div className="flex gap-2">
              {step > 1 && <Button variant="outline" onClick={() => setStep(step - 1)} className="flex-1">Back</Button>}
              {step < 3 ? (
                <Button className="flex-1" disabled={!canGo(step + 1)} onClick={() => setStep(step + 1)}>
                  {step === 1 ? 'Continue to products' : 'Continue to review'}
                </Button>
              ) : (
                <Button className="flex-1" disabled={!d.reviewer || !d.approver || save.isPending} loading={save.isPending && save.variables === true}
                  onClick={() => save.mutate(true)}>
                  Send for review
                </Button>
              )}
            </div>
            {step === 3 && (
              <Button variant="ghost" className="w-full" disabled={save.isPending} loading={save.isPending && save.variables === false} onClick={() => save.mutate(false)}>
                Save as draft instead
              </Button>
            )}
            <p className="text-xs text-gray-600">
              {step === 1 && 'Next: add products from this warehouse at list prices.'}
              {step === 2 && 'Next: choose who reviews and approves.'}
              {step === 3 && (d.clientType === 'customer' ? "The customer's invoice is raised when it is approved." : 'The goods leave the warehouse when the storekeeper issues them.')}
            </p>
            <Link href="/orders/prf" className="block text-center text-sm text-gray-600 hover:underline">Cancel</Link>
          </aside>
        </div>
      </div>
    </AppLayout>
  )
}
