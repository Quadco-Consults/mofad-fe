'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AppLayout } from '@/components/layout/AppLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useToast } from '@/components/ui/Toast'
import apiClient from '@/lib/apiClient'
import {
  ArrowLeft,
  Save,
  Send,
  Plus,
  Trash2,
  FileText,
  Building,
  Package,
  DollarSign,
  AlertTriangle,
  Loader2,
} from 'lucide-react'

// Mirrors modules/orders/models/memo.py (Memo.PRIORITY_CHOICES / CATEGORY_CHOICES)
const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
] as const

const CATEGORY_LABELS: Record<string, string> = {
  general: 'General',
  policy: 'Policy',
  announcement: 'Announcement',
  directive: 'Directive',
  circular: 'Circular',
  minutes: 'Meeting Minutes',
  report: 'Report',
  procurement: 'Procurement Request',
}

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  coo_review: 'COO Review',
  md_review: 'MD Review',
  approved: 'Approved',
  rejected: 'Rejected',
}

type Priority = typeof PRIORITY_OPTIONS[number]['value']

interface MemoItemForm {
  product: number
  quantity: number
  unit_price: number
  notes: string
}

interface MemoFormData {
  title: string
  subject: string
  content: string
  priority: Priority
  from_department: string
  to_department: string
  supplier: number | null
  delivery_warehouse: number | null
  items: MemoItemForm[]
}

const EMPTY_FORM: MemoFormData = {
  title: '',
  subject: '',
  content: '',
  priority: 'normal',
  from_department: '',
  to_department: '',
  supplier: null,
  delivery_warehouse: null,
  items: [],
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount || 0)

const toList = (data: any): any[] => {
  if (!data) return []
  if (Array.isArray(data)) return data
  if (Array.isArray(data.results)) return data.results
  return []
}

