import { AlertTriangle, CheckCircle, Minus, TrendingDown, TrendingUp } from 'lucide-react'

import type { Performance } from '@/lib/api/budget'

export const BUDGET_STATUS_BADGES: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800',
  approved: 'bg-green-100 text-green-800',
  closed: 'bg-blue-100 text-blue-800',
}

const PERFORMANCE_STYLES: Record<Performance, string> = {
  on_track: 'bg-green-100 text-green-800 border-green-200',
  under_budget: 'bg-blue-100 text-blue-800 border-blue-200',
  over_budget: 'bg-red-100 text-red-800 border-red-200',
  at_risk: 'bg-orange-100 text-orange-800 border-orange-200',
}

const PERFORMANCE_ICONS = {
  on_track: CheckCircle,
  under_budget: TrendingDown,
  over_budget: TrendingUp,
  at_risk: AlertTriangle,
}

export function PerformanceBadge({ performance, label }: { performance: Performance | null; label: string }) {
  const Icon = performance ? PERFORMANCE_ICONS[performance] : Minus
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${
        performance ? PERFORMANCE_STYLES[performance] : 'bg-gray-50 text-gray-500 border-gray-200'
      }`}
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  )
}

/** Horizontal "% of budget used" bar; red once over 100%. */
export function UsageBar({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-xs text-gray-400">—</span>
  const width = Math.min(pct, 100)
  const color = pct > 100 ? 'bg-red-500' : pct >= 90 ? 'bg-orange-500' : 'bg-green-500'
  return (
    <div className="min-w-[90px]">
      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${width}%` }} />
      </div>
      <p className="text-xs text-gray-600 mt-0.5">{pct.toFixed(1)}%</p>
    </div>
  )
}
