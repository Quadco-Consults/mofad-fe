'use client'

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { ConfirmDialog } from './ConfirmDialog'

export interface ConfirmOptions {
  title?: string
  message: string
  confirmText?: string
  variant?: 'danger' | 'warning' | 'info'
}

export interface PromptOptions extends ConfirmOptions {
  /** Label/placeholder for the text box */
  placeholder?: string
  /** The answer may not be blank (default true) */
  required?: boolean
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>
/** Resolves to the text entered, or null when cancelled. */
type PromptFn = (options: PromptOptions | string) => Promise<string | null>

interface DialogState extends PromptOptions {
  kind: 'confirm' | 'prompt'
}

const ConfirmContext = createContext<{ confirm: ConfirmFn; prompt: PromptFn } | null>(null)

/**
 * In-app confirmation and text input, instead of the browser's window.confirm() / prompt()
 * popups (which block the page and look out of place):
 *
 *   const confirmAction = useConfirm()
 *   if (!(await confirmAction({ title: 'Approve PRF', message: 'Approve PRF-001?' }))) return
 *
 *   const askFor = usePrompt()
 *   const reason = await askFor({ title: 'Reject lodgement', message: 'Why is it rejected?' })
 *   if (reason === null) return
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [text, setText] = useState('')
  const resolver = useRef<((value: any) => void) | null>(null)

  const open = useCallback((next: DialogState) => {
    resolver.current?.(next.kind === 'prompt' ? null : false)
    setText('')
    setDialog(next)
    return new Promise<any>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const confirm = useCallback<ConfirmFn>(
    (input) => open({ kind: 'confirm', ...(typeof input === 'string' ? { message: input } : input) }),
    [open],
  )
  const prompt = useCallback<PromptFn>(
    (input) => open({ kind: 'prompt', ...(typeof input === 'string' ? { message: input } : input) }),
    [open],
  )

  const settle = (accepted: boolean) => {
    const value = dialog?.kind === 'prompt' ? (accepted ? text.trim() : null) : accepted
    resolver.current?.(value)
    resolver.current = null
    setDialog(null)
  }

  const isPrompt = dialog?.kind === 'prompt'
  const required = isPrompt && dialog?.required !== false

  return (
    <ConfirmContext.Provider value={{ confirm, prompt }}>
      {children}
      <ConfirmDialog
        open={dialog !== null}
        onClose={() => settle(false)}
        onConfirm={() => settle(true)}
        title={dialog?.title || (isPrompt ? 'Please enter' : 'Please confirm')}
        message={
          isPrompt ? (
            <div className="space-y-2">
              {dialog?.message && <p>{dialog.message}</p>}
              <textarea
                autoFocus
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={dialog?.placeholder || ''}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          ) : (
            dialog?.message || ''
          )
        }
        confirmText={dialog?.confirmText || (isPrompt ? 'Submit' : 'Confirm')}
        variant={dialog?.variant || 'warning'}
        disabled={required && !text.trim()}
      />
    </ConfirmContext.Provider>
  )
}

function useDialogs() {
  const dialogs = useContext(ConfirmContext)
  if (!dialogs) throw new Error('useConfirm / usePrompt must be used inside ConfirmProvider')
  return dialogs
}

export function useConfirm(): ConfirmFn {
  return useDialogs().confirm
}

export function usePrompt(): PromptFn {
  return useDialogs().prompt
}
