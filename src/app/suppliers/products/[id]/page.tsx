'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Search, Package, Building, DollarSign, CheckCircle, AlertTriangle, XCircle } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import apiClient from '@/lib/apiClient'
import { formatCurrency } from '@/lib/utils'
import { StatValue, StatHint } from '@/components/ui/StatValue'

const CATEGORY_LABELS: Record<string, string> = {
  engine_oil: 'Engine Oils',
  hydraulic_oil: 'Hydraulic Oils',
  gear_oil: 'Gear Oils',
  brake_fluid: 'Brake Fluids',
  coolant: 'Coolants',
  grease: 'Greases',
  filter: 'Filters',
  additive: 'Additives',
  other: 'Other',
}

const getAvailabilityBadge = (product: any) => {
  if (!product.is_active) {
    return (
      <span className="px-2 py-1 rounded-full text-xs font-medium border bg-gray-100 text-gray-800 border-gray-200">Inactive</span>
    )
  }
  if (product.is_purchasable === false) {
    return (
      <span className="px-2 py-1 rounded-full text-xs font-medium border bg-yellow-100 text-yellow-800 border-yellow-200">Not purchasable</span>
    )
  }
  return (
    <span className="px-2 py-1 rounded-full text-xs font-medium border bg-green-100 text-green-800 border-green-200">Active</span>
  )
}

const marginPercent = (cost: number, price: number): string | null => {
  if (!(cost > 0) || !(price > 0)) return null
  return (((price - cost) / cost) * 100).toFixed(1)
}

