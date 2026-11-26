'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useToast } from '@/components/ui/Toast'
import { today } from '@/lib/api/fleet'
import { PRIORITY_OPTIONS, maintenanceApi, type MaintenanceSchedule } from '@/lib/api/maintenance'
import { FormField, errorMessage, inputClass, useVehicleOptions } from '../../fleet-management/_components/shared'
import { useProviderOptions } from './common'

const EMPTY = {
  name: '',
  description: '',
  target: 'vehicle' as 'vehicle' | 'equipment',
  vehicle: 0,
  equipment: '',
  location: '',
  interval_days: '',
  interval_km: '',
  start_date: '',
  last_done_date: '',
  last_done_km: '',
  provider: 0,
  priority: 'medium',
  estimated_cost: '',
  is_active: true,
  notes: '',
}

type FormState = typeof EMPTY

/** Create / edit a preventive-maintenance plan. */
export function ScheduleFormDialog({
  open,
  schedule,
  onClose,
}: {
  open: boolean
  schedule: MaintenanceSchedule | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const { data: vehicles = [] } = useVehicleOptions(open)
  const { data: providers = [] } = useProviderOptions(open)
  const [form, setForm] = useState<FormState>(EMPTY)

  useEffect(() => {
    if (!open) return
    setForm(
      schedule
        ? {
            name: schedule.name,
            description: schedule.description,
            target: schedule.vehicle ? 'vehicle' : 'equipment',
            vehicle: schedule.vehicle ?? 0,
            equipment: schedule.equipment,
            location: schedule.location,
            interval_days: schedule.interval_days != null ? String(schedule.interval_days) : '',
            interval_km: schedule.interval_km != null ? String(schedule.interval_km) : '',
            start_date: schedule.start_date,
            last_done_date: schedule.last_done_date ?? '',
            last_done_km: schedule.last_done_km != null ? String(schedule.last_done_km) : '',
            provider: schedule.provider ?? 0,
            priority: schedule.priority,
            estimated_cost: schedule.estimated_cost,
            is_active: schedule.is_active,
            notes: schedule.notes,
          }
        : { ...EMPTY, start_date: today() }
    )
  }, [open, schedule])

  const set = <K extends keyof FormState>(field: K) => (value: FormState[K]) => setForm((f) => ({ ...f, [field]: value }))
  const forVehicle = form.target === 'vehicle'

  const mutation = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        name: form.name,
        description: form.description,
        vehicle: forVehicle ? form.vehicle || null : null,
        equipment: forVehicle ? '' : form.equipment,
        location: form.location,
        interval_days: form.interval_days === '' ? null : Number(form.interval_days),
        interval_km: forVehicle && form.interval_km !== '' ? Number(form.interval_km) : null,
        start_date: form.start_date || today(),
        last_done_date: form.last_done_date || null,
        last_done_km: forVehicle && form.last_done_km !== '' ? Number(form.last_done_km) : null,
        provider: form.provider || null,
        priority: form.priority,
        estimated_cost: form.estimated_cost || '0',
        is_active: form.is_active,
        notes: form.notes,
      }
      return schedule ? maintenanceApi.updateSchedule(schedule.id, body) : maintenanceApi.createSchedule(body)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: schedule ? 'Plan updated' : 'Plan created', message: `${saved.name} - ${saved.asset_name}` })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not save plan', message: errorMessage(err) }),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (forVehicle && !form.vehicle) {
      addToast({ type: 'error', title: 'Missing vehicle', message: 'Choose the vehicle this plan covers.' })
      return
    }
    if (!form.interval_days && !(forVehicle && form.interval_km)) {
      addToast({ type: 'error', title: 'Missing interval', message: 'Set an interval in days and/or kilometres.' })
      return
    }
    mutation.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{schedule ? `Edit plan - ${schedule.name}` : 'New Maintenance Plan'}</DialogTitle>
            <p className="text-sm text-gray-600 mt-1">
              The next due date/km is worked out from the last service (or the plan start) plus the interval.
            </p>
          </DialogHeader>
          <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormField label="Task" required className="sm:col-span-2">
              <input required className={inputClass} value={form.name} onChange={(e) => set('name')(e.target.value)}
                placeholder="e.g. Oil change" />
            </FormField>
            <FormField label="Applies to">
              <select className={inputClass} value={form.target} onChange={(e) => set('target')(e.target.value as FormState['target'])}>
                <option value="vehicle">A vehicle</option>
                <option value="equipment">Equipment / facility</option>
              </select>
            </FormField>
            {forVehicle ? (
              <FormField label="Vehicle" required>
                <SearchableSelect options={vehicles} value={form.vehicle || null}
                  onChange={(v) => set('vehicle')(Number(v) || 0)} placeholder="Select vehicle" />
              </FormField>
            ) : (
              <FormField label="Equipment" required>
                <input required className={inputClass} value={form.equipment} onChange={(e) => set('equipment')(e.target.value)}
                  placeholder="e.g. Backup generator #3" />
              </FormField>
            )}
            <FormField label="Location">
              <input className={inputClass} value={form.location} onChange={(e) => set('location')(e.target.value)} />
            </FormField>
            <FormField label="Priority">
              <select className={inputClass} value={form.priority} onChange={(e) => set('priority')(e.target.value)}>
                {PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Every (days)">
              <input type="number" min={1} className={inputClass} value={form.interval_days}
                onChange={(e) => set('interval_days')(e.target.value)} placeholder="e.g. 90" />
            </FormField>
            {forVehicle && (
              <FormField label="Every (km)">
                <input type="number" min={1} className={inputClass} value={form.interval_km}
                  onChange={(e) => set('interval_km')(e.target.value)} placeholder="e.g. 5000" />
              </FormField>
            )}
            <FormField label="Plan start date" hint="Counts from here until the first service is recorded.">
              <input type="date" className={inputClass} value={form.start_date} onChange={(e) => set('start_date')(e.target.value)} />
            </FormField>
            <FormField label="Last done (date)">
              <input type="date" className={inputClass} value={form.last_done_date} onChange={(e) => set('last_done_date')(e.target.value)} />
            </FormField>
            {forVehicle && (
              <FormField label="Last done (km)">
                <input type="number" min={0} className={inputClass} value={form.last_done_km}
                  onChange={(e) => set('last_done_km')(e.target.value)} />
              </FormField>
            )}
            <FormField label="Service provider">
              <SearchableSelect options={providers} value={form.provider || null}
                onChange={(v) => set('provider')(Number(v) || 0)} placeholder="In-house / none" />
            </FormField>
            <FormField label="Estimated cost (₦)">
              <input type="number" min={0} step="0.01" className={inputClass} value={form.estimated_cost}
                onChange={(e) => set('estimated_cost')(e.target.value)} />
            </FormField>
            <FormField label="Status">
              <label className="flex items-center gap-2 text-sm text-gray-700 py-2">
                <input type="checkbox" checked={form.is_active} onChange={(e) => set('is_active')(e.target.checked)} />
                Active
              </label>
            </FormField>
            <FormField label="Description / checklist" className="sm:col-span-2 lg:col-span-3">
              <textarea rows={2} className={inputClass} value={form.description} onChange={(e) => set('description')(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-mofad-green hover:bg-mofad-green/90 text-white">
              {schedule ? 'Save changes' : 'Create plan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
