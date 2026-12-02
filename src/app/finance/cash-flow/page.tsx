'use client'

import { AppLayout } from '@/components/layout/AppLayout'
import { CashFlowStatement } from '@/components/finance/CashFlowStatement'

/** Cash flow from the general ledger (IAS 7): where cash came from and went, by activity. */
export default function CashFlowPage() {
  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Cash Flow</h1>
          <p className="text-sm text-gray-600">Every movement in the bank and in cash at the outlets, grouped by operating, investing and financing activities.</p>
        </div>
        <CashFlowStatement />
      </div>
    </AppLayout>
  )
}
