import { redirect } from 'next/navigation'

// The Orders menu group links here; PRFs are the main orders list.
export default function OrdersIndex() {
  redirect('/orders/prf')
}
