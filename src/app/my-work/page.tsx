'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Inbox, Loader2 } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { Money } from '@/components/ui/Money'
import { useToast } from '@/components/ui/Toast'
import { usePrompt } from '@/components/ui/ConfirmProvider'
import { useCan } from '@/hooks/usePermissions'
import { useAuthStore } from '@/store/authStore'
import apiClient from '@/lib/apiClient'
import { cn } from '@/lib/utils'

interface WorkAction {
  label?: string
  endpoint: string
  body?: Record<string, any>
}
interface WorkItem {
  kind: string
  kind_label: string
  id: number
  number: string
  title: string
  subtitle: string
  amount: number | null
  waiting_since: string | null
  url: string
  step: string
  approve: WorkAction | null
  reject: WorkAction | null
}
interface MyWork {
  total: number
  ready_to_approve: number
  counts: Record<string, number>
  kinds: Record<string, string>
  items: WorkItem[]
}

// One colour per kind of work, from the kit's status palette (blue / amber / violet / green / grey).
const KIND_TONE: Record<string, string> = {
  payroll: 'bg-blue-50 text-blue-700',
  voucher: 'bg-amber-50 text-amber-800',
  expense: 'bg-violet-50 text-violet-700',
  month_end: 'bg-green-50 text-green-800',
}

const unwrap = (d: any) => (d && typeof d === 'object' && 'data' in d && !('items' in d) ? d.data : d)

