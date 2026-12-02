'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, FileText, Loader2, Receipt } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import apiClient, { MONTH_NAMES } from '@/lib/apiClient'
import { formatCurrency, formatDate } from '@/lib/utils'

/** The signed-in staff member's own payslips, each downloadable as a PDF (owner, 2026-12-02). */
export default function MyPayslipsPage() {
  const { addToast } = useToast()
  const [busy, setBusy] = useState<number | null>(null)
  const { data, isLoading, error } = useQuery({
    queryKey: ['payslips', 'mine'],
    queryFn: () => apiClient.getMyPayslips(),
  })
  const slips: any[] = Array.isArray(data) ? data : (data as any)?.results ?? []

  const open = async (slip: any) => {
    setBusy(slip.id)
    try {
      await apiClient.openPayslipPdf(slip.id, slip.payslip_number)
    } catch (err: any) {
      addToast({ type: 'error', title: 'Could not open payslip', message: err?.message || 'Please try again.' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Receipt className="w-6 h-6" /> My Payslips
          </h1>
          <p className="text-sm text-gray-600">Your payslips, issued when each month&apos;s payroll is approved.</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {isLoading ? (
            <div className="p-10 text-center text-gray-500 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading your payslips...
            </div>
          ) : error ? (
            <div className="p-10 text-center text-red-600">{(error as any)?.message || 'Could not load your payslips.'}</div>
          ) : slips.length === 0 ? (
            <div className="p-10 text-center text-gray-500">
              <FileText className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              No payslips yet. They appear here once a payroll you are on has been approved.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Month</th>
                  <th className="px-4 py-3 text-left font-semibold">Payslip</th>
                  <th className="px-4 py-3 text-right font-semibold">Gross</th>
                  <th className="px-4 py-3 text-right font-semibold">Deductions</th>
                  <th className="px-4 py-3 text-right font-semibold">Net Pay</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {slips.map((slip) => (
                  <tr key={slip.id}>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {MONTH_NAMES[(slip.month ?? 1) - 1]} {slip.year}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {slip.payslip_number}
                      {slip.generated_at && <div className="text-xs text-gray-400">Issued {formatDate(slip.generated_at)}</div>}
                    </td>
                    <td className="px-4 py-3 text-right">{formatCurrency(Number(slip.gross_pay ?? 0))}</td>
                    <td className="px-4 py-3 text-right text-red-700">{formatCurrency(Number(slip.total_deductions ?? 0))}</td>
                    <td className="px-4 py-3 text-right font-semibold text-green-700">{formatCurrency(Number(slip.net_pay ?? 0))}</td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="outline" disabled={busy === slip.id} onClick={() => open(slip)}>
                        {busy === slip.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 mr-1" />}
                        PDF
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppLayout>
  )
}