export default function EditMemoPage() {
  const params = useParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const memoId = params?.id as string

  const [formData, setFormData] = useState<MemoFormData>(EMPTY_FORM)
  const [initialised, setInitialised] = useState(false)

  // Memo being edited
  const {
    data: memo,
    isLoading: memoLoading,
    error: memoError,
    refetch: refetchMemo,
  } = useQuery({
    queryKey: ['memo', memoId],
    queryFn: () => apiClient.get(`/memos/${memoId}/`),
    enabled: !!memoId,
  })

  const isProcurement = memo?.category === 'procurement'

  // Departments (from/to routing)
  const { data: departmentsData } = useQuery({
    queryKey: ['departments', 'active'],
    queryFn: () => apiClient.get('/auth/departments/', { is_active: true, size: 100 }),
  })
  const departments = toList(departmentsData)

  // Procurement lookups - only needed for procurement memos
  const { data: suppliersData } = useQuery({
    queryKey: ['suppliers', 'memo-edit'],
    queryFn: () => apiClient.get('/suppliers/', { size: 100 }),
    enabled: isProcurement,
  })
  const suppliers = toList(suppliersData)

  const { data: warehousesData } = useQuery({
    queryKey: ['warehouses', 'memo-edit'],
    queryFn: () => apiClient.get('/warehouses/', { is_active: true }),
    enabled: isProcurement,
  })
  const warehouses = toList(warehousesData)

  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ['products', 'memo-edit', 'all-active'],
    queryFn: async () => {
      let all: any[] = []
      let page = 1
      let hasMore = true
      while (hasMore) {
        const response: any = await apiClient.get('/products/', { is_active: true, page, size: 100 })
        all = [...all, ...toList(response)]
        hasMore = response?.paginator?.next_page_number != null
        page++
      }
      return all
    },
    enabled: isProcurement,
  })
  const products = productsData || []

  // Populate the form once the memo arrives
  useEffect(() => {
    if (!memo || initialised) return
    setFormData({
      title: memo.title || '',
      subject: memo.subject || '',
      content: memo.content || '',
      priority: (memo.priority as Priority) || 'normal',
      from_department: memo.from_department || '',
      to_department: memo.to_department || '',
      supplier: memo.supplier ?? null,
      delivery_warehouse: memo.delivery_warehouse ?? null,
      items: (memo.items || []).map((item: any) => ({
        product: item.product,
        quantity: Number(item.quantity) || 0,
        unit_price: Number(item.unit_price) || 0,
        notes: item.notes || '',
      })),
    })
    setInitialised(true)
  }, [memo, initialised])

  const buildPayload = () => {
    const payload: Record<string, any> = {
      title: formData.title.trim(),
      subject: formData.subject.trim(),
      content: formData.content,
      priority: formData.priority,
      from_department: formData.from_department || null,
      to_department: formData.to_department || null,
    }
    if (isProcurement) {
      payload.supplier = formData.supplier || null
      payload.delivery_warehouse = formData.delivery_warehouse || null
      payload.items = formData.items.map((item) => ({
        product: item.product,
        quantity: item.quantity,
        unit_price: item.unit_price,
        notes: item.notes || '',
      }))
    }
    return payload
  }

  const saveMutation = useMutation({
    mutationFn: async ({ submit }: { submit: boolean }) => {
      await apiClient.patch(`/memos/${memoId}/`, buildPayload())
      if (submit) {
        await apiClient.post(`/memos/${memoId}/submit/`)
      }
      return submit
    },
    onSuccess: (submitted) => {
      queryClient.invalidateQueries({ queryKey: ['memo', memoId] })
      queryClient.invalidateQueries({ queryKey: ['memos'] })
      addToast({
        type: 'success',
        title: submitted ? 'Memo submitted' : 'Memo saved',
        message: submitted ? 'The memo has been saved and sent for COO review.' : 'Your changes have been saved.',
      })
      router.push(`/admin/memo/${memoId}`)
    },
    onError: (error: any) => {
      // The PATCH may have succeeded even if submit failed - refresh so the form reflects the server.
      queryClient.invalidateQueries({ queryKey: ['memo', memoId] })
      addToast({ type: 'error', title: 'Error', message: error?.message || 'Failed to save memo' })
    },
  })

  const validate = (): string | null => {
    if (!formData.title.trim()) return 'Please enter a title'
    if (!formData.subject.trim()) return 'Please enter a subject'
    if (!formData.content.trim()) return 'Please enter the memo content'
    if (isProcurement) {
      if (!formData.supplier) return 'Please select a supplier for this procurement memo'
      if (formData.items.length === 0) return 'Please add at least one item'
      if (formData.items.some((item) => !item.product)) return 'Please select a product for every item'
      if (formData.items.some((item) => !(item.quantity > 0))) return 'Every item needs a quantity greater than 0'
      const productIds = formData.items.map((item) => item.product)
      if (new Set(productIds).size !== productIds.length) return 'Each product can only appear once'
    }
    return null
  }

  const handleSave = (submit: boolean) => {
    const problem = validate()
    if (problem) {
      addToast({ type: 'warning', title: 'Check the form', message: problem })
      return
    }
    saveMutation.mutate({ submit })
  }

  const setField = <K extends keyof MemoFormData>(field: K, value: MemoFormData[K]) =>
    setFormData((prev) => ({ ...prev, [field]: value }))

  const addItem = () =>
    setFormData((prev) => ({
      ...prev,
      items: [...prev.items, { product: 0, quantity: 1, unit_price: 0, notes: '' }],
    }))

  const removeItem = (index: number) =>
    setFormData((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }))

  const updateItem = (index: number, field: keyof MemoItemForm, value: any) =>
    setFormData((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => {
        if (i !== index) return item
        const updated = { ...item, [field]: value }
        if (field === 'product' && value) {
          const product = products.find((p: any) => p.id === Number(value))
          if (product) {
            updated.unit_price = Number(product.cost_price) || 0
          }
        }
        return updated
      }),
    }))

  const totalAmount = formData.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0)
  const selectedSupplier = suppliers.find((s: any) => s.id === formData.supplier)

  if (memoLoading) {
    return (
      <AppLayout>
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-gray-200 rounded w-1/4"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
          </div>
        </div>
      </AppLayout>
    )
  }

  if (memoError || !memo) {
    return (
      <AppLayout>
        <div className="max-w-5xl mx-auto">
          <Card>
            <CardContent className="p-8 text-center">
              <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-3" />
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Could not load memo</h2>
              <p className="text-gray-600 mb-4">{(memoError as any)?.message || 'The memo could not be found.'}</p>
              <div className="flex gap-2 justify-center">
                <Button onClick={() => refetchMemo()}>Retry</Button>
                <Button variant="outline" onClick={() => router.push('/admin/memo')}>Back to Memos</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </AppLayout>
    )
  }

  const isEditable = memo.status === 'draft'
  const isSaving = saveMutation.isPending

  return (
    <AppLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button onClick={() => router.push(`/admin/memo/${memoId}`)} variant="outline">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Memo
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Edit Memo</h1>
              <p className="text-gray-600">{memo.memo_number}</p>
            </div>
          </div>
        </div>

        {!isEditable && (
          <Card className="bg-yellow-50 border-yellow-200">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0" />
                <div>
                  <h3 className="font-semibold text-yellow-900">This memo can no longer be edited</h3>
                  <p className="text-sm text-yellow-700">
                    Only draft memos can be edited. This memo is currently{' '}
                    <strong>{STATUS_LABELS[memo.status] || memo.status}</strong>.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Basic Information */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  Basic Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
                    <div className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-700">
                      {CATEGORY_LABELS[memo.category] || memo.category}
                    </div>
                    <p className="text-xs text-gray-500 mt-1">The category is fixed once a memo is created.</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Priority *</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                      value={formData.priority}
                      disabled={!isEditable}
                      onChange={(e) => setField('priority', e.target.value as Priority)}
                    >
                      {PRIORITY_OPTIONS.map((p) => (
                        <option key={p.value} value={p.value}>{p.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Title *</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                    placeholder="Brief title for the memo"
                    value={formData.title}
                    disabled={!isEditable}
                    onChange={(e) => setField('title', e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Subject *</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                    placeholder="Subject line"
                    value={formData.subject}
                    disabled={!isEditable}
                    onChange={(e) => setField('subject', e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">From Department</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                      value={formData.from_department}
                      disabled={!isEditable}
                      onChange={(e) => setField('from_department', e.target.value)}
                    >
                      <option value="">Select Department</option>
                      {/* Keep a legacy value selectable even if it is no longer an active department */}
                      {formData.from_department && !departments.some((d: any) => d.name === formData.from_department) && (
                        <option value={formData.from_department}>{formData.from_department}</option>
                      )}
                      {departments.map((dept: any) => (
                        <option key={dept.id} value={dept.name}>{dept.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">To Department</label>
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                      value={formData.to_department}
                      disabled={!isEditable}
                      onChange={(e) => setField('to_department', e.target.value)}
                    >
                      <option value="">Select Department</option>
                      {formData.to_department && !departments.some((d: any) => d.name === formData.to_department) && (
                        <option value={formData.to_department}>{formData.to_department}</option>
                      )}
                      {departments.map((dept: any) => (
                        <option key={dept.id} value={dept.name}>{dept.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Content / Description *</label>
                  <textarea
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                    rows={5}
                    placeholder="Detailed description and justification"
                    value={formData.content}
                    disabled={!isEditable}
                    onChange={(e) => setField('content', e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>

            {isProcurement && (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Building className="w-5 h-5" />
                      Procurement Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <SearchableSelect
                        label="Supplier"
                        required
                        placeholder="Select Supplier"
                        disabled={!isEditable}
                        value={formData.supplier || 0}
                        onChange={(value) => setField('supplier', Number(value) || null)}
                        options={suppliers.map((s: any) => ({
                          value: s.id,
                          label: s.name || 'Unnamed Supplier',
                          subtitle: s.phone || s.email || s.contact_person || '',
                        }))}
                      />
                      <SearchableSelect
                        label="Delivery Warehouse"
                        placeholder="Select Warehouse"
                        disabled={!isEditable}
                        value={formData.delivery_warehouse || 0}
                        onChange={(value) => setField('delivery_warehouse', Number(value) || null)}
                        options={warehouses.map((w: any) => ({
                          value: w.id,
                          label: w.name || 'Unnamed Warehouse',
                          subtitle: w.location || w.address || w.state_name || '',
                        }))}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <Package className="w-5 h-5" />
                        Items
                      </CardTitle>
                      {isEditable && (
                        <Button onClick={addItem} size="sm" disabled={productsLoading}>
                          <Plus className="w-4 h-4 mr-2" />
                          Add Item
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {formData.items.length === 0 ? (
                      <div className="text-center py-8 text-gray-500">
                        <Package className="w-12 h-12 mx-auto mb-2 opacity-50" />
                        <p>No items on this memo</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {formData.items.map((item, index) => {
                          const existing = (memo.items || []).find((i: any) => i.product === item.product)
                          const productOptions = products.map((p: any) => ({
                            value: p.id,
                            label: p.name || 'Unnamed Product',
                            subtitle: `Code: ${p.code || 'N/A'}`,
                          }))
                          // Make sure the saved product shows even before the catalogue has loaded
                          if (existing && !products.some((p: any) => p.id === item.product)) {
                            productOptions.unshift({
                              value: existing.product,
                              label: existing.product_name,
                              subtitle: `Code: ${existing.product_code || 'N/A'}`,
                            })
                          }
                          return (
                            <div key={index} className="border border-gray-200 rounded-lg p-4">
                              <div className="flex items-start justify-between mb-3">
                                <span className="text-sm font-medium text-gray-500">Item {index + 1}</span>
                                {isEditable && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => removeItem(index)}
                                    className="text-red-600 hover:text-red-700"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                )}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="sm:col-span-2">
                                  <SearchableSelect
                                    label="Product"
                                    required
                                    placeholder="Select Product"
                                    disabled={!isEditable}
                                    value={item.product}
                                    onChange={(value) => updateItem(index, 'product', Number(value))}
                                    options={productOptions}
                                  />
                                </div>
                                <div>
                                  <label className="block text-sm font-medium mb-1">Quantity *</label>
                                  <input
                                    type="number"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                                    min="0.01"
                                    step="any"
                                    disabled={!isEditable}
                                    value={item.quantity}
                                    onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                                  />
                                </div>
                                <div>
                                  <label className="block text-sm font-medium mb-1">Unit Price *</label>
                                  <input
                                    type="number"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                                    min="0"
                                    step="0.01"
                                    disabled={!isEditable}
                                    value={item.unit_price}
                                    onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value) || 0)}
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block text-sm font-medium mb-1">Notes</label>
                                  <input
                                    type="text"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                                    placeholder="Additional notes"
                                    disabled={!isEditable}
                                    value={item.notes}
                                    onChange={(e) => updateItem(index, 'notes', e.target.value)}
                                  />
                                </div>
                              </div>
                              <div className="mt-3 pt-3 border-t border-gray-200 flex justify-between items-center">
                                <span className="text-sm font-medium">Item Total:</span>
                                <span className="text-lg font-bold">{formatCurrency(item.quantity * item.unit_price)}</span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </div>

          {/* Summary Sidebar */}
          <div className="lg:col-span-1">
            <Card className="lg:sticky lg:top-6">
              <CardHeader>
                <CardTitle className="text-lg">Memo Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Status:</span>
                    <span className="font-medium">{STATUS_LABELS[memo.status] || memo.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Category:</span>
                    <span className="font-medium">{CATEGORY_LABELS[memo.category] || memo.category}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Priority:</span>
                    <span className="font-medium capitalize">{formData.priority}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-600">From:</span>
                    <span className="font-medium text-right">{formData.from_department || 'Not set'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-600">To:</span>
                    <span className="font-medium text-right">{formData.to_department || 'Not set'}</span>
                  </div>
                  {isProcurement && (
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-600">Supplier:</span>
                      <span className="font-medium text-right">
                        {selectedSupplier?.name || memo.supplier_name || 'Not selected'}
                      </span>
                    </div>
                  )}
                </div>

                {isProcurement && (
                  <>
                    <hr />
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <DollarSign className="w-4 h-4 text-green-600" />
                        <span className="text-sm font-medium text-gray-600">Total Amount</span>
                      </div>
                      <div className="text-2xl font-bold text-green-600">{formatCurrency(totalAmount)}</div>
                      <div className="text-xs text-gray-500 mt-1">
                        {formData.items.length} item{formData.items.length === 1 ? '' : 's'}
                      </div>
                    </div>
                  </>
                )}

                {isEditable && (
                  <>
                    <hr />
                    <div className="space-y-2">
                      <Button
                        onClick={() => handleSave(false)}
                        variant="outline"
                        className="w-full"
                        disabled={isSaving}
                      >
                        {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                        Save Draft
                      </Button>
                      <Button
                        onClick={() => handleSave(true)}
                        className="w-full bg-red-600 hover:bg-red-700"
                        disabled={isSaving}
                      >
                        {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                        Save &amp; Submit for Review
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
