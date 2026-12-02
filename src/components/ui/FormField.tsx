import { cloneElement, isValidElement, useId } from 'react'
import { cn } from '@/lib/utils'

/** The standard input look (MOFAD redesign kit). Use on <input>, <select>, <textarea>. */
export const fieldClass =
  'w-full min-h-[44px] rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 ' +
  'focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-50 disabled:text-gray-500'

/**
 * A labelled form field with an optional hint and error (MOFAD redesign kit). The label, hint and
 * error are wired to the control for screen readers; an error turns the border red.
 */
export function FormField({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string
  hint?: React.ReactNode
  error?: string | null
  required?: boolean
  children: React.ReactElement
  className?: string
}) {
  const autoId = useId()
  const id = (children.props as any).id || autoId
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const control = isValidElement(children)
    ? cloneElement(children as React.ReactElement<any>, {
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined,
        className: cn((children.props as any).className ?? fieldClass, error && 'border-red-600 border-2 focus:ring-red-500'),
      })
    : children
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-gray-800">
        {label}
        {required && <span className="ml-0.5 text-red-700" aria-hidden="true">*</span>}
      </label>
      {control}
      {hint && !error && <p id={hintId} className="text-xs text-gray-600">{hint}</p>}
      {error && <p id={errorId} className="text-xs font-medium text-red-700">{error}</p>}
    </div>
  )
}