export default function SupplierProductsViewPage() {
  const params = useParams()
  const router = useRouter()
  const supplierId = params?.id as string
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 20

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchTerm])

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch])

  const {
    data: supplier,
    isLoading: supplierLoading,
    error: supplierError,
  } = useQuery({
    queryKey: ['supplier', supplierId],
    queryFn: () => apiClient.getSupplierById(supplierId),
    enabled: !!supplierId,
  })

  // Products whose primary supplier is this supplier (matched by name on the backend,
  // ignoring case / spacing / punctuation).
  const {
    data: productsData,
    isLoading: productsLoading,
    error: productsError,
    refetch,
  } = useQuery({
    queryKey: ['supplier-products', supplierId, debouncedSearch, currentPage],
    queryFn: () => apiClient.get('/products/', {
      supplier: supplierId,
      search: debouncedSearch || undefined,
      page: currentPage,
      size: pageSize,
    }),
    enabled: !!supplierId,
  })

  const products: any[] = (productsData as any)?.results || (Array.isArray(productsData) ? productsData : [])
  const totalCount: number = (productsData as any)?.paginator?.count ?? products.length
  const totalPages: number = (productsData as any)?.paginator?.total_pages || 1

  if (supplierLoading) {
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            <p className="mt-2 text-gray-500">Loading supplier products...</p>
          </div>
        </div>
      </AppLayout>
    )
  }

  if (supplierError || !supplier) {
    return (
      <AppLayout>
        <div className="p-6">
          <div className="text-center py-12">
            <Building className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">
              {(supplierError as any)?.status === 404 || !supplierError
                ? 'Supplier not found.'
                : (supplierError as any)?.message || 'Error loading supplier.'}
            </p>
            <Button variant="outline" className="mt-4" onClick={() => router.push('/suppliers/products')}>
              Back to Suppliers
            </Button>
          </div>
        </div>
      </AppLayout>
    )
  }

  const activeCount = products.filter((p) => p.is_active).length
  const costs = products.map((p) => Number(p.cost_price) || 0).filter((c) => c > 0)
  const avgCost = costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : 0

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              onClick={() => router.push('/suppliers/products')}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Products from {supplier.name}</h1>
              <p className="text-gray-600">Products whose primary supplier is {supplier.name}</p>
            </div>
          </div>
        </div>

        {/* Supplier Info Card */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                <Building className="w-6 h-6 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">{supplier.name}</h3>
                <p className="text-sm text-gray-600">{supplier.contact_person}</p>
                <p className="text-sm text-gray-500">{[supplier.email, supplier.phone].filter(Boolean).join(' • ')}</p>
              </div>
              <div className="sm:text-right">
                <div className="text-sm text-gray-500">Total Products</div>
                <div className="text-2xl font-bold text-primary">{totalCount}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Search */}
        <div className="flex items-center gap-4">
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search products..."
                className="w-full pl-10 pr-4 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Products Table */}
        <Card>
          <CardContent className="p-0">
            {productsLoading ? (
              <div className="p-12 text-center text-gray-500">Loading products...</div>
            ) : productsError ? (
              <div className="p-12 text-center">
                <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
                <p className="text-red-500 mb-4">{(productsError as any)?.message || 'Error loading products.'}</p>
                <Button variant="outline" onClick={() => refetch()}>Retry</Button>
              </div>
            ) : products.length === 0 ? (
              <div className="p-12 text-center">
                <Package className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No products found</h3>
                <p className="text-gray-500">
                  {debouncedSearch
                    ? 'Try adjusting your search term'
                    : `No products list ${supplier.name} as their primary supplier`}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Product</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Category</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-900">Pack Sizes</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Cost Price</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Bulk Price</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-900">Retail Price</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-900">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {products.map((product: any) => {
                      const cost = Number(product.cost_price) || 0
                      const bulk = Number(product.bulk_selling_price) || 0
                      const retail = Number(product.retail_selling_price) || 0
                      const bulkMargin = marginPercent(cost, bulk)
                      return (
                        <tr
                          key={product.id}
                          className="hover:bg-gray-50 cursor-pointer"
                          onClick={() => router.push(`/products/${product.id}`)}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                                <Package className="w-4 h-4 text-blue-600" />
                              </div>
                              <div>
                                <div className="font-medium text-gray-900">{product.name}</div>
                                <div className="text-sm text-gray-500">
                                  {product.code || '-'}
                                  {product.supplier_code ? ` • Supplier code ${product.supplier_code}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                              {CATEGORY_LABELS[product.category] || product.category || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-700">
                            {[
                              product.bulk_size ? `Bulk ${Number(product.bulk_size)}` : null,
                              product.retail_size ? `Retail ${Number(product.retail_size)}` : null,
                            ].filter(Boolean).join(' / ') || '-'}
                            <div className="text-xs text-gray-500">{product.unit_of_measure}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-gray-900">
                            {formatCurrency(cost)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="font-semibold text-green-600">{formatCurrency(bulk)}</div>
                            {bulkMargin && <div className="text-xs text-gray-500">{bulkMargin}% margin</div>}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-gray-900">
                            {formatCurrency(retail)}
                          </td>
                          <td className="py-3 px-4 text-center">{getAvailabilityBadge(product)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {!productsLoading && !productsError && totalCount > 0 && (
          <Card>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />
          </Card>
        )}

        {/* Summary Stats (current page) */}
        {products.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <Package className="w-5 h-5 text-blue-600" />
                  <div>
                    <p className="text-sm text-gray-600 flex items-center gap-1">Total Products <StatHint /></p>
                    <p className="text-xl font-bold text-gray-900"><StatValue value={totalCount} format="number" /></p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  {activeCount === products.length ? (
                    <CheckCircle className="w-5 h-5 text-green-600" />
                  ) : (
                    <XCircle className="w-5 h-5 text-yellow-600" />
                  )}
                  <div>
                    <p className="text-sm text-gray-600 flex items-center gap-1">Active (this page) <StatHint /></p>
                    <p className="text-xl font-bold text-green-600"><StatValue value={activeCount} format="number" /></p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-primary-600" />
                  <div>
                    <p className="text-sm text-gray-600 flex items-center gap-1">Avg. Cost Price (this page) <StatHint /></p>
                    <p className="text-xl font-bold text-primary-600"><StatValue value={avgCost} /></p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
