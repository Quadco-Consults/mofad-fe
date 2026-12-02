'use client'

import { useState, useEffect } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useRouter, usePathname } from 'next/navigation'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { SkipToContent } from '@/components/ui/SkipToContent'
import { Loader2 } from 'lucide-react'
import { saveLastVisitedPath } from '@/components/RouteTracker'
import { SessionGuard } from '@/components/SessionGuard'

interface AppLayoutProps {
  children: React.ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  const { isAuthenticated, isLoading, checkAuth, refreshUser, _hasHydrated, sessionExpired } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // Phones and small tablets: the menu starts closed and closes again after each page change,
  // so the page gets the whole screen (the menu opens over it from the header button).
  const isSmall = () => typeof window !== 'undefined' && window.innerWidth < 1024
  useEffect(() => {
    if (isSmall()) setSidebarCollapsed(true)
  }, [pathname])

  // Re-validate on every route change, not just on mount: clicking through to
  // another page has to notice an expired session too.
  useEffect(() => {
    checkAuth()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  // Menus follow the user's permissions, which an administrator may change at any time: reload
  // them when the app opens and whenever the browser tab regains focus.
  useEffect(() => {
    if (!_hasHydrated || !isAuthenticated) return
    refreshUser()
    const onFocus = () => refreshUser()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_hasHydrated, isAuthenticated])

  useEffect(() => {
    // Only check auth after Zustand has hydrated from localStorage
    if (_hasHydrated && !isLoading && !isAuthenticated) {
      // Save the current path before redirecting to login
      if (pathname) {
        saveLastVisitedPath(pathname)
      }
      // Flag a lapsed session so the login page explains itself, rather than
      // looking like a random sign-out.
      router.replace(sessionExpired ? '/auth/login?session_expired=true' : '/auth/login')
    }
  }, [isAuthenticated, isLoading, _hasHydrated, router, pathname, sessionExpired])

  if (isLoading || !_hasHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center">
          {/* Clean Modern Loading */}
          <div className="relative bg-white rounded-2xl p-12 shadow-xl border border-gray-100">
            <Loader2 className="h-12 w-12 animate-spin mx-auto text-mofad-green mb-6" />
            <div className="space-y-3">
              <h3 className="text-xl font-semibold text-gray-900">MOFAD ERP</h3>
              <p className="text-gray-600">Initializing workspace...</p>

              {/* Clean Progress Bar */}
              <div className="mt-6 w-64 bg-gray-100 rounded-full h-2 overflow-hidden">
                <div className="bg-gradient-to-r from-mofad-green to-mofad-gold h-2 rounded-full animate-pulse w-3/4"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return null // Will redirect to login
  }

  return (
    <div className="h-screen flex bg-gray-50 overflow-hidden">
      {/* Redirects to login the moment the session lapses */}
      <SessionGuard />

      {/* Skip to main content for keyboard navigation */}
      <SkipToContent />

      {/* Sidebar */}
      <div className={sidebarCollapsed ? 'hidden lg:flex' : 'fixed inset-y-0 left-0 z-40 flex lg:static'}>
        <Sidebar collapsed={sidebarCollapsed} />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <Header onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)} />

        {/* Main Content - Clean & Simple */}
        <main id="main-content" className="flex-1 overflow-y-auto bg-gray-50" role="main">
          <div className="p-3 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
            {/* Content with subtle fade-in animation */}
            <div className="animate-fade-in">
              {children}
            </div>
          </div>
        </main>
      </div>

      {/* Mobile sidebar overlay */}
      {!sidebarCollapsed && (
        <div
          className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm lg:hidden z-30"
          onClick={() => setSidebarCollapsed(true)}
        />
      )}
    </div>
  )
}
