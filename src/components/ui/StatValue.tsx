'use client'

import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HelpCircle } from 'lucide-react'
import { cn, formatCompactNumber, formatCurrency, formatNumber } from '@/lib/utils'

/**
 * Hover/focus tooltip rendered in a portal with fixed positioning, so cards with
 * overflow-hidden or gradients can't clip it.
 */
function HoverTip({
  content,
  children,
  className,
  ariaLabel,
}: {
  content: React.ReactNode
  children: React.ReactNode
  className?: string
  ariaLabel?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const id = useId()
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  const show = useCallback(() => {
    const r = ref.current?.getBoundingClientRect()
    if (r) setPos({ top: r.top, left: r.left + r.width / 2 })
  }, [])
  const hide = useCallback(() => setPos(null), [])

  useEffect(() => {
    if (!pos) return
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [pos, hide])

  return (
    <>
      <span
        ref={ref}
        tabIndex={0}
        aria-describedby={pos ? id : undefined}
        aria-label={ariaLabel}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className={cn('cursor-help outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded', className)}
      >
        {children}
      </span>
      {pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={{ top: pos.top - 8, left: pos.left }}
            className="pointer-events-none fixed z-[100] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-gray-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
          >
            {content}
            <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
          </span>,
          document.body
        )}
    </>
  )
}

interface StatValueProps {
  /** The raw number. Strings are parsed; null/undefined show as 0. */
  value: number | string | null | undefined
  /** 'currency' (default) prefixes ₦; 'number' is a plain count/quantity. */
  format?: 'currency' | 'number'
  /** Text to append to both forms, e.g. "L" or " units". */
  suffix?: string
  className?: string
}

/**
 * A stat-card figure: shows the short form (₦2.872B) and the full amount
 * (₦2,872,875,091.22) on hover or keyboard focus.
 */
export function StatValue({ value, format = 'currency', suffix = '', className }: StatValueProps) {
  const amount = Number(value) || 0
  const currency = format === 'currency'
  const full = (currency ? formatCurrency(amount) : formatNumber(amount)) + suffix
  const short = formatCompactNumber(amount, { currency }) + suffix

  return (
    <HoverTip content={full} ariaLabel={full} className={className}>
      {short}
    </HoverTip>
  )
}

/** The "?" shown beside a stat card's label, explaining the hover. */
export function StatHint({ className }: { className?: string }) {
  return (
    <HoverTip
      content="Hover on number to see full actual number"
      ariaLabel="Hover on number to see full actual number"
      className={cn('inline-flex align-middle text-gray-400 hover:text-gray-600', className)}
    >
      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
    </HoverTip>
  )
}
