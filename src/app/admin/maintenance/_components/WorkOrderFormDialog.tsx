'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useToast } from '@/components/ui/Toast'
import {
  ASSET_TYPE_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  PRIORITY_OPTIONS,
  maintenanceApi,
  type MaintenanceType,
  type Priority,
  type WorkOrder,
} from '@/lib/api/maintenance'
import {
  FormField,
  errorMessage,
  inputClass,
  useEmployeeOptions,
  useVehicleOptions,
} from '../../fleet-management/_components/shared'
import { useProviderOptions } from './common'

const EMPTY = {
  title: '',
  description: '',
  asset_type: 'vehicle',
  vehicle: 0,
  equipment: '',
  location: '',
  maintenance_type: 'corrective' as MaintenanceType,
  priority: 'medium' as Priority,
  provider: 0,
  assigned_to: 0,
  scheduled_date: '',
  estimated_cost: '',
  labour_cost: '',
  parts_cost: '',
  odometer_km: '',
  notes: '',
}

type FormState = typeof EMPTY

export function WorkOrderFormDialog({
  open,
  workOrder,
  defaults,
  onClose,
}: {
  open: boolean
  /** Work order to edit; null creates one. */
  workOrder: WorkOrder | null
  /** Initial values for a new work order (e.g. an emergency job). */
  defaults?: Partial<FormState>
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const { data: vehicles = [] } = useVehicleOptions(open)
  const { data: employees = [] } = useEmployeeOptions(open)
  const { data: providers = [] } = useProviderOptions(open)
  const [form, setForm] = useState<FormState>(EMPTY)

  useEffect(() => {
    if (!open) return
    if (workOrder) {
      setForm({
        title: workOrder.title,
        description: workOrder.description,
        asset_type: workOrder.asset_type,
        vehicle: workOrder.vehicle ?? 0,
        equipment: workOrder.equipment,
        location: workOrder.location,
        maintenance_type: workOrder.maintenance_type,
        priority: workOrder.priority,
        provider: workOrder.provider ?? 0,
        assigned_to: workOrder.assigned_to ?? 0,
        scheduled_date: workOrder.scheduled_date ?? '',
        estimated_cost: workOrder.estimated_cost,
        labour_cost: workOrder.labour_cost,
        parts_cost: workOrder.parts_cost,
        odometer_km: workOrder.odometer_km != null ? String(workOrder.odometer_km) : '',
        notes: workOrder.notes,
      })
    } else {
      setForm({ ...EMPTY, ...defaults })
    }
    // defaults is a fresh object each render; only re-seed when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, workOrder])

  const set = (field: keyof FormState) => (value: string | number) => setForm((f) => ({ ...f, [field]: value }))
  const isVehicle = form.asset_type === 'vehicle'

  const mutation = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        title: form.title,
        description: form.description,
        asset_type: form.asset_type,
        vehicle: isVehicle ? form.vehicle || null : null,
        equipment: isVehicle ? '' : form.equipment,
        location: form.location,
        maintenance_type: form.maintenance_type,
        priority: form.priority,
        provider: form.provider || null,
        assigned_to: form.assigned_to || null,
        scheduled_date: form.scheduled_date || null,
        estimated_cost: form.estimated_cost || '0',
        labour_cost: form.labour_cost || '0',
        parts_cost: form.parts_cost || '0',
        odometer_km: form.odometer_km === '' ? null : Number(form.odometer_km),
        notes: form.notes,
      }
      return workOrder ? maintenanceApi.updateWorkOrder(workOrder.id, body) : maintenanceApi.createWorkOrder(body)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: workOrder ? 'Work order updated' : 'Work order created', message: saved.work_order_number })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save work order', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isVehicle && !form.vehicle) {
      addToast({ type: 'error', title: 'Missing vehicle', message: 'Choose the vehicle to be worked on.' })
      return
    }
    if (!isVehicle && !form.equipment.trim()) {
      addToast({ type: 'error', title: 'Missing asset', message: 'Enter the equipment or asset to be worked on.' })
      return
    }
    mutation.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{workOrder ? `Edit ${workOrder.work_order_number}` : 'New Work Order'}</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormField label="Issue / task" required className="sm:col-span-2 lg:col-span-3">
              <input required className={inputClass} value={form.title} onChange={(e) => set('title')(e.target.value)}
                placeholder="e.g. Brake pad replacement" />
            </FormField>
            <FormField label="Asset type">
              <select className={inputClass} value={form.asset_type} onChange={(e) => set('asset_type')(e.target.value)}>
                {ASSET_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            {isVehicle ? (
              <FormField label="Vehicle" required>
                <SearchableSelect options={vehicles} value={form.vehicle || null}
                  onChange={(v) => set('vehicle')(Number(v) || 0)} placeholder="Select vehicle" />
              </FormField>
            ) : (
              <FormField label="Equipment / asset" required>
                <input className={inputClass} value={form.equipment} onChange={(e) => set('equipment')(e.target.value)}
                  placeholder="e.g. Fuel transfer pump #5" />
              </FormField>
            )}
            <FormField label="Location">
              <input className={inputClass} value={form.location} onChange={(e) => set('location')(e.target.value)} />
            </FormField>
            <FormField label="Type">
              <select className={inputClass} value={form.maintenance_type} onChange={(e) => set('maintenance_type')(e.target.value)}>
                {MAINTENANCE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Priority">
              <select className={inputClass} value={form.priority} onChange={(e) => set('priority')(e.target.value)}>
                {PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Scheduled date">
              <input type="date" className={inputClass} value={form.scheduled_date} onChange={(e) => set('scheduled_date')(e.target.value)} />
            </FormField>
            <FormField label="Service provider">
              <SearchableSelect options={providers} value={form.provider || null}
                onChange={(v) => set('provider')(Number(v) || 0)} placeholder="In-house / none" />
            </FormField>
            <FormField label="Technician (in-house)">
              <SearchableSelect options={employees} value={form.assigned_to || null}
                onChange={(v) => set('assigned_to')(Number(v) || 0)} placeholder="Unassigned" />
            </FormField>
            <FormField label="Estimated cost (₦)">
              <input type="number" min={0} step="0.01" className={inputClass} value={form.estimated_cost}
                onChange={(e) => set('estimated_cost')(e.target.value)} />
            </FormField>
            {workOrder && (
              <>
                <FormField label="Labour cost so far (₦)">
                  <input type="number" min={0} step="0.01" className={inputClass} value={form.labour_cost}
                    onChange={(e) => set('labour_cost')(e.target.value)} />
                </FormField>
                <FormField label="Parts cost so far (₦)">
                  <input type="number" min={0} step="0.01" className={inputClass} value={form.parts_cost}
                    onChange={(e) => set('parts_cost')(e.target.value)} />
                </FormField>
              </>
            )}
            {isVehicle && (
              <FormField label="Odometer (km)">
                <input type="number" min={0} className={inputClass} value={form.odometer_km}
                  onChange={(e) => set('odometer_km')(e.target.value)} />
              </FormField>
            )}
            <FormField label="Description" className="sm:col-span-2 lg:col-span-3">
              <textarea rows={2} className={inputClass} value={form.description} onChange={(e) => set('description')(e.target.value)} />
            </FormField>
            <FormField label="Notes" className="sm:col-span-2 lg:col-span-3">
              <textarea rows={2} className={inputClass} value={form.notes} onChange={(e) => set('notes')(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-mofad-green hover:bg-mofad-green/90 text-white">
              {workOrder ? 'Save changes' : 'Create work order'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
