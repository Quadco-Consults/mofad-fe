'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useToast } from '@/components/ui/Toast'
import {
  FUEL_TYPE_OPTIONS,
  VEHICLE_STATUS_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
  fleetApi,
  type Vehicle,
  type VehiclePayload,
} from '@/lib/api/fleet'
import { FormField, errorMessage, inputClass, useEmployeeOptions } from './shared'

const EMPTY = {
  registration_number: '',
  make: '',
  model: '',
  year: '',
  vehicle_type: 'truck',
  fuel_type: 'diesel',
  status: 'active',
  capacity_litres: '',
  chassis_number: '',
  colour: '',
  location: '',
  odometer_km: '0',
  assigned_driver: 0,
  insurance_provider: '',
  insurance_policy_number: '',
  insurance_expiry: '',
  licence_expiry: '',
  purchase_date: '',
  notes: '',
}

type FormState = typeof EMPTY

function fromVehicle(v: Vehicle): FormState {
  return {
    registration_number: v.registration_number,
    make: v.make,
    model: v.model,
    year: v.year ? String(v.year) : '',
    vehicle_type: v.vehicle_type,
    fuel_type: v.fuel_type,
    status: v.status,
    capacity_litres: v.capacity_litres ?? '',
    chassis_number: v.chassis_number,
    colour: v.colour,
    location: v.location,
    odometer_km: String(v.odometer_km ?? 0),
    assigned_driver: v.assigned_driver ?? 0,
    insurance_provider: v.insurance_provider,
    insurance_policy_number: v.insurance_policy_number,
    insurance_expiry: v.insurance_expiry ?? '',
    licence_expiry: v.licence_expiry ?? '',
    purchase_date: v.purchase_date ?? '',
    notes: v.notes,
  }
}

export function VehicleFormDialog({
  open,
  vehicle,
  onClose,
}: {
  open: boolean
  /** Vehicle to edit; null creates a new one. */
  vehicle: Vehicle | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [form, setForm] = useState<FormState>(EMPTY)
  const { data: employees = [] } = useEmployeeOptions(open)

  useEffect(() => {
    if (open) setForm(vehicle ? fromVehicle(vehicle) : EMPTY)
  }, [open, vehicle])

  const set = (field: keyof FormState) => (value: string | number) =>
    setForm((prev) => ({ ...prev, [field]: value }))

  const mutation = useMutation({
    mutationFn: (payload: VehiclePayload) =>
      vehicle ? fleetApi.updateVehicle(vehicle.id, payload) : fleetApi.createVehicle(payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      addToast({
        type: 'success',
        title: vehicle ? 'Vehicle updated' : 'Vehicle added',
        message: `${saved.registration_number} saved.`,
      })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save vehicle', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    mutation.mutate({
      registration_number: form.registration_number.trim(),
      make: form.make.trim(),
      model: form.model.trim(),
      year: form.year ? Number(form.year) : null,
      vehicle_type: form.vehicle_type as VehiclePayload['vehicle_type'],
      fuel_type: form.fuel_type as VehiclePayload['fuel_type'],
      status: form.status as VehiclePayload['status'],
      capacity_litres: form.capacity_litres || null,
      chassis_number: form.chassis_number,
      colour: form.colour,
      location: form.location,
      odometer_km: Number(form.odometer_km) || 0,
      assigned_driver: form.assigned_driver || null,
      insurance_provider: form.insurance_provider,
      insurance_policy_number: form.insurance_policy_number,
      insurance_expiry: form.insurance_expiry || null,
      licence_expiry: form.licence_expiry || null,
      purchase_date: form.purchase_date || null,
      notes: form.notes,
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{vehicle ? `Edit ${vehicle.registration_number}` : 'Add Vehicle'}</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormField label="Registration number" required>
              <input className={inputClass} required value={form.registration_number}
                onChange={(e) => set('registration_number')(e.target.value)} placeholder="ABC-123-XY" />
            </FormField>
            <FormField label="Make" required>
              <input className={inputClass} required value={form.make} onChange={(e) => set('make')(e.target.value)} />
            </FormField>
            <FormField label="Model" required>
              <input className={inputClass} required value={form.model} onChange={(e) => set('model')(e.target.value)} />
            </FormField>
            <FormField label="Year">
              <input className={inputClass} type="number" min={1950} max={2100} value={form.year}
                onChange={(e) => set('year')(e.target.value)} />
            </FormField>
            <FormField label="Type">
              <select className={inputClass} value={form.vehicle_type} onChange={(e) => set('vehicle_type')(e.target.value)}>
                {VEHICLE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Fuel type">
              <select className={inputClass} value={form.fuel_type} onChange={(e) => set('fuel_type')(e.target.value)}>
                {FUEL_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Status">
              <select className={inputClass} value={form.status} onChange={(e) => set('status')(e.target.value)}>
                {VEHICLE_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Odometer (km)" hint="Trips and fuel records move this forward automatically.">
              <input className={inputClass} type="number" min={0} value={form.odometer_km}
                onChange={(e) => set('odometer_km')(e.target.value)} />
            </FormField>
            <FormField label="Capacity (litres)">
              <input className={inputClass} type="number" min={0} step="0.01" value={form.capacity_litres}
                onChange={(e) => set('capacity_litres')(e.target.value)} placeholder="Tankers" />
            </FormField>
            <FormField label="Base / location">
              <input className={inputClass} value={form.location} onChange={(e) => set('location')(e.target.value)} />
            </FormField>
            <FormField label="Chassis number">
              <input className={inputClass} value={form.chassis_number} onChange={(e) => set('chassis_number')(e.target.value)} />
            </FormField>
            <FormField label="Colour">
              <input className={inputClass} value={form.colour} onChange={(e) => set('colour')(e.target.value)} />
            </FormField>
            <FormField label="Assigned driver" className="sm:col-span-2 lg:col-span-1"
              hint="Normally set by creating an assignment.">
              <SearchableSelect options={employees} value={form.assigned_driver || null}
                onChange={(v) => set('assigned_driver')(Number(v) || 0)} placeholder="Unassigned" />
            </FormField>
            <FormField label="Insurance provider">
              <input className={inputClass} value={form.insurance_provider}
                onChange={(e) => set('insurance_provider')(e.target.value)} />
            </FormField>
            <FormField label="Policy number">
              <input className={inputClass} value={form.insurance_policy_number}
                onChange={(e) => set('insurance_policy_number')(e.target.value)} />
            </FormField>
            <FormField label="Insurance expiry">
              <input className={inputClass} type="date" value={form.insurance_expiry}
                onChange={(e) => set('insurance_expiry')(e.target.value)} />
            </FormField>
            <FormField label="Licence / road-worthiness expiry">
              <input className={inputClass} type="date" value={form.licence_expiry}
                onChange={(e) => set('licence_expiry')(e.target.value)} />
            </FormField>
            <FormField label="Purchase date">
              <input className={inputClass} type="date" value={form.purchase_date}
                onChange={(e) => set('purchase_date')(e.target.value)} />
            </FormField>
            <FormField label="Notes" className="sm:col-span-2 lg:col-span-3">
              <textarea className={inputClass} rows={2} value={form.notes} onChange={(e) => set('notes')(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-mofad-green hover:bg-mofad-green/90 text-white">
              {vehicle ? 'Save changes' : 'Add vehicle'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
