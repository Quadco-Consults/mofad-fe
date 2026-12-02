'use client'

import CreatePaymentVoucherPage from '../../create/page'

// The create page's form switches to edit mode when the route has an `id` param
// (loads the draft voucher and PATCHes /payment-vouchers/{id}/).
export default function EditPaymentVoucherPage() {
  return <CreatePaymentVoucherPage />
}
