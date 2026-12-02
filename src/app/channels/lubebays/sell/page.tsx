'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Minus, Plus, Search, X } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { formatMoney } from '@/components/ui/Money'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { cn } from '@/lib/utils'

/**
 * Record a lube bay sale on a phone (MOFAD redesign, step 4): tap services and products into the
 * sale, + / - quantities, pick how they paid, one big button. Prices are the bay's own (location
 * pricing) and products come only from what the bay's store holds. Services and products are
 * saved as two transactions, as the books expect; both wait for the usual confirmation.
 */

interface CartLine {
  kind: 'service' | 'product'
  id: number
  name: string
  price: number
  qty: number
  max?: number
}

const PAYMENTS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Transfer' },
  { value: 'pos', label: 'POS' },
]

// Whole naira unless the figure has kobo.
const naira = (v: any) => formatMoney(v, { whole: Number.isInteger(Number(v || 0)) })

const BAY_KEY = 'mofad.sell.bay'
const USE_KEY = 'mofad.sell.used'
const asList = (d: any): any[] => (Array.isArray(d) ? d : d?.results ?? d?.data?.results ?? d?.data ?? [])
const unwrap = (d: any) => (d && typeof d === 'object' && 'data' in d && !('services' in d) && !('inventory' in d) ? d.data : d)

function usedCounts(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(USE_KEY) || '{}')
  } catch {
    return {}
  }
}

