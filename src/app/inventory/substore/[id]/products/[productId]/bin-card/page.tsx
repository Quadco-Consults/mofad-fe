import { redirect } from 'next/navigation'

// Legacy URL. The substore bin card lives at /inventory/substore/[id]/bincard/[productId]
// (wired to GET /substores/{id}/bincard/{product_id}/). Keep this route only as a redirect
// so old bookmarks keep working.
export default async function LegacySubstoreBinCardRedirect({
  params,
}: {
  params: Promise<{ id: string; productId: string }>
}) {
  const { id, productId } = await params
  redirect(`/inventory/substore/${id}/bincard/${productId}`)
}
