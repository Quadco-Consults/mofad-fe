'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Package, Plus, Trash2, Wrench, X } from 'lucide-react'

import { Button } from '@/components/ui/Button'
import apiClient from '@/lib/apiClient'
import { formatCurrency } from '@/lib/utils'

/** One lube bay sale to create: services and products are recorded as separate transactions. */
export interface LubebaySalePayload {
  lubebay: number
  transaction_type: 'services' | 'lubricant_sales'
  payment_method: string
  bank_reference?: string
  comment?: string
  items: Array<{ service?: number; product?: number; quantity: number; unit_price: number }>
}

interface Line {
  id: string
  quantity: string
  unit_price: string
}

const newLine = (): Line => ({ id: '', quantity: '1', unit_price: '' })
const asList = (data: any): any[] => (Array.isArray(data) ? data : data?.results ?? [])

/** Selling price at the bay: the product's LubeBay price scheme, else its retail price. */
const bayPrice = (row: any): number => {
  // The bay inventory API sends them as product_price_schemes.
  const scheme = (row.product_price_schemes || row.price_schemes || []).find((s: any) => s.is_active !== false && /lubebay$/i.test(s.name || ''))
  return Number(scheme?.price) || Number(row.product_retail_selling_price) || 0
}

interface RecordSaleModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (sales: LubebaySalePayload[]) => void
  isLoading: boolean
}

/**
 * Record a lube bay sale: services (tyre change, balancing, alignment, patch...) and products
 * (lubricants, filters) from the bay's own store. Product lines deplete the bay's stock when the
 * sale is confirmed, so only what the bay holds can be chosen.
 */
