'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { booksApi } from '@/lib/api/books'
import { formatCurrency, formatDate } from '@/lib/utils'

const today = () => new Date().toISOString().slice(0, 10)
const money = (v: any) => {
  const n = Number(v ?? 0)
  return n < 0 ? `(${formatCurrency(-n)})` : formatCurrency(n)
}

const SECTIONS = [
  { key: 'operating', label: 'Cash flows from operating activities', total: 'Net cash from operating activities' },
  { key: 'investing', label: 'Cash flows from investing activities', total: 'Net cash from investing activities' },
  { key: 'financing', label: 'Cash flows from financing activities', total: 'Net cash from financing activities' },
] as const

/**
 * Statement of cash flows (IAS 7, direct method) from the general ledger: every movement in bank
 * and outlet cash for the period, by activity. Pass dates to control the period, or let the
 * component show its own date pickers.
 */
export function CashFlowStatement({ dateFrom, dateTo }: { dateFrom?: string; dateTo?: string }) {
  const [ownFrom, setOwnFrom] = useState(today().slice(0, 8) + '01')
  const [ownTo, setOwnTo] = useState(today())
  const from = dateFrom ?? ownFrom
  const to = dateTo ?? ownTo
  const { data, isLoading, error } = useQuery({
    queryKey: ['ledger', 'cash-flow', from, to],
    queryFn: () => booksApi.cashFlow({ date_from: from, date_to: to }),
  })

  return (
    <div className="space-y-4">
      {dateFrom === undefined && (
        <div className="flex flex-wrap gap-3 items-end">
          <label className="text-sm"><span className="block text-gray-600 mb-1">From</span>
            <input type="date" value={ownFrom} onChange={(e) => setOwnFrom(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2" />
          </label>
          <label className="text-sm"><span className="block text-gray-600 mb-1">To</span>
            <input type="date" value={ownTo} onChange={(e) => setOwnTo(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2" />
          </label>
        </div>
      )}
      {isLoading ? (
        <div className="p-10 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
      ) : error || !data ? (
        <div className="p-10 text-center text-red-600">{(error as any)?.message || 'Could not load the cash flow statement.'}</div>
      ) : (
        <div className="bg-white rounded-xl border overflow-hidden max-w-4xl">
          <div className="px-5 py-3 border-b flex justify-between items-center">
            <div>
              <h2 className="font-semibold">Statement of cash flows</h2>
              <p className="text-xs text-gray-500">{formatDate(data.period.start)} to {formatDate(data.period.end)} · direct method (IAS 7) · bank and outlet cash</p>
            </div>
            <span className={`text-xs px-2 py-1 rounded-full ${data.reconciles ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
              {data.reconciles ? 'Agrees to cash balances' : 'Does not agree to cash balances'}
            </span>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {SECTIONS.map((section) => (
                <SectionRows key={section.key} label={section.label} totalLabel={section.total} section={data[section.key]} />
              ))}
              <tr className="border-t-2">
                <td className="px-4 py-2 font-semibold">Net increase / (decrease) in cash</td>
                <td className={`px-4 py-2 text-right font-semibold ${data.net_change < 0 ? 'text-red-700' : ''}`}>{money(data.net_change)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2">Cash at the beginning of the period</td>
                <td className="px-4 py-2 text-right">{money(data.opening_cash)}</td>
              </tr>
              <tr className="bg-primary-50">
                <td className="px-4 py-2 font-bold">Cash at the end of the period</td>
                <td className="px-4 py-2 text-right font-bold">{money(data.closing_cash)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function SectionRows({ label, totalLabel, section }: { label: string; totalLabel: string; section: { lines: any[]; total: number } }) {
  return (
    <>
      <tr className="bg-gray-50"><td className="px-4 py-2 font-semibold" colSpan={2}>{label}</td></tr>
      {section.lines.length === 0 ? (
        <tr><td className="px-4 py-1.5 pl-8 text-gray-400" colSpan={2}>None in this period</td></tr>
      ) : section.lines.map((line, i) => (
        <tr key={i}>
          <td className="px-4 py-1.5 pl-8 text-gray-700">{line.label}</td>
          <td className="px-4 py-1.5 text-right">{money(line.amount)}</td>
        </tr>
      ))}
      <tr>
        <td className="px-4 py-1.5 pl-8 font-medium">{totalLabel}</td>
        <td className="px-4 py-1.5 text-right font-medium border-t">{money(section.total)}</td>
      </tr>
    </>
  )
}
