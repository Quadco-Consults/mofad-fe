import { cn } from '@/lib/utils'

/**
 * One status palette for the whole app (MOFAD redesign kit):
 * draft (grey) · waiting (amber) · approved / in progress (blue) · done (green) · stopped (red).
 * Pass the raw status; it is grouped and labelled here.
 */
const TONES = {
  draft: 'bg-gray-100 text-gray-700',
  waiting: 'bg-amber-50 text-amber-800',
  progress: 'bg-blue-50 text-blue-700',
  done: 'bg-green-50 text-green-800',
  stopped: 'bg-red-50 text-red-700',
} as const

type Tone = keyof typeof TONES

const GROUPS: Record<string, Tone> = {
  draft: 'draft', pending: 'waiting', submitted: 'waiting', pending_review: 'waiting', pending_approval: 'waiting',
  awaiting_approval: 'waiting', awaiting_review: 'waiting', coo_review: 'waiting', md_review: 'waiting',
  finance_review: 'waiting', cfo_approval: 'waiting', md_approval: 'waiting', payment_pending: 'waiting',
  overdue: 'stopped', issued: 'progress', partially_paid: 'waiting',
  reviewed: 'progress', approved: 'progress', in_transit: 'progress', sent: 'progress', confirmed: 'done',
  payment_confirmed: 'progress', ready_for_issue: 'progress', partially_delivered: 'progress',
  partially_received: 'progress', partially_fulfilled: 'progress', in_use: 'progress', open: 'progress',
  in_progress: 'progress',
  paid: 'done', completed: 'done', delivered: 'done', fulfilled: 'done', goods_issued: 'done', posted: 'done',
  active: 'done', lodged: 'done', received: 'done',
  rejected: 'stopped', cancelled: 'stopped', void: 'stopped', reversed: 'stopped', terminated: 'stopped',
  disposed: 'stopped', failed: 'stopped',
}

export function statusTone(status?: string | null): Tone {
  return GROUPS[(status || '').toLowerCase()] ?? 'draft'
}

export function StatusBadge({ status, label, className }: { status?: string | null; label?: string; className?: string }) {
  const text = label ?? (status || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', TONES[statusTone(status)], className)}>
      {text}
    </span>
  )
}
