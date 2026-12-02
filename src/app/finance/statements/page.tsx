'use client'

import { Suspense, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { booksApi } from '@/lib/api/books'
import { CashFlowStatement } from '@/components/finance/CashFlowStatement'
import { formatCurrency, formatDate } from '@/lib/utils'

const TABS = [
  { key: 'pl', label: 'Profit or Loss' },
  { key: 'fp', label: 'Financial Position' },
  { key: 'cf', label: 'Cash Flows' },
  { key: 'tb', label: 'Trial Balance' },
  { key: 'ledger', label: 'General Ledger' },
  { key: 'vat', label: 'VAT' },
] as const

const today = () => new Date().toISOString().slice(0, 10)
const monthStart = () => today().slice(0, 8) + '01'
// Negative amounts in brackets, as financial statements show them.
const money = (v: any) => {
  const n = Number(v ?? 0)
  return n < 0 ? `(${formatCurrency(-n)})` : formatCurrency(n)
}

/** IFRS financial statements (IAS 1) and ledgers, drawn from posted journal entries. */
function StatementsContent() {
  const params = useSearchParams()
  const [tab, setTab] = useState<string>(params.get('tab') || 'pl')
  const [dateFrom, setDateFrom] = useState(monthStart())
  const [dateTo, setDateTo] = useState(today())
  const [account, setAccount] = useState(params.get('account') || '')

  const periodTabs = tab === 'pl' || tab === 'ledger' || tab === 'vat' || tab === 'cf'

  return (
    <AppLayout>
      <div className="p-6 space-y-6 max-w-6xl">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Financial Statements</h1>
          <p className="text-sm text-gray-600">Prepared under IFRS from the general ledger. Only posted entries count.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="inline-flex rounded-md border border-gray-200 overflow-hidden">
            {TABS.map((t) => (
              <button key={t.key} type="button" onClick={() => setTab(t.key)}
                className={`px-3 py-2 text-sm ${tab === t.key ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
                {t.label}
              </button>
            ))}
          </div>
          {periodTabs && (
            <label className="text-sm"><span className="block text-gray-600 mb-1">From</span>
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2" />
            </label>
          )}
          <label className="text-sm"><span className="block text-gray-600 mb-1">{periodTabs ? 'To' : 'As at'}</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2" />
          </label>
        </div>

        {tab === 'pl' && <ProfitOrLoss dateFrom={dateFrom} dateTo={dateTo} />}
        {tab === 'fp' && <FinancialPosition asOf={dateTo} />}
        {tab === 'cf' && <CashFlowStatement dateFrom={dateFrom} dateTo={dateTo} />}
        {tab === 'tb' && <TrialBalance asOf={dateTo} onOpen={(id) => { setAccount(String(id)); setTab('ledger') }} />}
        {tab === 'ledger' && <Ledger account={account} setAccount={setAccount} dateFrom={dateFrom} dateTo={dateTo} />}
        {tab === 'vat' && <Vat dateFrom={dateFrom} dateTo={dateTo} />}
      </div>
    </AppLayout>
  )
}

function Loading({ error }: { error?: any }) {
  if (error) return <div className="p-10 text-center text-red-600">{error?.message || 'Could not load.'}</div>
  return <div className="p-10 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
}

function Section({ section, sign = 1 }: { section: any; sign?: number }) {
  if (!section.accounts.length) return null
  return (
    <>
      <tr className="bg-gray-50"><td className="px-4 py-2 font-semibold" colSpan={2}>{section.label}</td></tr>
      {section.accounts.map((a: any, i: number) => (
        <tr key={i}><td className="px-4 py-1.5 pl-8 text-gray-700">{a.code && <span className="text-gray-400 mr-2">{a.code}</span>}{a.name}</td>
          <td className="px-4 py-1.5 text-right">{money(sign * a.amount)}</td></tr>
      ))}
      <tr><td className="px-4 py-1.5 pl-8 font-medium">Total {section.label.toLowerCase()}</td>
        <td className="px-4 py-1.5 text-right font-medium border-t">{money(sign * section.total)}</td></tr>
    </>
  )
}

function Total({ label, value, strong }: { label: string; value: any; strong?: boolean }) {
  return (
    <tr className={strong ? 'bg-primary-50' : ''}>
      <td className={`px-4 py-2 ${strong ? 'font-bold' : 'font-semibold'}`}>{label}</td>
      <td className={`px-4 py-2 text-right ${strong ? 'font-bold' : 'font-semibold'} ${Number(value) < 0 ? 'text-red-700' : ''}`}>{money(value)}</td>
    </tr>
  )
}

function ProfitOrLoss({ dateFrom, dateTo }: { dateFrom: string; dateTo: string }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['ledger', 'pl', dateFrom, dateTo], queryFn: () => booksApi.profitOrLoss({ date_from: dateFrom, date_to: dateTo }) })
  if (isLoading || error || !data) return <Loading error={error} />
  const s = Object.fromEntries(data.sections.map((x: any) => [x.key, x]))
  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <div className="px-5 py-3 border-b"><h2 className="font-semibold">Statement of profit or loss</h2>
        <p className="text-xs text-gray-500">{formatDate(data.period.start)} to {formatDate(data.period.end)} · expenses by function (IAS 1)</p></div>
      <table className="w-full text-sm"><tbody>
        <Section section={s.revenue} />
        <Section section={s.cost_of_sales} sign={-1} />
        <Total label="Gross profit" value={data.gross_profit} />
        <Section section={s.other_income} />
        <Section section={s.distribution_costs} sign={-1} />
        <Section section={s.administrative_expenses} sign={-1} />
        <Section section={s.other_operating_expenses} sign={-1} />
        <Total label="Operating profit" value={data.operating_profit} />
        <Section section={s.finance_costs} sign={-1} />
        <Total label="Profit before tax" value={data.profit_before_tax} />
        <Section section={s.income_tax} sign={-1} />
        <Total label="Profit for the period" value={data.profit_for_the_period} strong />
      </tbody></table>
    </div>
  )
}

function FinancialPosition({ asOf }: { asOf: string }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['ledger', 'fp', asOf], queryFn: () => booksApi.financialPosition({ as_of: asOf }) })
  if (isLoading || error || !data) return <Loading error={error} />
  const s = Object.fromEntries(data.sections.map((x: any) => [x.key, x]))
  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <div className="px-5 py-3 border-b flex justify-between items-center">
        <div><h2 className="font-semibold">Statement of financial position</h2><p className="text-xs text-gray-500">As at {formatDate(data.as_of)}</p></div>
        <span className={`text-xs px-2 py-1 rounded-full ${data.is_balanced ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {data.is_balanced ? 'Balanced' : `Out by ${money(data.difference)}`}
        </span>
      </div>
      <table className="w-full text-sm"><tbody>
        <Section section={s.non_current_assets} />
        <Section section={s.current_assets} />
        <Total label="Total assets" value={data.total_assets} strong />
        <Section section={s.equity} />
        <Total label="Total equity" value={data.total_equity} />
        <Section section={s.non_current_liabilities} />
        <Section section={s.current_liabilities} />
        <Total label="Total liabilities" value={data.total_liabilities} />
        <Total label="Total equity and liabilities" value={data.total_equity_and_liabilities} strong />
      </tbody></table>
    </div>
  )
}

function TrialBalance({ asOf, onOpen }: { asOf: string; onOpen: (id: number) => void }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['ledger', 'tb', asOf], queryFn: () => booksApi.trialBalance({ as_of: asOf }) })
  if (isLoading || error || !data) return <Loading error={error} />
  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <div className="px-5 py-3 border-b flex justify-between items-center">
        <div><h2 className="font-semibold">Trial balance</h2><p className="text-xs text-gray-500">As at {formatDate(data.as_of)} · click an account for its ledger</p></div>
        <span className={`text-xs px-2 py-1 rounded-full ${data.is_balanced ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{data.is_balanced ? 'Balanced' : 'Not balanced'}</span>
      </div>
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-600"><tr><th className="px-4 py-2 text-left">Account</th><th className="px-4 py-2 text-right">Debit</th><th className="px-4 py-2 text-right">Credit</th></tr></thead>
        <tbody className="divide-y">
          {data.accounts.map((a: any) => (
            <tr key={a.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => onOpen(a.id)}>
              <td className="px-4 py-2"><span className="text-gray-400 mr-2">{a.code}</span>{a.name}</td>
              <td className="px-4 py-2 text-right">{a.debit ? money(a.debit) : ''}</td>
              <td className="px-4 py-2 text-right">{a.credit ? money(a.credit) : ''}</td>
            </tr>
          ))}
          <tr className="bg-gray-50 font-bold"><td className="px-4 py-2">Total</td><td className="px-4 py-2 text-right">{money(data.total_debit)}</td><td className="px-4 py-2 text-right">{money(data.total_credit)}</td></tr>
        </tbody>
      </table>
    </div>
  )
}

function Ledger({ account, setAccount, dateFrom, dateTo }: { account: string; setAccount: (v: string) => void; dateFrom: string; dateTo: string }) {
  const { data: accounts = [] } = useQuery({ queryKey: ['accounts', 'all'], queryFn: booksApi.accounts })
  const sorted = useMemo(() => [...accounts].sort((a, b) => String(a.account_code).localeCompare(String(b.account_code))), [accounts])
  const { data, isLoading, error } = useQuery({
    queryKey: ['ledger', 'gl', account, dateFrom, dateTo],
    queryFn: () => booksApi.generalLedger({ account, date_from: dateFrom, date_to: dateTo }),
    enabled: !!account,
  })
  return (
    <div className="space-y-4">
      <select value={account} onChange={(e) => setAccount(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm min-w-[360px]">
        <option value="">Choose an account...</option>
        {sorted.map((a) => <option key={a.id} value={a.id}>{a.account_code} - {a.account_name}</option>)}
      </select>
      {!account ? null : isLoading || error || !data ? <Loading error={error} /> : (
        <div className="bg-white rounded-xl border overflow-hidden">
          <div className="px-5 py-3 border-b"><h2 className="font-semibold">{data.account.code} {data.account.name}</h2>
            <p className="text-xs text-gray-500">{formatDate(data.period.start)} to {formatDate(data.period.end)}</p></div>
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600"><tr>
              <th className="px-4 py-2 text-left">Date</th><th className="px-4 py-2 text-left">Entry</th><th className="px-4 py-2 text-left">Description</th>
              <th className="px-4 py-2 text-right">Debit</th><th className="px-4 py-2 text-right">Credit</th><th className="px-4 py-2 text-right">Balance</th></tr></thead>
            <tbody className="divide-y">
              <tr className="bg-gray-50"><td className="px-4 py-2" colSpan={5}>Opening balance</td><td className="px-4 py-2 text-right font-medium">{money(data.opening_balance)}</td></tr>
              {data.lines.map((l: any, i: number) => (
                <tr key={i}>
                  <td className="px-4 py-2">{formatDate(l.date)}</td>
                  <td className="px-4 py-2"><div>{l.entry}</div><div className="text-xs text-gray-400">{l.reference}</div></td>
                  <td className="px-4 py-2 text-gray-600">{l.description}</td>
                  <td className="px-4 py-2 text-right">{l.debit ? money(l.debit) : ''}</td>
                  <td className="px-4 py-2 text-right">{l.credit ? money(l.credit) : ''}</td>
                  <td className="px-4 py-2 text-right font-medium">{money(l.balance)}</td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-semibold"><td className="px-4 py-2" colSpan={3}>Closing balance</td>
                <td className="px-4 py-2 text-right">{money(data.total_debit)}</td><td className="px-4 py-2 text-right">{money(data.total_credit)}</td>
                <td className="px-4 py-2 text-right">{money(data.closing_balance)}</td></tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Vat({ dateFrom, dateTo }: { dateFrom: string; dateTo: string }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['ledger', 'vat', dateFrom, dateTo], queryFn: () => booksApi.vatReturn({ date_from: dateFrom, date_to: dateTo }) })
  if (isLoading || error || !data) return <Loading error={error} />
  return (
    <div className="bg-white rounded-xl border overflow-hidden max-w-xl">
      <div className="px-5 py-3 border-b"><h2 className="font-semibold">VAT return</h2>
        <p className="text-xs text-gray-500">{formatDate(data.period.start)} to {formatDate(data.period.end)} · {data.vat_rate}%</p></div>
      <table className="w-full text-sm"><tbody className="divide-y">
        <tr><td className="px-4 py-2">Output VAT charged on sales</td><td className="px-4 py-2 text-right">{money(data.output_vat)}</td></tr>
        <tr><td className="px-4 py-2">Less input VAT recoverable</td><td className="px-4 py-2 text-right">({money(data.input_vat)})</td></tr>
        <Total label="Net VAT payable to FIRS" value={data.net_vat_payable} strong />
      </tbody></table>
    </div>
  )
}

export default function StatementsPage() {
  return (
    <Suspense fallback={null}>
      <StatementsContent />
    </Suspense>
  )
}
