'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, Edit, PauseCircle, PlayCircle, Trash2, XCircle } from 'lucide-react'

import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { today } from '@/lib/api/fleet'
import { maintenanceApi, type WorkOrder } from '@/lib/api/maintenance'
import { formatCurrency } from '@/lib/utils'
import { FormField, errorMessage, inputClass, num } from '../../fleet-management/_components/shared'
import { useCan } from '@/hooks/usePermissions'

function CompleteWorkOrderDialog({ workOrder, onClose }: { workOrder: WorkOrder | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [form, setForm] = useState({ completed_date: today(), labour_cost: '', parts_cost: '', odometer_km: '', completion_notes: '' })

  useEffect(() => {
    if (workOrder) {
      setForm({
        completed_date: today(),
        labour_cost: num(workOrder.labour_cost) ? workOrder.labour_cost : '',
        parts_cost: num(workOrder.parts_cost) ? workOrder.parts_cost : '',
        odometer_km: workOrder.odometer_km != null ? String(workOrder.odometer_km) : '',
        completion_notes: '',
      })
    }
  }, [workOrder])

  const mutation = useMutation({
    mutationFn: () =>
      maintenanceApi.completeWorkOrder(workOrder!.id, {
        completed_date: form.completed_date,
        labour_cost: form.labour_cost || '0',
        parts_cost: form.parts_cost || '0',
        odometer_km: form.odometer_km === '' ? null : Number(form.odometer_km),
        completion_notes: form.completion_notes,
      }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      queryClient.invalidateQueries({ queryKey: ['fleet'] })
      addToast({ type: 'success', title: 'Work order completed', message: `${saved.work_order_number} - ${formatCurrency(num(saved.total_cost))}` })
      onClose()
    },
    onError: (err) => addToast({ type: 'error', title: 'Could not complete work order', message: errorMessage(err) }),
  })

  const total = num(form.labour_cost) + num(form.parts_cost)

  return (
    <Dialog open={workOrder !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate() }}>
          <DialogHeader>
            <DialogTitle>Complete {workOrder?.work_order_number}</DialogTitle>
            <p className="text-sm text-gray-600 mt-1">{workOrder?.title} - {workOrder?.asset_name}</p>
          </DialogHeader>
          <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Completion date" required>
              <input type="date" required className={inputClass} value={form.completed_date} max={today()}
                min={workOrder?.started_date ?? undefined}
                onChange={(e) => setForm((f) => ({ ...f, completed_date: e.target.value }))} />
            </FormField>
            {workOrder?.vehicle ? (
              <FormField label="Odometer (km)" hint="Moves the vehicle odometer forward.">
                <input type="number" min={0} className={inputClass} value={form.odometer_km}
                  onChange={(e) => setForm((f) => ({ ...f, odometer_km: e.target.value }))} />
              </FormField>
            ) : <div />}
            <FormField label="Labour cost (₦)">
              <input type="number" min={0} step="0.01" className={inputClass} value={form.labour_cost}
                onChange={(e) => setForm((f) => ({ ...f, labour_cost: e.target.value }))} />
            </FormField>
            <FormField label="Parts cost (₦)" hint={`Total: ${formatCurrency(total)}`}>
              <input type="number" min={0} step="0.01" className={inputClass} value={form.parts_cost}
                onChange={(e) => setForm((f) => ({ ...f, parts_cost: e.target.value }))} />
            </FormField>
            <FormField label="Work done / notes" className="sm:col-span-2">
              <textarea rows={3} className={inputClass} value={form.completion_notes}
                onChange={(e) => setForm((f) => ({ ...f, completion_notes: e.target.value }))} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Back</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-mofad-green hover:bg-mofad-green/90 text-white">
              Mark completed
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Row actions for a work order: status moves the API allows from its current
 * state, plus edit/delete. Closed work orders show nothing editable.
 */
export function WorkOrderActions({ workOrder, onEdit }: { workOrder: WorkOrder; onEdit: (wo: WorkOrder) => void }) {
  const can = useCan()
  const queryClient = useQueryClient()
  const { addToast } = useToast()
  const [completing, setCompleting] = useState<WorkOrder | null>(null)
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['maintenance'] })
    queryClient.invalidateQueries({ queryKey: ['fleet'] })
  }

  const action = useMutation({
    mutationFn: (kind: 'start' | 'hold' | 'cancel' | 'delete') => {
      switch (kind) {
        case 'start':
          return maintenanceApi.startWorkOrder(workOrder.id)
        case 'hold':
          return maintenanceApi.holdWorkOrder(workOrder.id)
        case 'cancel':
          return maintenanceApi.cancelWorkOrder(workOrder.id)
        default:
          return maintenanceApi.deleteWorkOrder(workOrder.id)
      }
    },
    onSuccess: (_data, kind) => {
      refresh()
      const titles = { start: 'Work started', hold: 'Put on hold', cancel: 'Work order cancelled', delete: 'Work order deleted' }
      addToast({ type: 'success', title: titles[kind], message: workOrder.work_order_number })
      setConfirm(null)
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Action failed', message: errorMessage(err) })
      setConfirm(null)
    },
  })

  const allowed = new Set(workOrder.allowed_transitions)
  const isOpen = ['open', 'in_progress', 'on_hold'].includes(workOrder.status)
  const canDelete = workOrder.status === 'open' || workOrder.status === 'cancelled'
  const canChange = can('maintenance.change_workorder')

  return (
    <div className="flex items-center gap-1">
      {allowed.has('in_progress') && canChange && (
        <Button variant="ghost" size="sm" title={workOrder.status === 'on_hold' ? 'Resume' : 'Start work'}
          disabled={action.isPending} onClick={() => action.mutate('start')}>
          <PlayCircle className="h-4 w-4 text-blue-600" />
        </Button>
      )}
      {allowed.has('on_hold') && canChange && (
        <Button variant="ghost" size="sm" title="Put on hold (awaiting parts)" disabled={action.isPending} onClick={() => action.mutate('hold')}>
          <PauseCircle className="h-4 w-4 text-orange-600" />
        </Button>
      )}
      {allowed.has('completed') && canChange && (
        <Button variant="ghost" size="sm" title="Complete" onClick={() => setCompleting(workOrder)}>
          <CheckCircle className="h-4 w-4 text-green-600" />
        </Button>
      )}
      {isOpen && canChange && (
        <Button variant="ghost" size="sm" title="Edit" onClick={() => onEdit(workOrder)}>
          <Edit className="h-4 w-4" />
        </Button>
      )}
      {allowed.has('cancelled') && canChange && (
        <Button variant="ghost" size="sm" title="Cancel" onClick={() => setConfirm('cancel')}>
          <XCircle className="h-4 w-4 text-red-600" />
        </Button>
      )}
      {canDelete && can('maintenance.delete_workorder') && (
        <Button variant="ghost" size="sm" title="Delete" onClick={() => setConfirm('delete')}>
          <Trash2 className="h-4 w-4 text-red-600" />
        </Button>
      )}

      <CompleteWorkOrderDialog workOrder={completing} onClose={() => setCompleting(null)} />
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'delete' ? 'Delete work order' : 'Cancel work order'}
        message={
          confirm === 'delete'
            ? `Delete ${workOrder.work_order_number}? This cannot be undone.`
            : `Cancel ${workOrder.work_order_number} (${workOrder.title})? It stays on record as cancelled.`
        }
        confirmText={confirm === 'delete' ? 'Delete' : 'Cancel work order'}
        cancelText="Back"
        variant="danger"
        isLoading={action.isPending}
        onConfirm={() => confirm && action.mutate(confirm)}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}
