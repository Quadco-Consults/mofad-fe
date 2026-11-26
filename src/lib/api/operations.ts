// Helpers for the storekeeper / operations pages.
//
// The PRF and PRO invoice / waybill endpoints return PDFs, which the JSON apiClient cannot handle,
// so they are fetched here with the same base URL and bearer token the apiClient uses.

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api/v1'

export type OrderDocumentSource = 'prf' | 'pro'
export type OrderDocumentKind = 'invoice' | 'waybill'

export function orderDocumentPath(source: OrderDocumentSource, id: number | string, kind: OrderDocumentKind) {
  return `/${source}s/${id}/${kind}/`
}

/** GET a PDF endpoint and return it as a Blob plus the server-suggested filename. */
export async function fetchPdf(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      message = body?.error || body?.message || body?.detail || message
    } catch {
      // not JSON - keep the status message
    }
    throw new Error(message)
  }

  const disposition = response.headers.get('Content-Disposition')
  const match = disposition?.match(/filename="?([^";]+)"?/)
  return { blob: await response.blob(), filename: match ? match[1] : null }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.URL.revokeObjectURL(url)
}

/** Open a PDF blob in a new tab (the browser's viewer handles printing). */
export function openBlobInNewTab(blob: Blob) {
  const url = window.URL.createObjectURL(blob)
  const win = window.open(url, '_blank')
  // Give the new tab time to load the object URL before releasing it.
  setTimeout(() => window.URL.revokeObjectURL(url), 60_000)
  return win
}
