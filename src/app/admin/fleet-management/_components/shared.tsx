'use client'

import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2, AlertCircle } from 'lucide-react'

import { Card, CardContent } from '@/components/ui/Card'
import { StatHint } from '@/components/ui/StatValue'
import apiClient from '@/lib/apiClient'
import { fleetApi } from '@/lib/api/fleet'
import { formatDate } from '@/lib/utils'

// Shared building blocks for the fleet and maintenance admin pages.

export const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-mofad-green focus:border-mofad-green disabled:bg-gray-100'

export const filterClass =
  'px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-mofad-green'

/** Message from an apiClient error (the backend joins field errors into `message`). */
export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const message = (err as { message?: unknown }).message
    if (typeof message === 'string' && message) return message
  }
  return fallback
}

/** Download rows as a CSV file (values are quoted; first row is the header). */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const quote = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [header, ...rows].map((r) => r.map(quote).join(',')).join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function fmtDate(value: string | null | undefined): string {
  return value ? formatDate(value) : '-'
}

export function num(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

/** Empty string -> null, otherwise the value (for optional numeric/date fields). */
export function orNull<T>(value: T | ''): T | null {
  return value === '' ? null : value
}

interface StatCardProps {
  label: string
  value: React.ReactNode
  icon: React.ComponentType<{ className?: string }>
  color?: string
  /** Show the "hover for full number" hint (use with <StatValue>). */
  hint?: boolean
  sub?: string
}

export function StatCard({ label, value, icon: Icon, color = 'text-mofad-green', hint, sub }: StatCardProps) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-600 flex items-center gap-1">
            {label}
            {hint && <StatHint />}
          </p>
          <p className="text-2xl font-bold text-gray-900 truncate">{value}</p>
          {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
        </div>
        <Icon className={`h-8 w-8 flex-shrink-0 ${color}`} />
      </CardContent>
    </Card>
  )
}

export function FormField({
  label,
  required,
  children,
  hint,
  className = '',
}: {
  label: string
  required?: boolean
  children: React.ReactNode
  hint?: string
  className?: string
}) {
  return (
    <div className={className}>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
    </div>
  )
}

/** Loading / error / empty placeholder for a table body. Returns null when there are rows. */
export function TableState({
  isLoading,
  error,
  isEmpty,
  emptyIcon: EmptyIcon,
  emptyTitle,
  emptyText,
  action,
}: {
  isLoading: boolean
  error: unknown
  isEmpty: boolean
  emptyIcon: React.ComponentType<{ className?: string }>
  emptyTitle: string
  emptyText?: string
  action?: React.ReactNode
}) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-gray-500">
        <Loader2 className="h-6 w-6 animate-spin mr-2" />
        Loading...
      </div>
    )
  }
  if (error) {
    return (
      <div className="py-16 text-center text-red-600 flex flex-col items-center gap-2">
        <AlertCircle className="h-8 w-8" />
        {errorMessage(error, 'Failed to load data')}
      </div>
    )
  }
  if (isEmpty) {
    return (
      <div className="py-16 text-center">
        <EmptyIcon className="h-10 w-10 text-gray-300 mx-auto mb-3" />
        <p className="text-gray-600 font-medium">{emptyTitle}</p>
        {emptyText && <p className="text-sm text-gray-500 mb-4">{emptyText}</p>}
        {action}
      </div>
    )
  }
  return null
}

export function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${className}`}>
      {children}
    </span>
  )
}

export const VEHICLE_STATUS_BADGE: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  maintenance: 'bg-yellow-100 text-yellow-800',
  repair: 'bg-orange-100 text-orange-800',
  accident: 'bg-red-100 text-red-800',
  inactive: 'bg-gray-100 text-gray-800',
  retired: 'bg-gray-200 text-gray-600',
}

export const DOCUMENT_BADGE: Record<string, string> = {
  expired: 'bg-red-100 text-red-800',
  expiring: 'bg-amber-100 text-amber-800',
  valid: 'bg-green-100 text-green-800',
}

export interface Option {
  value: number
  label: string
  subtitle?: string
}

/** Active employees, for driver / technician pickers. */
export function useEmployeeOptions(enabled = true) {
  return useQuery({
    queryKey: ['fleet', 'employee-options'],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Option[]> => {
      const res = await apiClient.getEmployees({ employment_status: 'active', size: 1000, ordering: 'employee_number' })
      return (res.results ?? []).map((e) => ({
        value: e.id,
        label: e.user_name || e.employee_number,
        subtitle: [e.employee_number, e.position].filter(Boolean).join(' - '),
      }))
    },
  })
}

/** Every (non-deleted) vehicle, for vehicle pickers. */
export function useVehicleOptions(enabled = true) {
  return useQuery({
    queryKey: ['fleet', 'vehicle-options'],
    enabled,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const res = await fleetApi.listVehicles({ size: 1000, ordering: 'registration_number' })
      return (res.results ?? []).map((v) => ({
        value: v.id,
        label: v.registration_number,
        subtitle: [v.display_name, v.status_display].filter(Boolean).join(' - '),
        odometer: v.odometer_km,
        fuelType: v.fuel_type,
        driver: v.assigned_driver,
        status: v.status,
      }))
    },
  })
}
