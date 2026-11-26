'use client'

import { notFound } from 'next/navigation'

// Development-only diagnostics. In production builds this route 404s so the
// API base URL and environment details are never exposed to end users.
const IS_DEV = process.env.NODE_ENV !== 'production'

export default function DebugPage() {
  if (!IS_DEV) {
    notFound()
  }

  const baseURL = process.env.NEXT_PUBLIC_API_BASE_URL

  return (
    <div style={{ padding: '20px', fontFamily: 'monospace' }}>
      <h1>Debug Information</h1>
      <p><strong>NEXT_PUBLIC_API_BASE_URL:</strong> {baseURL}</p>
      <p><strong>Window location:</strong> {typeof window !== 'undefined' ? window.location.href : 'N/A'}</p>
      <p><strong>Build time:</strong> {new Date().toISOString()}</p>
    </div>
  )
}
