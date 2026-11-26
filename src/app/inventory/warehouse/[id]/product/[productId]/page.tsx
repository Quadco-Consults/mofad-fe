'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams, useRouter } from 'next/navigation'
import { AppLayout } from '@/components/layout/AppLayout'
import api from '@/lib/apiClient'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import { ArrowLeft, Package, FileText, Loader2, AlertCircle as AlertCircleIcon } from 'lucide-react'

export default function WarehouseProductDetailPage() {
  const params = useParams()
  const router = useRouter()
  const warehouseId = Number(params?.id)
  const productId = Number(params?.productId)

  const [activeTab, setActiveTab] = useState<'details' | 'bincard'>('details')

  // Fetch warehouse details
  const { data: warehouseData, isLoading: warehouseLoading } = useQuery({
    queryKey: ['warehouse', warehouseId],
    queryFn: () => api.getWarehouseById(warehouseId),
    enabled: !!warehouseId
  })

  // Fetch warehouse inventory for this product (includes product details from backend)
  const { data: inventoryResponse, isLoading: inventoryLoading } = useQuery({
    queryKey: ['warehouse-inventory', warehouseId, productId],
    queryFn: async () => {
      const response = await api.getWarehouseInventory(warehouseId)
      // Backend returns inventory in "inventory" field, and product is just an ID number
      const items = response?.inventory || []
      const inventoryItem = items.find((item: any) => item.product === productId)

      if (inventoryItem) {
        // Transform to match expected structure, including product details from serializer
        return {
          id: inventoryItem.id,
          current_stock: parseFloat(String(inventoryItem.quantity_on_hand || 0)),
          reorder_level: parseFloat(String(inventoryItem.reorder_point || 0)),
          unit_cost: parseFloat(String(inventoryItem.average_cost || 0)),
          total_value: parseFloat(String(inventoryItem.total_cost_value || 0)),
          last_updated: inventoryItem.last_movement_date,
          status: parseFloat(String(inventoryItem.quantity_on_hand || 0)) === 0 ? 'out-of-stock' :
                  parseFloat(String(inventoryItem.quantity_on_hand || 0)) <= parseFloat(String(inventoryItem.reorder_point || 0)) ? 'low-stock' :
                  'in-stock',
          // Product details from the enhanced serializer
          product: {
            id: inventoryItem.product,
            code: inventoryItem.product_code,
            name: inventoryItem.product_name,
            description: (inventoryItem as any).product_description || '',
            category: (inventoryItem as any).product_category || '',
            brand: (inventoryItem as any).product_brand || '',
            unit_of_measure: (inventoryItem as any).product_unit_of_measure || '',
            cost_price: parseFloat(String((inventoryItem as any).product_cost_price || 0)),
            bulk_selling_price: parseFloat(String((inventoryItem as any).product_bulk_selling_price || 0)),
            retail_selling_price: parseFloat(String((inventoryItem as any).product_retail_selling_price || 0)),
          }
        }
      }
      return null
    },
    enabled: !!(warehouseId && productId)
  })

  // Extract product data from inventory response
  const productData = inventoryResponse?.product
  const productLoading = inventoryLoading

  // Fetch stock transactions (bin card data) using dedicated endpoint
  const { data: binCardData, isLoading: transactionsLoading } = useQuery({
    queryKey: ['bin-card', warehouseId, productId],
    queryFn: async () => {
      try {
        console.log('[Product Page] Fetching bin card for warehouse:', warehouseId, 'product:', productId)
        const result = await api.getProductBinCard(warehouseId, productId)
        console.log('[Product Page] Bin card data received:', result)
        return result
      } catch (error) {
        console.error('Error fetching bin card:', error)
        return {
          warehouse_id: warehouseId,
          warehouse_name: '',
          product_id: productId,
          product_name: '',
          current_quantity: 0,
          total_receipts: 0,
          total_issues: 0,
          transaction_count: 0,
          transactions: []
        }
      }
    },
    enabled: !!(warehouseId && productId)
  })

  // Extract transactions from bin card response
  const transactions = binCardData?.transactions || []
  const transactionCount = transactions.length

  // Get totals from bin card data
  const totals = {
    received: binCardData?.total_receipts || 0,
    issued: binCardData?.total_issues || 0
  }

  const isLoading = warehouseLoading || productLoading || inventoryLoading
  const inventoryItem = inventoryResponse

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'in-stock':
        return <span className="px-2 py-1 text-xs rounded-full bg-green-100 text-green-800">In Stock</span>
      case 'low-stock':
        return <span className="px-2 py-1 text-xs rounded-full bg-yellow-100 text-yellow-800">Low Stock</span>
      case 'out-of-stock':
        return <span className="px-2 py-1 text-xs rounded-full bg-red-100 text-red-800">Out of Stock</span>
      default:
        return <span className="px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-800">{status}</span>
    }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <button
            onClick={() => router.push(`/inventory/warehouse/${warehouseId}`)}
            className="flex items-center text-sm text-gray-600 hover:text-gray-900 mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Warehouse
          </button>

          {isLoading ? (
            <div className="flex items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
              <div>
                <div className="h-8 w-64 bg-gray-200 rounded animate-pulse"></div>
                <div className="h-4 w-32 bg-gray-200 rounded mt-2 animate-pulse"></div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center">
                <Package className="w-8 h-8 text-gray-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {productData?.name || 'Product Details'}
                </h1>
                <p className="text-gray-600 font-mono">{productData?.code || ''}</p>
                <p className="text-sm text-gray-500">
                  {warehouseData?.name} - {warehouseData?.location}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="flex items-center justify-center p-12">
            <div className="text-center">
              <Loader2 className="h-8 w-8 animate-spin mx-auto text-orange-500 mb-4" />
              <p className="text-gray-600">Loading product details...</p>
            </div>
          </div>
        )}

        {/* Content */}
        {!isLoading && (
          <div className="bg-white rounded-lg shadow-sm">
            {/* Tab Navigation */}
            <div className="border-b border-gray-200">
              <nav className="flex space-x-8 px-6" aria-label="Tabs">
                <button
                  onClick={() => setActiveTab('details')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === 'details'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4" />
                    Product Details
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('bincard')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === 'bincard'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Bin Card
                  </div>
                </button>
              </nav>
            </div>

            {/* Tab Content */}
            <div className="p-6">
              {activeTab === 'details' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h4 className="font-semibold text-gray-900 mb-3">Product Information</h4>
                      <div className="space-y-2 text-sm">
                        <p><span className="font-medium text-gray-600">Product Code:</span> <span className="text-gray-900">{productData?.code || 'N/A'}</span></p>
                        <p><span className="font-medium text-gray-600">Product Name:</span> <span className="text-gray-900">{productData?.name || 'N/A'}</span></p>
                        <p><span className="font-medium text-gray-600">Category:</span> <span className="text-gray-900">{productData?.category || 'N/A'}</span></p>
                        <p><span className="font-medium text-gray-600">Brand:</span> <span className="text-gray-900">{productData?.brand || 'N/A'}</span></p>
                        <p><span className="font-medium text-gray-600">Unit of Measure:</span> <span className="text-gray-900 capitalize">{productData?.unit_of_measure || 'N/A'}</span></p>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-semibold text-gray-900 mb-3">Stock Information</h4>
                      <div className="space-y-2 text-sm">
                        <p><span className="font-medium text-gray-600">Current Stock:</span> <span className="text-gray-900 font-semibold">{inventoryItem?.current_stock?.toLocaleString() || '0'} units</span></p>
                        <p><span className="font-medium text-gray-600">Reorder Level:</span> <span className="text-gray-900">{inventoryItem?.reorder_level || '0'} units</span></p>
                        <p><span className="font-medium text-gray-600">Unit Cost:</span> <span className="text-gray-900 font-semibold">₦{(inventoryItem?.unit_cost || productData?.cost_price || 0).toLocaleString()}</span></p>
                        <p><span className="font-medium text-gray-600">Total Value:</span> <span className="text-gray-900 font-semibold">₦{(inventoryItem?.total_value || 0).toLocaleString()}</span></p>
                      </div>
                    </div>
                  </div>

                  <div className="border-t pt-4">
                    <h4 className="font-semibold text-gray-900 mb-3">Pricing Information</h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="font-medium text-gray-600">Cost Price</p>
                        <p className="text-gray-900 font-semibold">₦{(productData?.cost_price || 0).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="font-medium text-gray-600">Bulk Selling Price</p>
                        <p className="text-gray-900 font-semibold">₦{(productData?.bulk_selling_price || 0).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="font-medium text-gray-600">Retail Selling Price</p>
                        <p className="text-gray-900 font-semibold">₦{(productData?.retail_selling_price || 0).toLocaleString()}</p>
                      </div>
                    </div>
                  </div>

                  <div className="border-t pt-4">
                    <h4 className="font-semibold text-gray-900 mb-3">Location & Status</h4>
                    <div className="space-y-2 text-sm">
                      <p><span className="font-medium text-gray-600">Warehouse:</span> <span className="text-gray-900">{warehouseData?.name || 'N/A'}</span></p>
                      <p><span className="font-medium text-gray-600">Warehouse Code:</span> <span className="text-gray-900">{warehouseData?.code || 'N/A'}</span></p>
                      <p><span className="font-medium text-gray-600">Warehouse Location:</span> <span className="text-gray-900">{warehouseData?.location || 'N/A'}</span></p>
                      <p><span className="font-medium text-gray-600">Last Updated:</span> <span className="text-gray-900">{inventoryItem?.last_updated || 'N/A'}</span></p>
                      <p><span className="font-medium text-gray-600">Status:</span> {inventoryItem?.status ? getStatusBadge(inventoryItem.status) : getStatusBadge('out-of-stock')}</p>
                    </div>
                  </div>

                  {productData?.description && (
                    <div className="border-t pt-4">
                      <h4 className="font-semibold text-gray-900 mb-2">Description</h4>
                      <p className="text-sm text-gray-700">{productData.description}</p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'bincard' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">Bin Card - Product Movement</h3>
                      <p className="text-sm text-gray-600">Track all inventory transactions for this product in {warehouseData?.name}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-sm text-gray-500 flex items-center justify-end gap-1">Current Stock Balance <StatHint /></div>
                      <div className="text-2xl font-bold text-orange-600">
                        <StatValue value={inventoryItem?.current_stock || 0} format="number" suffix=" units" />
                      </div>
                    </div>
                  </div>

                  {transactionsLoading ? (
                    <div className="flex items-center justify-center p-12">
                      <div className="text-center">
                        <Loader2 className="h-8 w-8 animate-spin mx-auto text-orange-500 mb-4" />
                        <p className="text-gray-600">Loading bin card transactions...</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="bg-white rounded-lg shadow-sm overflow-hidden border">
                        <div className="overflow-x-auto">
                          <table className="min-w-full">
                            <thead className="bg-gradient-to-r from-orange-500 to-amber-500">
                              <tr>
                                <th className="px-4 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">Date</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">Ref. No</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">Description</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">Type</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-white uppercase tracking-wider">Received</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-white uppercase tracking-wider">Issued</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-white uppercase tracking-wider">Balance</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">Performed By</th>
                              </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                              {transactions.length > 0 ? (
                                transactions.map((txn: any, index: number) => {
                                  const type = txn.transaction_type?.toLowerCase() || ''
                                  const quantityIn = parseFloat(txn.quantity_in || 0)
                                  const quantityOut = parseFloat(txn.quantity_out || 0)

                                  const typeColors: Record<string, string> = {
                                    'receipt': 'bg-green-100 text-green-800',
                                    'issue': 'bg-red-100 text-red-800',
                                    'transfer_in': 'bg-blue-100 text-blue-800',
                                    'transfer_out': 'bg-orange-100 text-orange-800',
                                    'adjustment': 'bg-purple-100 text-purple-800',
                                    'loss': 'bg-gray-100 text-gray-800',
                                    'return': 'bg-teal-100 text-teal-800',
                                  }

                                  const typeLabels: Record<string, string> = {
                                    'receipt': 'Receipt',
                                    'issue': 'Issue',
                                    'transfer_in': 'Transfer In',
                                    'transfer_out': 'Transfer Out',
                                    'adjustment': 'Adjustment',
                                    'loss': 'Loss',
                                    'return': 'Return',
                                  }

                                  return (
                                    <tr key={txn.id || index} className="hover:bg-gray-50">
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                        {new Date(txn.transaction_date || txn.created_at).toLocaleDateString('en-GB')}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm font-mono text-blue-600">
                                        {txn.reference_number || 'N/A'}
                                      </td>
                                      <td className="px-4 py-3 text-sm text-gray-600">
                                        {txn.description || txn.reason || txn.notes || typeLabels[type] || type}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap">
                                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${typeColors[type] || 'bg-gray-100 text-gray-800'}`}>
                                          {typeLabels[type] || type.replace(/_/g, ' ').toUpperCase()}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right">
                                        {quantityIn > 0 ? (
                                          <span className="font-semibold text-green-600">+{quantityIn.toLocaleString()}</span>
                                        ) : (
                                          <span className="text-gray-400">-</span>
                                        )}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right">
                                        {quantityOut > 0 ? (
                                          <span className="font-semibold text-red-600">-{quantityOut.toLocaleString()}</span>
                                        ) : (
                                          <span className="text-gray-400">-</span>
                                        )}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-semibold text-gray-900">
                                        {parseFloat(txn.balance_after || txn.quantity_after || txn.stock_balance || 0).toLocaleString()}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                        {txn.created_by_name || txn.created_by?.username || txn.created_by?.first_name || 'System'}
                                      </td>
                                    </tr>
                                  )
                                })
                              ) : (
                                <tr>
                                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                                    <Package className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                                    <p>No transaction history available for this product in this warehouse</p>
                                    <p className="text-sm text-gray-400 mt-1">Transactions will appear here once goods are received or issued</p>
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
                        <div className="bg-green-50 p-4 rounded-lg">
                          <div className="text-sm text-green-800 font-medium flex items-center gap-1">Total Received <StatHint /></div>
                          <div className="text-2xl font-bold text-green-600"><StatValue value={totals.received} format="number" /></div>
                        </div>
                        <div className="bg-red-50 p-4 rounded-lg">
                          <div className="text-sm text-red-800 font-medium flex items-center gap-1">Total Issued <StatHint /></div>
                          <div className="text-2xl font-bold text-red-600"><StatValue value={totals.issued} format="number" /></div>
                        </div>
                        <div className="bg-blue-50 p-4 rounded-lg">
                          <div className="text-sm text-blue-800 font-medium flex items-center gap-1">Current Balance <StatHint /></div>
                          <div className="text-2xl font-bold text-blue-600"><StatValue value={inventoryItem?.current_stock || 0} format="number" /></div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
