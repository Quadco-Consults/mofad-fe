'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { ToastProvider } from '@/components/ui/Toast'
import { ConfirmProvider } from '@/components/ui/ConfirmProvider'
import { RouteTracker } from '@/components/RouteTracker'

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1000, // 5 minutes - data considered fresh
            gcTime: 10 * 60 * 1000, // 10 minutes - cache time (formerly cacheTime)
            retry: (failureCount, error) => {
              // apiClient puts the HTTP status on the error itself. A 4xx (no permission, not
              // found, bad request) will fail the same way again, so show it at once instead of
              // retrying with back-off; retry network errors and 5xx up to 2 times.
              const status = (error as any)?.status ?? (error as any)?.response?.status
              if (typeof status === 'number' && status >= 400 && status < 500) return false
              return failureCount < 2
            },
            refetchOnWindowFocus: false,
            refetchOnReconnect: true,
          },
          mutations: {
            // Never repeat a save on its own: a retried POST creates a second order, sale or payment
            // when the first one reached the server. A failed save shows its error instead.
            retry: 0,
          },
        },
      })
  )

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          <RouteTracker />
          {children}
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}