'use client'

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { ConfirmDialog } from './ConfirmDialog'

export interface ConfirmOptions {
  title?: string
  message: string
  confirmText?: string
  variant?: 'danger' | 'warning' | 'info'
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

/**
 * In-page confirmation, instead of the browser's window.confirm() popup (which blocks the page
 * and looks out of place):
 *
 *   const confirmAction = useConfirm()
 *   if (!(await confirmAction({ title: 'Approve PRF', message: 'Approve PRF-001?' }))) return
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((value: boolean) => void) | null>(null)

  const confirm = useCallback<ConfirmFn>((input) => {
    const next = typeof input === 'string' ? { message: input } : input
    resolver.current?.(false)
    setOptions(next)
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const settle = (value: boolean) => {
    resolver.current?.(value)
    resolver.current = null
    setOptions(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        open={options !== null}
        onClose={() => settle(false)}
        onConfirm={() => settle(true)}
        title={options?.title || 'Please confirm'}
        message={options?.message || ''}
        confirmText={options?.confirmText || 'Confirm'}
        variant={options?.variant || 'warning'}
      />
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext)
  if (!confirm) throw new Error('useConfirm must be used inside ConfirmProvider')
  return confirm
}