export default function BaySalePage() {
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const [bay, setBay] = useState('')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [payment, setPayment] = useState('cash')
  const [reference, setReference] = useState('')
  const [used, setUsed] = useState<Record<string, number>>({})

  useEffect(() => setUsed(usedCounts()), [])

  const { data: baysData, isLoading: baysLoading } = useQuery({
    queryKey: ['lubebays-list'],
    queryFn: () => apiClient.getLubebays(),
  })
  const bays = asList(baysData)

  // The bay last used on this device, else the only bay this person works at.
  useEffect(() => {
    if (bay || !bays.length) return
    const saved = localStorage.getItem(BAY_KEY)
    const pick = bays.find((b: any) => String(b.id) === saved) ?? (bays.length === 1 ? bays[0] : null)
    if (pick) setBay(String(pick.id))
  }, [bays, bay])
  const chooseBay = (id: string) => {
    setBay(id)
    setCart([])
    localStorage.setItem(BAY_KEY, id)
  }

  const { data: prices, isLoading: pricesLoading } = useQuery({
    queryKey: ['lubebay-price-list', bay],
    queryFn: async () => unwrap(await apiClient.get(`/lubebays/${bay}/price-list/`)),
    enabled: !!bay,
  })
  const { data: stockData } = useQuery({
    queryKey: ['lubebay-inventory', bay],
    queryFn: async () => unwrap(await apiClient.get(`/lubebays/${bay}/inventory/`)),
    enabled: !!bay,
  })
  const startOfDay = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d.toISOString()
  }, [])
  const { data: todayData } = useQuery({
    queryKey: ['lst-transactions', 'today', bay],
    queryFn: () => apiClient.get(`/lubebay-service-transactions/?lubebay=${bay}&created_datetime__gte=${encodeURIComponent(startOfDay)}&page_size=500`),
    enabled: !!bay,
  })
  const todayTotal = asList(todayData)
    .filter((t: any) => t.approval_status !== 'rejected')
    .reduce((sum: number, t: any) => sum + Number(t.total_amount || 0), 0)

  const services: any[] = (prices as any)?.services ?? []
  const productPrice = (productId: number) => {
    const row = ((prices as any)?.products ?? []).find((p: any) => p.id === productId)
    return Number(row?.price) || 0
  }
  const stock: any[] = ((stockData as any)?.inventory ?? []).filter((r: any) => Number(r.quantity_on_hand) > 0)

  const qtyOf = (kind: string, id: number) => cart.find((l) => l.kind === kind && l.id === id)?.qty ?? 0

  const add = (line: Omit<CartLine, 'qty'>) => {
    if (!(line.price > 0)) {
      addToast({ type: 'error', title: 'No price set', message: `${line.name} has no price at this bay yet.` })
      return
    }
    setCart((c) => {
      const found = c.find((l) => l.kind === line.kind && l.id === line.id)
      if (found) {
        if (found.max !== undefined && found.qty >= found.max) return c
        return c.map((l) => (l === found ? { ...l, qty: l.qty + 1 } : l))
      }
      return [...c, { ...line, qty: 1 }]
    })
    setQuery('')
  }
  const change = (line: CartLine, delta: number) =>
    setCart((c) =>
      c.flatMap((l) => {
        if (l !== line) return [l]
        const qty = l.qty + delta
        if (qty <= 0) return []
        if (l.max !== undefined && qty > l.max) return [l]
        return [{ ...l, qty }]
      })
    )

  // Search across the bay's services and the products in its store.
  const q = query.trim().toLowerCase()
  const matches = q
    ? [
        ...services
          .filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(q))
          .map((s) => ({ kind: 'service' as const, id: s.id, name: s.name, price: Number(s.price) || 0, note: 'Service' })),
        ...stock
          .filter((r) => `${r.product_name} ${r.product_code || ''}`.toLowerCase().includes(q))
          .map((r) => ({
            kind: 'product' as const, id: r.product, name: r.product_name, price: productPrice(r.product),
            max: Number(r.quantity_on_hand), note: `${Number(r.quantity_on_hand)} in store`,
          })),
      ].slice(0, 12)
    : []

  // Quick add: the services this device sells most, else the first few.
  const quick = [...services]
    .sort((a, b) => (used[`s${b.id}`] || 0) - (used[`s${a.id}`] || 0))
    .slice(0, 4)

  const total = cart.reduce((sum, l) => sum + l.price * l.qty, 0)
  const count = cart.reduce((sum, l) => sum + l.qty, 0)

  const record = useMutation({
    mutationFn: async () => {
      const common = {
        lubebay: Number(bay),
        payment_method: payment,
        bank_reference: payment !== 'cash' && reference.trim() ? reference.trim() : undefined,
      }
      const svc = cart.filter((l) => l.kind === 'service')
      const prd = cart.filter((l) => l.kind === 'product')
      if (svc.length)
        await apiClient.createLst({
          ...common, transaction_type: 'services',
          items: svc.map((l) => ({ service: l.id, quantity: l.qty, unit_price: l.price })),
        } as any)
      if (prd.length)
        await apiClient.createLst({
          ...common, transaction_type: 'lubricant_sales',
          items: prd.map((l) => ({ product: l.id, quantity: l.qty, unit_price: l.price })),
        } as any)
    },
    onSuccess: () => {
      const counts = usedCounts()
      cart.forEach((l) => {
        if (l.kind === 'service') counts[`s${l.id}`] = (counts[`s${l.id}`] || 0) + 1
      })
      localStorage.setItem(USE_KEY, JSON.stringify(counts))
      setUsed(counts)
      addToast({ type: 'success', title: 'Sale recorded', message: `${naira(total)} · waiting for confirmation.` })
      setCart([])
      setReference('')
      setPayment('cash')
      queryClient.invalidateQueries({ queryKey: ['lst-transactions'] })
      queryClient.invalidateQueries({ queryKey: ['lubebay-inventory', bay] })
      queryClient.invalidateQueries({ queryKey: ['my-work'] })
    },
    onError: (err: any) =>
      addToast({ type: 'error', title: 'Not recorded', message: err?.message || 'Check the connection and try again.' }),
  })

  const bayName = bays.find((b: any) => String(b.id) === bay)?.name

  return (
    <AppLayout>
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col bg-[#F4F6F3] tabular-nums">
        <header className="space-y-1 bg-[#12301F] px-5 pb-4 pt-4 text-white">
          <div className="flex items-center justify-between gap-3 text-sm text-[#C8D6CC]">
            {bays.length > 1 ? (
              <label className="min-w-0">
                <span className="sr-only">Lube bay</span>
                <select value={bay} onChange={(e) => chooseBay(e.target.value)}
                  className="max-w-[210px] truncate rounded-md border border-white/20 bg-transparent py-1 pl-2 pr-7 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#C9A23F]">
                  <option value="" className="text-gray-900">Choose the bay</option>
                  {bays.map((b: any) => <option key={b.id} value={b.id} className="text-gray-900">{b.name}</option>)}
                </select>
              </label>
            ) : (
              <span className="truncate">{bayName || (baysLoading ? 'Loading…' : 'No bay assigned')}</span>
            )}
            {bay && <span className="whitespace-nowrap">Today {formatMoney(todayTotal, { whole: true })}</span>}
          </div>
          <div className="flex items-end justify-between">
            <h1 className="text-[22px] font-bold">New sale</h1>
            <Link href="/channels/lubebays/transactions" className="text-sm text-[#C8D6CC] underline-offset-2 hover:underline">
              Past sales
            </Link>
          </div>
        </header>

        {!bay ? (
          <p className="p-6 text-center text-gray-600">
            {baysLoading ? 'Loading your bays…' : bays.length ? 'Choose the bay above to start.' : 'You are not assigned to a lube bay yet. Ask your admin.'}
          </p>
        ) : (
          <>
            <div className="flex flex-1 flex-col gap-4 p-4">
              <div className="relative">
                <label className="flex h-[52px] items-center gap-2.5 rounded-xl border border-[#CED6D0] bg-white px-3.5 focus-within:ring-2 focus-within:ring-primary-500">
                  <Search className="h-5 w-5 text-[#5B6660]" aria-hidden="true" />
                  <span className="sr-only">Find a service, filter or oil</span>
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a service, filter or oil"
                    className="flex-1 bg-transparent text-base outline-none" autoComplete="off" />
                  {query && (
                    <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="p-2 text-gray-500"><X className="h-4 w-4" /></button>
                  )}
                </label>
                {q && (
                  <ul className="absolute inset-x-0 top-[56px] z-20 max-h-80 overflow-y-auto rounded-xl border border-[#E1E6E2] bg-white shadow-lg">
                    {matches.length === 0 ? (
                      <li className="p-4 text-sm text-gray-600">Nothing matches. Products show only when this bay has them in store.</li>
                    ) : (
                      matches.map((m) => (
                        <li key={`${m.kind}${m.id}`}>
                          <button type="button" onClick={() => add(m)}
                            className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-gray-50">
                            <span className="min-w-0">
                              <span className="block truncate text-[15px] font-semibold">{m.name}</span>
                              <span className="block text-[13px] text-[#5B6660]">{m.note}</span>
                            </span>
                            <span className={cn('whitespace-nowrap text-sm', m.price > 0 ? 'text-gray-900' : 'text-red-700')}>
                              {m.price > 0 ? naira(m.price) : 'No price'}
                            </span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-xs uppercase tracking-[0.08em] text-[#5B6660]">Quick add</span>
                {pricesLoading ? (
                  <p className="flex items-center gap-2 text-sm text-gray-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading prices…</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {quick.map((s) => (
                      <button key={s.id} type="button"
                        onClick={() => add({ kind: 'service', id: s.id, name: s.name, price: Number(s.price) || 0 })}
                        className="min-h-[64px] rounded-xl border border-[#E1E6E2] bg-white px-3 py-2.5 text-left active:bg-[#EAF2EC]">
                        <span className="block truncate text-sm font-semibold">{s.name}</span>
                        <span className="block text-[13px] text-[#5B6660]">{naira(s.price)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <section aria-labelledby="cart-h" className="rounded-2xl border border-[#E1E6E2] bg-white px-3.5 py-1">
                <h2 id="cart-h" className="sr-only">This sale</h2>
                {cart.length === 0 ? (
                  <p className="py-5 text-center text-sm text-gray-600">Tap a service or search to add to this sale.</p>
                ) : (
                  cart.map((l, i) => (
                    <div key={`${l.kind}${l.id}`} className={cn('flex items-center gap-2.5 py-3', i < cart.length - 1 && 'border-b border-[#EEF1EE]')}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-semibold">{l.name}</div>
                        <div className="text-[13px] text-[#5B6660]">
                          {l.kind === 'service' ? 'Service · ' : ''}{naira(l.price)} each
                          {l.max !== undefined && ` · ${l.max} in store`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => change(l, -1)} aria-label={l.qty === 1 ? `Remove ${l.name}` : `One fewer ${l.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#CED6D0] bg-white active:bg-gray-100">
                          <Minus className="h-4 w-4" />
                        </button>
                        <span aria-live="polite" className="min-w-[24px] text-center font-bold">{l.qty}</span>
                        <button type="button" onClick={() => change(l, 1)} aria-label={`One more ${l.name}`}
                          disabled={l.max !== undefined && l.qty >= l.max}
                          className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#CED6D0] bg-white active:bg-gray-100 disabled:opacity-40">
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </section>

              <fieldset className="space-y-2">
                <legend className="pb-2 text-xs uppercase tracking-[0.08em] text-[#5B6660]">Paid by</legend>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENTS.map((p) => (
                    <button key={p.value} type="button" aria-pressed={payment === p.value} onClick={() => setPayment(p.value)}
                      className={cn('h-12 rounded-[10px] text-[15px]',
                        payment === p.value ? 'border-2 border-[#1F5135] bg-[#EAF2EC] font-semibold text-[#1F5135]' : 'border border-[#CED6D0] bg-white')}>
                      {p.label}
                    </button>
                  ))}
                </div>
                {payment !== 'cash' && (
                  <label className="block">
                    <span className="sr-only">Reference</span>
                    <input value={reference} onChange={(e) => setReference(e.target.value)}
                      placeholder={payment === 'pos' ? 'POS slip number (optional)' : 'Transfer reference (optional)'}
                      className="h-12 w-full rounded-[10px] border border-[#CED6D0] bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-primary-500" />
                  </label>
                )}
              </fieldset>
            </div>

            <footer className="sticky bottom-0 space-y-2.5 border-t border-[#E1E6E2] bg-white px-4 pb-5 pt-3.5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-[#4A544F]">{count} {count === 1 ? 'item' : 'items'} · VAT included</span>
                <span className="text-2xl font-bold">{naira(total)}</span>
              </div>
              <Button onClick={() => record.mutate()} disabled={!cart.length || record.isPending} loading={record.isPending}
                className="h-[54px] w-full rounded-xl text-[17px] font-bold">
                Record sale
              </Button>
            </footer>
          </>
        )}
      </div>
    </AppLayout>
  )
}
