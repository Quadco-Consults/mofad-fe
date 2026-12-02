'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Box, ClipboardPenLine, Coffee, Loader2, Package, Plus, Save, Send, Trash2 } from 'lucide-react'

import { AppLayout } from '@/components/layout/AppLayout'
import { useCan } from '@/hooks/usePermissions'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { formatCurrency } from '@/lib/utils'
import {
  errorMessage,
  requisitionsApi,
  type RequisitionItem,
  type RequisitionPayload,
} from '@/lib/api/admin-inventory'

import { Field, inputClass } from '../../_components/shared'

const LIST_PATH = '/admin/inventory-management/requisitions'

const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-green-100 text-green-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
}

type DraftItem = RequisitionItem & { key: string }

const blankItem = (): Omit<DraftItem, 'key'> => ({
  item_type: 'consumable',
  consumable: null,
  item_name: '',
  category: '',
  quantity: 1,
  unit: 'Unit',
  estimated_unit_cost: '0',
  urgency: 'medium',
  justification: '',
})

const inTwoWeeks = () => {
  const d = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function CreateRequisitionPage() {
  return (
    <Suspense
      fallback={
        <AppLayout>
          <div className="flex items-center justify-center py-24 text-gray-500">
            <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading...
          </div>
        </AppLayout>
      }
    >
      <RequisitionForm />
    </Suspense>
  )
}

function RequisitionForm() {
  const can = useCan()
  const router = useRouter()
  const params = useSearchParams()
  const editId = params.get('id') ? Number(params.get('id')) : null
  const queryClient = useQueryClient()
  const { addToast } = useToast()

  const [form, setForm] = useState({
    title: '',
    department: '',
    employee: '',
    priority: 'medium',
    date_needed: inTwoWeeks(),
    purpose: '',
    justification: '',
  })
  const [items, setItems] = useState<DraftItem[]>([])
  const [current, setCurrent] = useState(blankItem())
  const [loaded, setLoaded] = useState(editId === null)

  const { data: options, isLoading: optionsLoading, error: optionsError } = useQuery({
    queryKey: ['admin-requisitions-options'],
    queryFn: requisitionsApi.options,
  })
  const { data: existing, error: existingError } = useQuery({
    queryKey: ['admin-requisition', editId],
    queryFn: () => requisitionsApi.get(editId as number),
    enabled: editId !== null,
  })

  // Load the draft being edited once.
  useEffect(() => {
    if (!existing || loaded) return
    setForm({
      title: existing.title,
      department: existing.department ? String(existing.department) : '',
      employee: existing.employee ? String(existing.employee) : '',
      priority: existing.priority,
      date_needed: existing.date_needed ?? '',
      purpose: existing.purpose,
      justification: existing.justification,
    })
    setItems(existing.items.map((item) => ({ ...item, key: `existing-${item.id}` })))
    setLoaded(true)
  }, [existing, loaded])

  const consumableById = useMemo(
    () => new Map((options?.consumables ?? []).map((c) => [c.id, c])),
    [options]
  )

  const total = items.reduce((sum, item) => sum + item.quantity * Number(item.estimated_unit_cost || 0), 0)
  const setField = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const pickConsumable = (id: string) => {
    const c = id ? consumableById.get(Number(id)) : undefined
    setCurrent((prev) =>
      c
        ? { ...prev, consumable: c.id, item_name: c.name, category: c.category, unit: c.unit, estimated_unit_cost: c.unit_cost }
        : { ...prev, consumable: null, item_name: '', category: '', unit: 'Unit', estimated_unit_cost: '0' }
    )
  }

  const addItem = () => {
    if (current.item_type === 'consumable' && !current.consumable) {
      addToast({ type: 'warning', title: 'Pick an item', message: 'Choose a consumable from the store catalogue.' })
      return
    }
    if (!current.item_name.trim()) {
      addToast({ type: 'warning', title: 'Name the item', message: 'Describe the item you need.' })
      return
    }
    if (!current.quantity || current.quantity < 1) {
      addToast({ type: 'warning', title: 'Quantity required', message: 'Quantity must be at least 1.' })
      return
    }
    setItems((prev) => [...prev, { ...current, key: `new-${Date.now()}` }])
    setCurrent({ ...blankItem(), item_type: current.item_type })
  }

  const save = useMutation({
    mutationFn: async (submit: boolean) => {
      const payload: RequisitionPayload = {
        title: form.title,
        department: form.department ? Number(form.department) : null,
        employee: form.employee ? Number(form.employee) : null,
        priority: form.priority,
        date_needed: form.date_needed || null,
        purpose: form.purpose,
        justification: form.justification,
        items: items.map(({ key: _key, ...item }) => ({
          ...item,
          consumable: item.item_type === 'consumable' ? item.consumable : null,
        })),
      }
      if (editId === null) return requisitionsApi.create({ ...payload, submit })
      const updated = await requisitionsApi.update(editId, payload)
      return submit ? requisitionsApi.submit(updated.id) : updated
    },
    onSuccess: (saved, submit) => {
      queryClient.invalidateQueries({ queryKey: ['admin-requisitions'] })
      queryClient.invalidateQueries({ queryKey: ['admin-requisitions-summary'] })
      queryClient.invalidateQueries({ queryKey: ['admin-requisition'] })
      addToast({
        type: 'success',
        title: submit ? 'Requisition submitted' : 'Draft saved',
        message: saved.requisition_number,
      })
      router.push(LIST_PATH)
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save requisition', message: errorMessage(err) }),
  })

  const handleSave = (submit: boolean) => {
    // Department is optional: left blank, the server uses the requester's own department.
    if (!form.title.trim() || !form.purpose.trim()) {
      addToast({ type: 'warning', title: 'Missing details', message: 'Title and purpose are required.' })
      return
    }
    if (items.length === 0) {
      addToast({ type: 'warning', title: 'No items', message: 'Add at least one item.' })
      return
    }
    save.mutate(submit)
  }

  const stockFor = (item: RequisitionItem) =>
    item.consumable ? consumableById.get(item.consumable)?.quantity_on_hand : undefined

  if (editId !== null && existingError) {
    return (
      <AppLayout>
        <div className="p-6 text-center text-red-600">{errorMessage(existingError, 'Failed to load requisition')}</div>
      </AppLayout>
    )
  }
  if (existing && !existing.is_editable) {
    return (
      <AppLayout>
        <div className="p-6 text-center space-y-3">
          <p className="text-gray-700">
            {existing.requisition_number} is {existing.status_display.toLowerCase()} and can no longer be edited.
          </p>
          <Button variant="outline" onClick={() => router.push(LIST_PATH)}>
            Back to requisitions
          </Button>
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <Button onClick={() => router.push(LIST_PATH)} variant="outline" className="self-start">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {editId ? `Edit ${existing?.requisition_number ?? 'Requisition'}` : 'Create Item Requisition'}
            </h1>
            <p className="text-gray-600">Request assets and consumables for your department</p>
          </div>
        </div>

        {optionsLoading || !loaded ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading...
          </div>
        ) : optionsError || !options ? (
          <div className="py-16 text-center text-red-600">{errorMessage(optionsError, 'Failed to load form options')}</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ClipboardPenLine className="w-5 h-5" />
                    Requisition Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Field label="Title" required>
                    <input
                      className={inputClass}
                      placeholder="Brief title for this requisition"
                      value={form.title}
                      onChange={(e) => setField('title', e.target.value)}
                    />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Department">
                      <select className={inputClass} value={form.department} onChange={(e) => setField('department', e.target.value)}>
                        <option value="">My department</option>
                        {options.departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </Field>
                    {/* Raising on someone else's behalf is for staff who manage requisitions. */}
                    {can('assets.view_requisition') && (
                    <Field label="For employee" hint="Leave blank if the request is for yourself">
                      <select className={inputClass} value={form.employee} onChange={(e) => setField('employee', e.target.value)}>
                        <option value="">Myself</option>
                        {options.employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.employee_number})
                          </option>
                        ))}
                      </select>
                    </Field>
                    )}
                    <Field label="Priority" required>
                      <select className={inputClass} value={form.priority} onChange={(e) => setField('priority', e.target.value)}>
                        {options.priorities.map((p) => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Needed by">
                      <input
                        type="date"
                        className={inputClass}
                        value={form.date_needed}
                        onChange={(e) => setField('date_needed', e.target.value)}
                      />
                    </Field>
                  </div>
                  <Field label="Purpose" required>
                    <input
                      className={inputClass}
                      placeholder="e.g. New employee setup"
                      value={form.purpose}
                      onChange={(e) => setField('purpose', e.target.value)}
                    />
                  </Field>
                  <Field label="Business justification">
                    <textarea
                      className={inputClass}
                      rows={3}
                      placeholder="Why are these items needed?"
                      value={form.justification}
                      onChange={(e) => setField('justification', e.target.value)}
                    />
                  </Field>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="w-5 h-5" />
                    Requested Items
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="bg-gray-50 p-4 rounded-lg space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Field label="Item type">
                        <select
                          className={inputClass}
                          value={current.item_type}
                          onChange={(e) =>
                            setCurrent({ ...blankItem(), item_type: e.target.value as RequisitionItem['item_type'] })
                          }
                        >
                          {options.item_types.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.value === 'consumable' ? 'Consumable (from store)' : t.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      {current.item_type === 'consumable' ? (
                        <Field label="Store item">
                          <select
                            className={inputClass}
                            value={current.consumable ?? ''}
                            onChange={(e) => pickConsumable(e.target.value)}
                          >
                            <option value="">
                              {options.consumables.length ? 'Select an item' : 'No consumables in the catalogue yet'}
                            </option>
                            {options.consumables.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.quantity_on_hand} {c.unit} in stock)
                              </option>
                            ))}
                          </select>
                        </Field>
                      ) : (
                        <Field label="Item name">
                          <input
                            className={inputClass}
                            placeholder="e.g. HP ProBook laptop"
                            value={current.item_name}
                            onChange={(e) => setCurrent((p) => ({ ...p, item_name: e.target.value }))}
                          />
                        </Field>
                      )}
                      {current.item_type !== 'consumable' && (
                        <Field label="Category">
                          <input
                            className={inputClass}
                            placeholder="e.g. Computer Equipment"
                            value={current.category}
                            onChange={(e) => setCurrent((p) => ({ ...p, category: e.target.value }))}
                          />
                        </Field>
                      )}
                      <Field label="Quantity">
                        <input
                          type="number"
                          min="1"
                          className={inputClass}
                          value={current.quantity || ''}
                          onChange={(e) => setCurrent((p) => ({ ...p, quantity: Number(e.target.value) }))}
                        />
                      </Field>
                      <Field label="Unit">
                        <input
                          className={inputClass}
                          value={current.unit}
                          onChange={(e) => setCurrent((p) => ({ ...p, unit: e.target.value }))}
                        />
                      </Field>
                      <Field label="Estimated cost per unit (₦)">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={inputClass}
                          value={current.estimated_unit_cost}
                          onChange={(e) => setCurrent((p) => ({ ...p, estimated_unit_cost: e.target.value }))}
                        />
                      </Field>
                      <Field label="Urgency">
                        <select
                          className={inputClass}
                          value={current.urgency}
                          onChange={(e) => setCurrent((p) => ({ ...p, urgency: e.target.value }))}
                        >
                          {options.priorities.map((p) => (
                            <option key={p.value} value={p.value}>{p.label}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <Field label="Item justification">
                      <textarea
                        className={inputClass}
                        rows={2}
                        value={current.justification}
                        onChange={(e) => setCurrent((p) => ({ ...p, justification: e.target.value }))}
                      />
                    </Field>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">
                        Line total: {formatCurrency((current.quantity || 0) * Number(current.estimated_unit_cost || 0))}
                      </span>
                      <Button type="button" size="sm" onClick={addItem}>
                        <Plus className="w-4 h-4 mr-1" /> Add Item
                      </Button>
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-sm text-gray-500 text-center py-4">No items added yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {items.map((item) => {
                        const stock = stockFor(item)
                        return (
                          <div key={item.key} className="flex items-start justify-between gap-3 p-3 bg-white border rounded-lg">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {item.item_type === 'consumable' ? (
                                  <Coffee className="w-4 h-4 text-gray-500" />
                                ) : (
                                  <Box className="w-4 h-4 text-gray-500" />
                                )}
                                <span className="font-medium">{item.item_name}</span>
                                <span className={`px-2 py-0.5 rounded text-xs font-medium ${PRIORITY_COLORS[item.urgency] || ''}`}>
                                  {item.urgency}
                                </span>
                              </div>
                              <p className="text-sm text-gray-500 mt-1">
                                {item.quantity} {item.unit} × {formatCurrency(Number(item.estimated_unit_cost))} ={' '}
                                {formatCurrency(item.quantity * Number(item.estimated_unit_cost))}
                              </p>
                              {stock !== undefined && (
                                <p className={`text-xs mt-0.5 ${stock < item.quantity ? 'text-red-600' : 'text-gray-500'}`}>
                                  {stock} in stock{stock < item.quantity && ' - not enough to fulfil yet'}
                                </p>
                              )}
                              {item.justification && <p className="text-xs text-gray-600 mt-0.5">{item.justification}</p>}
                            </div>
                            <button
                              type="button"
                              onClick={() => setItems((prev) => prev.filter((i) => i.key !== item.key))}
                              className="p-2 text-red-600 hover:bg-red-50 rounded"
                              title="Remove"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-1">
              <Card className="lg:sticky lg:top-6">
                <CardHeader>
                  <CardTitle className="text-lg">Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Department</span>
                      <span className="font-medium">
                        {options.departments.find((d) => String(d.id) === form.department)?.name || 'My department'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Priority</span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${PRIORITY_COLORS[form.priority]}`}>
                        {options.priorities.find((p) => p.value === form.priority)?.label}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Items</span>
                      <span className="font-medium">{items.length}</span>
                    </div>
                  </div>
                  <hr />
                  <div>
                    <p className="text-sm font-medium text-gray-600 mb-1">Total estimated cost</p>
                    <p className="text-2xl font-bold text-green-600">{formatCurrency(total)}</p>
                  </div>
                  <hr />
                  {(
                  <div className="space-y-2">
                    <Button
                      onClick={() => handleSave(false)}
                      variant="outline"
                      className="w-full"
                      disabled={save.isPending}
                    >
                      <Save className="w-4 h-4 mr-2" />
                      Save as Draft
                    </Button>
                    <Button
                      onClick={() => handleSave(true)}
                      className="w-full bg-red-600 hover:bg-red-700"
                      loading={save.isPending}
                    >
                      <Send className="w-4 h-4 mr-2" />
                      Submit Requisition
                    </Button>
                  </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
