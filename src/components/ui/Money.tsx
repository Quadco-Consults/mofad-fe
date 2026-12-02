import { cn } from '@/lib/utils'

/**
 * One money format (MOFAD redesign kit): ₦1,226,083.33 in tables; whole naira on cards
 * (`whole`); losses in brackets. Never "₦1.2M" next to the full figure. Even-width digits.
 */
export function formatMoney(value: number | string | null | undefined, opts: { whole?: boolean } = {}) {
  const n = Number(value ?? 0)
  const digits = opts.whole ? 0 : 2
  const text = `₦${Math.abs(n).toLocaleString('en-NG', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
  return n < 0 ? `(${text})` : text
}

export function Money({
  value,
  whole,
  tone = 'auto',
  className,
}: {
  value: number | string | null | undefined
  whole?: boolean
  /** auto: losses (negative) in red */
  tone?: 'auto' | 'plain'
  className?: string
}) {
  const n = Number(value ?? 0)
  return (
    <span className={cn('tabular-nums', className, tone === 'auto' && n < 0 && 'text-red-700')}>
      {formatMoney(n, { whole })}
    </span>
  )
}