function waited(since: string | null) {
  if (!since) return ''
  const ms = Date.now() - new Date(since).getTime()
  const h = Math.floor(ms / 3.6e6)
  if (h < 1) return 'just now'
  if (h < 24) return `${h} h ago`
  const days = Math.floor(h / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/**
 * My work (MOFAD redesign): everything waiting for the signed-in person, from every module,
 * with the action they can take right here.
 */
export default function MyWorkPage() {
  const can = useCan()
  const user = useAuthStore((s) => s.user)
  const { addToast } = useToast()
  const askFor = usePrompt()
  const queryClient = useQueryClient()
  const [kind, setKind] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['my-work'],
    queryFn: async () => unwrap(await apiClient.get('/my-work/')) as MyWork,
    refetchInterval: 60000,
  })
  const showMoney = can('accounts.view_account')
  const { data: summary } = useQuery({
    queryKey: ['my-work', 'money'],
    queryFn: async () => unwrap(await apiClient.get('/accounts/summary/')),
    enabled: showMoney,
  })
  const { data: pl } = useQuery({
    queryKey: ['my-work', 'pl'],
    queryFn: async () => unwrap(await apiClient.get('/ledger/profit-or-loss/')),
    enabled: showMoney,
  })

  const items = data?.items ?? []
  const shown = useMemo(() => (kind ? items.filter((i) => i.kind === kind) : items), [items, kind])

  const act = useMutation({
    mutationFn: ({ action, body }: { action: WorkAction; body?: Record<string, any> }) =>
      apiClient.post(action.endpoint, { ...(action.body || {}), ...(body || {}) }),
    onSuccess: (_r, vars) => {
      queryClient.invalidateQueries({ queryKey: ['my-work'] })
      addToast({ type: 'success', title: 'Done', message: vars.body?.reason ? 'Sent back with your reason.' : 'It has moved on to the next step.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not complete', message: err?.message || 'Open it to see why.' }),
    onSettled: () => setBusy(null),
  })

  const approve = (item: WorkItem) => {
    setBusy(`${item.kind}-${item.id}-a`)
    act.mutate({ action: item.approve! })
  }
  const reject = async (item: WorkItem) => {
    const reason = await askFor({
      title: `${item.reject?.label || 'Reject'} ${item.number}`,
      message: 'Tell them why, so they can fix it.',
      placeholder: 'Reason',
      required: true,
      confirmText: item.reject?.label || 'Reject',
    })
    if (!reason) return
    setBusy(`${item.kind}-${item.id}-r`)
    act.mutate({ action: item.reject!, body: { reason, rejection_reason: reason, notes: reason, comments: reason } })
  }

  const firstName = (user as any)?.first_name || ''
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const headline = isLoading
    ? 'Loading your work…'
    : data?.total
      ? `${greeting()}${firstName ? `, ${firstName}` : ''}. ${data.total} ${data.total === 1 ? 'thing needs' : 'things need'} you.`
      : `${greeting()}${firstName ? `, ${firstName}` : ''}. You're all caught up.`

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <PageHeader
          title={headline}
          subtitle={today}
          actions={can('lubebays.add_lubebayservicetransaction') ? (
            <Link href="/channels/lubebays/sell" className="inline-flex min-h-[44px] items-center rounded-md bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700">
              New bay sale
            </Link>
          ) : undefined}
        />

        {showMoney && (
          <section aria-label="Money at a glance" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card label="Cash in bank and outlets" value={summary?.cash_and_bank} />
            <Card label="Customers owe us" value={summary?.accounts_receivable} />
            <Card label="We owe suppliers" value={summary?.accounts_payable} />
            <Card label="Profit this month" value={pl?.profit_for_the_period} />
          </section>
        )}

        <section aria-labelledby="inbox-h" className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
            <h2 id="inbox-h" className="text-lg font-bold text-gray-900">Waiting for you</h2>
            {items.length > 0 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by kind">
                <Chip active={!kind} onClick={() => setKind('')}>All {items.length}</Chip>
                {Object.entries(data?.counts ?? {}).map(([k, n]) => (
                  <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{data?.kinds[k]} {n}</Chip>
                ))}
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 p-12 text-gray-600"><Loader2 className="h-5 w-5 animate-spin" /> Gathering your work…</div>
          ) : error ? (
            <div className="p-12 text-center text-red-700">{(error as any)?.message || 'Could not load your work.'}</div>
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-14 text-center">
              {items.length ? <Inbox className="h-10 w-10 text-gray-300" aria-hidden="true" /> : <CheckCircle2 className="h-10 w-10 text-green-600" aria-hidden="true" />}
              <p className="font-semibold text-gray-900">{items.length ? 'Nothing of this kind' : 'Nothing is waiting for you'}</p>
              <p className="text-sm text-gray-600">New approvals, payments and tasks appear here as soon as they reach you.</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {shown.map((item) => {
                const key = `${item.kind}-${item.id}`
                return (
                  <li key={`${key}-${item.step}`} className="flex flex-wrap items-center gap-4 px-5 py-4">
                    <div className="min-w-0 flex-1 basis-72 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', KIND_TONE[item.kind] || 'bg-gray-100 text-gray-700')}>{item.kind_label}</span>
                        <span className="text-xs text-gray-600">{item.step} · {waited(item.waiting_since)}</span>
                      </div>
                      <Link href={item.url} className="block truncate text-[15px] font-semibold text-gray-900 hover:text-primary-700 hover:underline">
                        {item.number && <span className="text-gray-600">{item.number} · </span>}{item.title}
                      </Link>
                      {item.subtitle && <p className="truncate text-sm text-gray-600">{item.subtitle}</p>}
                    </div>
                    {item.amount !== null && <Money value={item.amount} className="text-base font-bold text-gray-900" />}
                    <div className="flex gap-2">
                      {item.reject && (
                        <Button variant="outline" onClick={() => reject(item)} disabled={!!busy} loading={busy === `${key}-r`}>
                          {item.reject.label || 'Reject'}
                        </Button>
                      )}
                      {item.approve ? (
                        <Button onClick={() => approve(item)} disabled={!!busy} loading={busy === `${key}-a`}>
                          {item.approve.label || 'Approve'}
                        </Button>
                      ) : (
                        <Link href={item.url} className="inline-flex min-h-[44px] items-center rounded-md border border-primary-600 px-4 text-sm font-semibold text-primary-700 hover:bg-primary-50">
                          Open
                        </Link>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </AppLayout>
  )
}

function Card({ label, value }: { label: string; value: any }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-sm text-gray-600">{label}</p>
      <Money value={value ?? 0} whole className="mt-1 block text-2xl font-bold text-gray-900" />
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cn('h-9 rounded-lg border px-3 text-sm', active ? 'border-primary-600 bg-primary-50 font-semibold text-primary-700' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50')}>
      {children}
    </button>
  )
}
