'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Loader2, Search, Tag } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import { formatCurrency } from '@/lib/utils'
import { useCan } from '@/hooks/usePermissions'

interface PriceRow {
  id: number
  name: string
  code: string | null
  category: string | null
  standard_price: number
  bay_price: number | null
  price: number
  cost_price?: number
}

const CATEGORY_LABELS: Record<string, string> = {
  filter: 'Filters',
  engine_oil: 'Engine oils',
  gear_oil: 'Gear oils',
  hydraulic_oil: 'Hydraulic oils',
  brake_fluid: 'Brake fluids',
  coolant: 'Coolants',
  grease: 'Greases',
  additive: 'Additives',
}

/**
 * A lube bay's price list. Every bay sells at the standard price unless it has its own price for
 * an item - some bays charge more for some products because of their location (owner, 2026-12-02).
 */
export default function LubebayPricesPage() {
  const params = useParams()
  const lubebayId = Number(params.id)
  const can = useCan()
  const canEdit = can('lubebays.change_lubebayprice')
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [tab, setTab] = useState<'products' | 'services'>('products')
  const [search, setSearch] = useState('')
  const [onlyOwn, setOnlyOwn] = useState(false)
  const [editing, setEditing] = useState<{ key: string; value: string } | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['lubebay-price-list', String(lubebayId)],
    queryFn: () => apiClient.get(`/lubebays/${lubebayId}/price-list/`),
    enabled: !!lubebayId,
  })
  const list = data as any

  const save = useMutation({
    mutationFn: (body: { product?: number; service?: number; price: string }) =>
      apiClient.post(`/lubebays/${lubebayId}/set-price/`, body),
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ['lubebay-price-list', String(lubebayId)] })
      addToast({ type: 'success', title: 'Price saved', message: response?.detail || 'The bay price was updated.' })
      setEditing(null)
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not save', message: err?.message || 'Failed to save the price' }),
  })

  const rows: PriceRow[] = useMemo(() => {
    const all: PriceRow[] = (list?.[tab] ?? []) as PriceRow[]
    const term = search.trim().toLowerCase()
    return all.filter((row) =>
      (!onlyOwn || row.bay_price !== null) &&
      (!term || row.name.toLowerCase().includes(term) || (row.code || '').toLowerCase().includes(term)))
  }, [list, tab, search, onlyOwn])

  const ownCount = ((list?.products ?? []) as PriceRow[]).filter((r) => r.bay_price !== null).length +
    ((list?.services ?? []) as PriceRow[]).filter((r) => r.bay_price !== null).length

  const submit = (row: PriceRow, value: string) => {
    const body = tab === 'products' ? { product: row.id, price: value } : { service: row.id, price: value }
    save.mutate(body)
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-3">
          <Link href={`/channels/lubebays/${lubebayId}`} className="text-gray-500 hover:text-gray-800" aria-label="Back to the lube bay">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Tag className="w-6 h-6" /> Prices{list?.lubebay_name ? ` — ${list.lubebay_name}` : ''}
            </h1>
            <p className="text-sm text-gray-600">
              This bay sells at the standard price unless it has its own price for an item.
              {ownCount > 0 && ` ${ownCount} item${ownCount === 1 ? ' has' : 's have'} a price for this bay.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-md border border-gray-200 overflow-hidden">
            {(['products', 'services'] as const).map((key) => (
              <button key={key} type="button" onClick={() => { setTab(key); setEditing(null) }}
                className={`px-4 py-2 text-sm ${tab === key ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
                {key === 'products' ? 'Lubricants & filters' : 'Services'}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or code..."
              className="pl-9 pr-3 py-2 border border-gray-300 rounded-md text-sm w-64" />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={onlyOwn} onChange={(e) => setOnlyOwn(e.target.checked)} />
            Only this bay&apos;s own prices
          </label>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {isLoading ? (
            <div className="p-10 text-center text-gray-500 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading prices...
            </div>
          ) : error ? (
            <div className="p-10 text-center text-red-600">{(error as any)?.message || 'Could not load the price list.'}</div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-gray-500">Nothing to show.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">{tab === 'products' ? 'Product' : 'Service'}</th>
                    {tab === 'products' && <th className="px-4 py-3 text-right font-semibold">Cost</th>}
                    <th className="px-4 py-3 text-right font-semibold">Standard price</th>
                    <th className="px-4 py-3 text-right font-semibold">This bay&apos;s price</th>
                    {tab === 'products' && <th className="px-4 py-3 text-right font-semibold">Margin</th>}
                    {canEdit && <th className="px-4 py-3 text-right font-semibold" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((row) => {
                    const key = `${tab}-${row.id}`
                    const isEditing = editing?.key === key
                    const margin = row.price - (row.cost_price ?? 0)
                    return (
                      <tr key={key} className={row.bay_price !== null ? 'bg-amber-50/40' : ''}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900">{row.name}</div>
                          <div className="text-xs text-gray-500">
                            {[row.code, row.category ? CATEGORY_LABELS[row.category] ?? row.category.replace(/_/g, ' ') : null].filter(Boolean).join(' · ')}
                          </div>
                        </td>
                        {tab === 'products' && <td className="px-4 py-3 text-right text-gray-600">{formatCurrency(row.cost_price ?? 0)}</td>}
                        <td className="px-4 py-3 text-right text-gray-600">{formatCurrency(row.standard_price)}</td>
                        <td className="px-4 py-3 text-right">
                          {isEditing ? (
                            <input type="number" min="0.01" step="0.01" autoFocus value={editing.value}
                              onChange={(e) => setEditing({ key, value: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') submit(row, editing.value)
                                if (e.key === 'Escape') setEditing(null)
                              }}
                              className="w-32 px-2 py-1 border border-gray-300 rounded text-right" />
                          ) : row.bay_price !== null ? (
                            <span className="font-semibold text-amber-800">{formatCurrency(row.bay_price)}</span>
                          ) : (
                            <span className="text-gray-400">Standard</span>
                          )}
                        </td>
                        {tab === 'products' && (
                          <td className={`px-4 py-3 text-right font-medium ${margin > 0 ? 'text-green-700' : 'text-red-700'}`}>
                            {formatCurrency(margin)}
                          </td>
                        )}
                        {canEdit && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {isEditing ? (
                              <div className="flex justify-end gap-2">
                                <Button size="sm" disabled={save.isPending || !editing.value} onClick={() => submit(row, editing.value)}>
                                  {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                              </div>
                            ) : (
                              <div className="flex justify-end gap-2">
                                <Button size="sm" variant="outline"
                                  onClick={() => setEditing({ key, value: String(row.bay_price ?? row.standard_price ?? '') })}>
                                  {row.bay_price !== null ? 'Change' : 'Set bay price'}
                                </Button>
                                {row.bay_price !== null && (
                                  <Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => submit(row, '')}>
                                    Use standard
                                  </Button>
                                )}
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  )
}
