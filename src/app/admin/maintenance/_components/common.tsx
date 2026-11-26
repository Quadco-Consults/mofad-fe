'use client'

import { useQuery } from '@tanstack/react-query'

import { maintenanceApi } from '@/lib/api/maintenance'

export const WORK_ORDER_STATUS_BADGE: Record<string, string> = {
  open: 'bg-blue-100 text-blue-800',
  in_progress: 'bg-yellow-100 text-yellow-800',
  on_hold: 'bg-orange-100 text-orange-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-100 text-gray-700',
}

export const PRIORITY_BADGE: Record<string, string> = {
  low: 'bg-gray-100 text-gray-800',
  medium: 'bg-blue-100 text-blue-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
}

export const MAINTENANCE_TYPE_BADGE: Record<string, string> = {
  preventive: 'bg-green-100 text-green-800',
  corrective: 'bg-yellow-100 text-yellow-800',
  emergency: 'bg-red-100 text-red-800',
  breakdown: 'bg-orange-100 text-orange-800',
  inspection: 'bg-purple-100 text-purple-800',
}

export const DUE_STATUS_BADGE: Record<string, { className: string; label: string }> = {
  overdue: { className: 'bg-red-100 text-red-800', label: 'Overdue' },
  due_soon: { className: 'bg-amber-100 text-amber-800', label: 'Due Soon' },
  upcoming: { className: 'bg-blue-100 text-blue-800', label: 'Upcoming' },
  inactive: { className: 'bg-gray-100 text-gray-700', label: 'Inactive' },
}

/** Describes a plan's interval, e.g. "Every 90 days or 5,000 km". */
export function describeInterval(days: number | null, km: number | null): string {
  const parts: string[] = []
  if (days) parts.push(`${days.toLocaleString()} days`)
  if (km) parts.push(`${km.toLocaleString()} km`)
  return parts.length ? `Every ${parts.join(' or ')}` : '-'
}

/** Active service providers, for pickers. */
export function useProviderOptions(enabled = true) {
  return useQuery({
    queryKey: ['maintenance', 'provider-options'],
    enabled,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const res = await maintenanceApi.listProviders({ is_active: true, size: 1000, ordering: 'name' })
      return (res.results ?? []).map((p) => ({ value: p.id, label: p.name, subtitle: p.category_display }))
    },
  })
}
