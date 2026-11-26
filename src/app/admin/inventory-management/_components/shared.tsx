'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Loader2 } from 'lucide-react'

import { Card, CardContent } from '@/components/ui/Card'
import { StatValue, StatHint } from '@/components/ui/StatValue'

/** Value that only settles after the user stops typing for `delay` ms. */
export function useDebounced<T>(value: T, delay = 350): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}

export function KpiCard({
  label,
  value,
  format = 'number',
  icon: Icon,
  tone,
  sub,
}: {
  label: string
  value: number | string | null | undefined
  format?: 'currency' | 'number'
  icon: LucideIcon
  tone: string
  sub?: ReactNode
}) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-600 flex items-center gap-1">
            {label} <StatHint />
          </p>
          <p className="text-2xl font-bold text-gray-900 truncate">
            <StatValue value={value} format={format} />
          </p>
          {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
        </div>
        <Icon className={`h-8 w-8 flex-shrink-0 ${tone}`} />
      </CardContent>
    </Card>
  )
}

export function Field({
  label,
  required,
  children,
  hint,
  className = '',
}: {
  label: string
  required?: boolean
  children: ReactNode
  hint?: string
  className?: string
}) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium text-gray-700 mb-1">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </span>
      {children}
      {hint && <span className="block text-xs text-gray-500 mt-1">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent bg-white'

export function TableState({
  isLoading,
  error,
  empty,
  loadingText,
  emptyIcon: EmptyIcon,
  emptyTitle,
  emptyText,
  action,
}: {
  isLoading: boolean
  error: unknown
  empty: boolean
  loadingText: string
  emptyIcon: LucideIcon
  emptyTitle: string
  emptyText: string
  action?: ReactNode
}) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-gray-500">
        <Loader2 className="h-6 w-6 animate-spin mr-2" />
        {loadingText}
      </div>
    )
  }
  if (error) {
    return (
      <div className="py-16 text-center text-red-600">
        {(error as { message?: string }).message || 'Failed to load data'}
      </div>
    )
  }
  if (empty) {
    return (
      <div className="py-16 text-center px-4">
        <EmptyIcon className="h-10 w-10 text-gray-300 mx-auto mb-3" />
        <p className="text-gray-600 font-medium">{emptyTitle}</p>
        <p className="text-sm text-gray-500 mb-4">{emptyText}</p>
        {action}
      </div>
    )
  }
  return null
}

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${className}`}>
      {children}
    </span>
  )
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm border-b border-gray-100 last:border-0">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-900 text-right">{children ?? '—'}</span>
    </div>
  )
}

/** Local calendar date as YYYY-MM-DD (not UTC, so it is right just after midnight). */
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