export function RecordSaleModal({ isOpen, onClose, onSubmit, isLoading }: RecordSaleModalProps) {
  const [lubebay, setLubebay] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [bankReference, setBankReference] = useState('')
  const [comment, setComment] = useState('')
  const [services, setServices] = useState<Line[]>([newLine()])
  const [products, setProducts] = useState<Line[]>([])

  const { data: lubebaysList } = useQuery({
    queryKey: ['lubebays-list'],
    queryFn: () => apiClient.getLubebays(),
    enabled: isOpen,
  })
  const { data: servicesList } = useQuery({
    queryKey: ['services-list', 'active'],
    queryFn: () => apiClient.getServices({ is_active: true, page_size: 200 }),
    enabled: isOpen,
  })
  const { data: bayStock, isLoading: stockLoading } = useQuery({
    queryKey: ['lubebay-inventory', lubebay],
    queryFn: () => apiClient.get(`/lubebays/${lubebay}/inventory/`),
    enabled: isOpen && !!lubebay,
  })

  // This bay's prices: its own where it has one (location pricing), else the standard price.
  const { data: priceList } = useQuery({
    queryKey: ['lubebay-price-list', lubebay],
    queryFn: () => apiClient.get(`/lubebays/${lubebay}/price-list/`),
    enabled: isOpen && !!lubebay,
  })
  const bayServicePrice = (service: any): number => {
    const row = ((priceList as any)?.services ?? []).find((r: any) => r.id === service?.id)
    return row ? Number(row.price) || 0 : Number(service?.base_price) || 0
  }
  const bayProductPrice = (stockRow: any): number => {
    const row = ((priceList as any)?.products ?? []).find((r: any) => r.id === stockRow?.product)
    return row ? Number(row.price) || 0 : bayPrice(stockRow)
  }

  useEffect(() => {
    if (!priceList) return
    setServices((lines) => lines.map((line) => {
      if (!line.id) return line
      const service = serviceOptions.find((s: any) => String(s.id) === line.id)
      return service ? { ...line, unit_price: String(bayServicePrice(service)) } : line
    }))
    setProducts((lines) => lines.map((line) => {
      const row = stockFor(line.id)
      return row ? { ...line, unit_price: String(bayProductPrice(row)) } : line
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priceList])

  const lubebays = asList(lubebaysList)
  const serviceOptions = asList(servicesList)
  const stock: any[] = ((bayStock as any)?.inventory ?? []).filter((row: any) => Number(row.quantity_on_hand) > 0)
  const stockFor = (productId: string) => stock.find((row: any) => String(row.product) === productId)

  const reset = () => {
    setLubebay('')
    setPaymentMethod('cash')
    setBankReference('')
    setComment('')
    setServices([newLine()])
    setProducts([])
  }

  const close = () => {
    reset()
    onClose()
  }

  const update = (setter: typeof setServices, index: number, patch: Partial<Line>) =>
    setter((lines) => lines.map((line, i) => (i === index ? { ...line, ...patch } : line)))

  const lineTotal = (line: Line) => (Number(line.quantity) || 0) * (Number(line.unit_price) || 0)
  const filled = (lines: Line[]) => lines.filter((line) => line.id && Number(line.quantity) > 0)
  const servicesTotal = filled(services).reduce((sum, line) => sum + lineTotal(line), 0)
  const productsTotal = filled(products).reduce((sum, line) => sum + lineTotal(line), 0)

  // A product line asking for more than the bay holds would be refused at confirmation
  const overStock = filled(products).some((line) => Number(line.quantity) > Number(stockFor(line.id)?.quantity_on_hand || 0))
  const nothingEntered = filled(services).length + filled(products).length === 0
  // Prices come from the catalogue (service price; product's LubeBay or retail price) and can't be
  // typed in. A line whose item has no price set blocks the sale until the price is set.
  const unpriced = [...filled(services), ...filled(products)].some((line) => !(Number(line.unit_price) > 0))

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const common = {
      lubebay: Number(lubebay),
      payment_method: paymentMethod,
      bank_reference: bankReference.trim() || undefined,
      comment: comment.trim() || undefined,
    }
    const sales: LubebaySalePayload[] = []
    if (filled(services).length) {
      sales.push({
        ...common,
        transaction_type: 'services',
        items: filled(services).map((line) => ({
          service: Number(line.id), quantity: Number(line.quantity), unit_price: Number(line.unit_price) || 0,
        })),
      })
    }
    if (filled(products).length) {
      sales.push({
        ...common,
        transaction_type: 'lubricant_sales',
        items: filled(products).map((line) => ({
          product: Number(line.id), quantity: Number(line.quantity), unit_price: Number(line.unit_price) || 0,
        })),
      })
    }
    onSubmit(sales)
  }

  if (!isOpen) return null

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm'
  // Fixed-width fields on a line (quantity) - without w-full, so the item picker keeps its room.
  const fieldClass = 'px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm shrink-0'
  const priceCell = (price: string) => (
    <div className={`w-32 shrink-0 px-2 py-2 text-sm text-right rounded-md border ${Number(price) > 0 ? 'bg-gray-50 border-gray-200 text-gray-900' : 'bg-red-50 border-red-200 text-red-600'}`}
      title="Price from the catalogue">
      {Number(price) > 0 ? formatCurrency(Number(price)) : (price === '' ? '-' : 'No price set')}
    </div>
  )

  return createPortal(
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <h2 className="text-lg font-semibold">Record lube bay sale</h2>
            <p className="text-sm text-gray-500">Services, and lubricants and filters from the bay's store</p>
          </div>
          <Button variant="ghost" size="sm" onClick={close} className="h-8 w-8 p-0" aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-5">
          <label className="block">
            <span className="block text-sm font-medium mb-1">Lube bay *</span>
            <select required className={inputClass} value={lubebay}
              onChange={(e) => { setLubebay(e.target.value); setProducts([]) }}>
              <option value="">Select lube bay</option>
              {lubebays.map((bay: any) => (
                <option key={bay.id} value={bay.id}>{bay.name} ({bay.code})</option>
              ))}
            </select>
          </label>

          {/* Services */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium flex items-center gap-2"><Wrench className="w-4 h-4" /> Services</h3>
              <Button type="button" variant="outline" size="sm" onClick={() => setServices((l) => [...l, newLine()])}>
                <Plus className="w-4 h-4 mr-1" /> Add service
              </Button>
            </div>
            <div className="space-y-2">
              {services.map((line, index) => (
                <div key={index} className="flex gap-2 items-center">
                  <select className={`${inputClass} flex-1 min-w-0`} value={line.id}
                    onChange={(e) => {
                      const service = serviceOptions.find((s: any) => String(s.id) === e.target.value)
                      update(setServices, index, { id: e.target.value, unit_price: service ? String(bayServicePrice(service)) : '' })
                    }}>
                    <option value="">Select service</option>
                    {serviceOptions.map((service: any) => (
                      <option key={service.id} value={service.id}>
                        {service.name} - {formatCurrency(bayServicePrice(service))}
                      </option>
                    ))}
                  </select>
                  <input type="number" min="1" step="1" aria-label="Quantity" className={`${fieldClass} w-20`} value={line.quantity}
                    onChange={(e) => update(setServices, index, { quantity: e.target.value })} />
                  {priceCell(line.unit_price)}
                  <Button type="button" variant="ghost" size="sm" aria-label="Remove service"
                    onClick={() => setServices((l) => l.filter((_, i) => i !== index))}>
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </Button>
                </div>
              ))}
            </div>
          </section>

          {/* Products */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium flex items-center gap-2"><Package className="w-4 h-4" /> Lubricants &amp; filters</h3>
              <Button type="button" variant="outline" size="sm" disabled={!lubebay || stock.length === 0}
                onClick={() => setProducts((l) => [...l, newLine()])}>
                <Plus className="w-4 h-4 mr-1" /> Add product
              </Button>
            </div>
            {!lubebay ? (
              <p className="text-sm text-gray-500">Select the lube bay to sell from its store.</p>
            ) : stockLoading ? (
              <p className="text-sm text-gray-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading the bay's stock...</p>
            ) : stock.length === 0 ? (
              <p className="text-sm text-gray-500">This bay's store has no stock. Products reach it on a PRF from MOFAD.</p>
            ) : (
              <div className="space-y-2">
                {products.map((line, index) => {
                  const held = Number(stockFor(line.id)?.quantity_on_hand || 0)
                  const tooMany = !!line.id && Number(line.quantity) > held
                  return (
                    <div key={index}>
                      <div className="flex gap-2 items-center">
                        <select className={`${inputClass} flex-1 min-w-0`} value={line.id}
                          onChange={(e) => {
                            const row = stockFor(e.target.value)
                            update(setProducts, index, { id: e.target.value, unit_price: row ? String(bayProductPrice(row)) : '' })
                          }}>
                          <option value="">Select product</option>
                          {stock.map((row: any) => (
                            <option key={row.product} value={row.product}>
                              {row.product_name} ({Number(row.quantity_on_hand)} in store)
                            </option>
                          ))}
                        </select>
                        <input type="number" min="1" step="1" aria-label="Quantity" className={`${fieldClass} w-20 ${tooMany ? 'border-red-500' : ''}`} value={line.quantity}
                          onChange={(e) => update(setProducts, index, { quantity: e.target.value })} />
                        {priceCell(line.unit_price)}
                        <Button type="button" variant="ghost" size="sm" aria-label="Remove product"
                          onClick={() => setProducts((l) => l.filter((_, i) => i !== index))}>
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </div>
                      {tooMany && <p className="text-xs text-red-600 mt-1">Only {held} in the bay's store</p>}
                      {!!line.id && !(Number(line.unit_price) > 0) && (
                        <p className="text-xs text-red-600 mt-1">This product has no LubeBay or retail price. Set it in Products before selling it.</p>
                      )}
                    </div>
                  )
                })}
                {products.length === 0 && <p className="text-sm text-gray-500">No products on this sale.</p>}
              </div>
            )}
          </section>

          <div className="p-3 bg-gray-50 rounded-md text-sm space-y-1">
            <div className="flex justify-between"><span>Services</span><span>{formatCurrency(servicesTotal)}</span></div>
            <div className="flex justify-between"><span>Lubricants &amp; filters</span><span>{formatCurrency(productsTotal)}</span></div>
            <div className="flex justify-between font-semibold border-t pt-1"><span>Total</span><span className="text-primary">{formatCurrency(servicesTotal + productsTotal)}</span></div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-sm font-medium mb-1">Payment method *</span>
              <select className={inputClass} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option value="cash">Cash</option>
                <option value="pos">POS</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="mobile">Mobile Payment</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-sm font-medium mb-1">Reference</span>
              <input type="text" placeholder="POS or transfer reference (optional)" className={inputClass}
                value={bankReference} onChange={(e) => setBankReference(e.target.value)} />
            </label>
          </div>

          <label className="block">
            <span className="block text-sm font-medium mb-1">Comment</span>
            <textarea rows={2} className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} />
          </label>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" onClick={close} className="flex-1">Cancel</Button>
            <Button type="submit" className="flex-1 mofad-btn-primary" disabled={isLoading || nothingEntered || overStock || unpriced || !lubebay}>
              {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
              Record sale
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
