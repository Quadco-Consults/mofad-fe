'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Landmark, Loader2, Plus, RefreshCw, Save } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { useCan } from '@/hooks/usePermissions'
import { booksApi, BankAccount, FinanceSettings } from '@/lib/api/books'
import { formatCurrency } from '@/lib/utils'
import { OpeningBalances } from './OpeningBalances'
import { Depreciation } from './Depreciation'
import { EInvoicingReadinessPanel, NrsConnectionPanel } from './EInvoicingReadiness'

const inputClass = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm'

/** NRS state codes (resources/states). */
const NG_STATES: [string, string][] = [
  ['NG-AB', 'Abia'], ['NG-AD', 'Adamawa'], ['NG-AK', 'Akwa Ibom'], ['NG-AN', 'Anambra'], ['NG-BA', 'Bauchi'],
  ['NG-BY', 'Bayelsa'], ['NG-BE', 'Benue'], ['NG-BO', 'Borno'], ['NG-CR', 'Cross River'], ['NG-DE', 'Delta'],
  ['NG-EB', 'Ebonyi'], ['NG-ED', 'Edo'], ['NG-EK', 'Ekiti'], ['NG-EN', 'Enugu'], ['NG-FC', 'FCT Abuja'],
  ['NG-GO', 'Gombe'], ['NG-IM', 'Imo'], ['NG-JI', 'Jigawa'], ['NG-KD', 'Kaduna'], ['NG-KN', 'Kano'],
  ['NG-KT', 'Katsina'], ['NG-KE', 'Kebbi'], ['NG-KO', 'Kogi'], ['NG-KW', 'Kwara'], ['NG-LA', 'Lagos'],
  ['NG-NA', 'Nasarawa'], ['NG-NI', 'Niger'], ['NG-OG', 'Ogun'], ['NG-ON', 'Ondo'], ['NG-OS', 'Osun'],
  ['NG-OY', 'Oyo'], ['NG-PL', 'Plateau'], ['NG-RI', 'Rivers'], ['NG-SO', 'Sokoto'], ['NG-TA', 'Taraba'],
  ['NG-YO', 'Yobe'], ['NG-ZA', 'Zamfara'],
]

/**
 * Books settings (owner, 2026-12-02): the go-live date (nothing posts to the ledger before it),
 * period lock, VAT, company details on invoices, and the bank accounts.
 */
export default function BooksSettingsPage() {
  const can = useCan()
  const canEdit = can('accounts.change_financesettings')
  const confirmAction = useConfirm()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const { data: settings, isLoading } = useQuery({ queryKey: ['finance-settings'], queryFn: booksApi.settings })
  const { data: banks = [] } = useQuery({ queryKey: ['bank-accounts'], queryFn: booksApi.bankAccounts })
  const [form, setForm] = useState<Partial<FinanceSettings>>({})
  const [bankForm, setBankForm] = useState<Partial<BankAccount> | null>(null)
  const [synced, setSynced] = useState<Record<string, number> | null>(null)

  useEffect(() => {
    if (settings) setForm(settings)
  }, [settings])

  const set = (key: keyof FinanceSettings) => (value: any) => setForm((prev) => ({ ...prev, [key]: value }))

  const save = useMutation({
    mutationFn: () => booksApi.updateSettings({
      books_start_date: form.books_start_date || null,
      locked_until: form.locked_until || null,
      vat_rate: form.vat_rate,
      prices_include_vat: form.prices_include_vat,
      vat_on_outlet_sales: form.vat_on_outlet_sales,
      default_bank: form.default_bank || null,
      invoice_due_days: Number(form.invoice_due_days || 0),
      company_name: form.company_name,
      company_address: form.company_address,
      company_tin: form.company_tin,
      company_vat_number: form.company_vat_number,
      company_email: form.company_email,
      company_phone: form.company_phone,
      einvoicing_enabled: !!form.einvoicing_enabled,
      nrs_business_id: form.nrs_business_id,
      nrs_service_id: form.nrs_service_id,
      einvoicing_start_date: form.einvoicing_start_date || null,
      nrs_invoice_type_code: form.nrs_invoice_type_code,
      nrs_credit_note_type_code: form.nrs_credit_note_type_code,
      company_city: form.company_city,
      company_state_code: form.company_state_code,
      company_lga_code: form.company_lga_code,
      company_postal_zone: form.company_postal_zone,
      business_description: form.business_description,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-settings'] })
      queryClient.invalidateQueries({ queryKey: ['opening-balances'] })
      queryClient.invalidateQueries({ queryKey: ['einvoicing-readiness'] })
      addToast({ type: 'success', title: 'Saved', message: 'Finance settings updated.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not save', message: err?.message || 'Please try again.' }),
  })

  const sync = useMutation({
    mutationFn: booksApi.syncLedger,
    onSuccess: (result) => {
      setSynced(result.posted)
      queryClient.invalidateQueries()
      addToast({ type: 'success', title: 'Ledger up to date', message: 'Every event since go-live has been posted.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not post', message: err?.message || 'Please try again.' }),
  })

  const saveBank = useMutation({
    mutationFn: (bank: Partial<BankAccount>) => (bank.id ? booksApi.updateBankAccount(bank.id, bank) : booksApi.createBankAccount(bank)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] })
      queryClient.invalidateQueries({ queryKey: ['opening-balances'] })
      setBankForm(null)
      addToast({ type: 'success', title: 'Bank account saved', message: 'It has its own ledger account.' })
    },
    onError: (err: any) => addToast({ type: 'error', title: 'Could not save', message: err?.message || 'Please try again.' }),
  })

  const runSync = async () => {
    if (await confirmAction({
      title: 'Post to the ledger',
      message: 'Post every sale, lodgement, expense, payroll, goods receipt and payment since the go-live date that has no ledger entry yet? Nothing is posted twice.',
      confirmText: 'Post now',
    })) sync.mutate()
  }

  if (isLoading) {
    return <AppLayout><div className="p-10 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline" /></div></AppLayout>
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Books Settings</h1>
          <p className="text-sm text-gray-600">How the general ledger runs: when the books start, closed periods, VAT and bank accounts.</p>
        </div>

        {settings?.books_start_date && banks.length === 0 && (
          <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-900">
            The books are already running: every sale, payment, expense, payroll and asset has posted automatically since{' '}
            {settings.books_start_date}. Money banked goes to a holding account until bank accounts are added. When the
            finance office is ready, add the bank accounts, check the go-live date and post the opening balances below.
          </div>
        )}

        <section className="bg-white rounded-xl border p-5 space-y-4">
          <h2 className="font-semibold">Ledger</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Go-live date" hint="Events from this date post automatically">
              <input type="date" className={inputClass} disabled={!canEdit} value={form.books_start_date || ''} onChange={(e) => set('books_start_date')(e.target.value)} />
            </Field>
            <Field label="Books closed up to" hint="No posting on or before this date">
              <input type="date" className={inputClass} disabled={!canEdit} value={form.locked_until || ''} onChange={(e) => set('locked_until')(e.target.value)} />
            </Field>
            <Field label="Default bank" hint="Payments and lodgements without a bank use this">
              <select className={inputClass} disabled={!canEdit} value={form.default_bank ?? ''} onChange={(e) => set('default_bank')(e.target.value ? Number(e.target.value) : null)}>
                <option value="">None</option>
                {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
          </div>
        </section>

        <section className="bg-white rounded-xl border p-5 space-y-4">
          <h2 className="font-semibold">VAT and invoices</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="VAT rate (%)">
              <input type="number" step="0.01" className={inputClass} disabled={!canEdit} value={form.vat_rate ?? ''} onChange={(e) => set('vat_rate')(e.target.value)} />
            </Field>
            <Field label="Invoice due (days)" hint="Used when the customer has no payment terms">
              <input type="number" min="0" className={inputClass} disabled={!canEdit} value={form.invoice_due_days ?? 0} onChange={(e) => set('invoice_due_days')(e.target.value)} />
            </Field>
            <div className="space-y-2 pt-6 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" disabled={!canEdit} checked={!!form.prices_include_vat} onChange={(e) => set('prices_include_vat')(e.target.checked)} /> Direct-sale prices include VAT</label>
              <label className="flex items-center gap-2"><input type="checkbox" disabled={!canEdit} checked={!!form.vat_on_outlet_sales} onChange={(e) => set('vat_on_outlet_sales')(e.target.checked)} /> Lube bay and car wash prices include VAT</label>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Company name (on invoices)"><input className={inputClass} disabled={!canEdit} value={form.company_name || ''} onChange={(e) => set('company_name')(e.target.value)} /></Field>
            <Field label="Company TIN"><input className={inputClass} disabled={!canEdit} value={form.company_tin || ''} onChange={(e) => set('company_tin')(e.target.value)} /></Field>
            <Field label="Company address"><textarea rows={2} className={inputClass} disabled={!canEdit} value={form.company_address || ''} onChange={(e) => set('company_address')(e.target.value)} /></Field>
            <Field label="VAT registration number"><input className={inputClass} disabled={!canEdit} value={form.company_vat_number || ''} onChange={(e) => set('company_vat_number')(e.target.value)} /></Field>
            <Field label="Company phone (on invoices)"><input className={inputClass} disabled={!canEdit} value={form.company_phone || ''} onChange={(e) => set('company_phone')(e.target.value)} /></Field>
            <Field label="Company email (on invoices)"><input type="email" className={inputClass} disabled={!canEdit} value={form.company_email || ''} onChange={(e) => set('company_email')(e.target.value)} /></Field>
          </div>
        </section>

        <section className="bg-white rounded-xl border p-5 space-y-4">
          <div>
            <h2 className="font-semibold">NRS e-invoicing</h2>
            <p className="text-sm text-gray-600">
              Direct-sale invoices and credit notes are reported to the NRS, which validates each one and returns the QR code printed on it.
              The IRN is made from the invoice number, the NRS service ID and the date.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="NRS business ID"><input className={inputClass} disabled={!canEdit} value={form.nrs_business_id || ''} onChange={(e) => set('nrs_business_id')(e.target.value)} /></Field>
            <Field label="NRS service ID" hint="8 letters and digits. Fixed once invoices carry IRNs.">
              <input className={`${inputClass} uppercase`} maxLength={8} disabled={!canEdit} value={form.nrs_service_id || ''} onChange={(e) => set('nrs_service_id')(e.target.value)} />
            </Field>
            <div className="pt-6 text-sm">
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" disabled={!canEdit} checked={!!form.einvoicing_enabled} onChange={(e) => set('einvoicing_enabled')(e.target.checked)} />
                <span>E-invoicing is in force<span className="block text-xs text-gray-500">Invoices can then only be corrected by credit note, never voided.</span></span>
              </label>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Field label="City"><input className={inputClass} disabled={!canEdit} value={form.company_city || ''} onChange={(e) => set('company_city')(e.target.value)} /></Field>
            <Field label="State">
              <select className={inputClass} disabled={!canEdit} value={form.company_state_code || ''} onChange={(e) => set('company_state_code')(e.target.value)}>
                <option value="">Choose...</option>
                {NG_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </Field>
            <Field label="LGA code" hint="Optional, e.g. NG-FC-AMA"><input className={inputClass} disabled={!canEdit} value={form.company_lga_code || ''} onChange={(e) => set('company_lga_code')(e.target.value)} /></Field>
            <Field label="Postal code"><input className={inputClass} disabled={!canEdit} value={form.company_postal_zone || ''} onChange={(e) => set('company_postal_zone')(e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Field label="Business description"><input className={inputClass} disabled={!canEdit} value={form.business_description || ''} onChange={(e) => set('business_description')(e.target.value)} /></Field>
            <Field label="Report invoices from" hint="Invoices dated from this day go to the NRS. Defaults to the day it is switched on.">
              <input type="date" className={inputClass} disabled={!canEdit} value={form.einvoicing_start_date || ''} onChange={(e) => set('einvoicing_start_date')(e.target.value)} />
            </Field>
            <Field label="Invoice type code" hint="NRS: 381 Commercial Invoice"><input className={inputClass} maxLength={3} disabled={!canEdit} value={form.nrs_invoice_type_code || ''} onChange={(e) => set('nrs_invoice_type_code')(e.target.value)} /></Field>
            <Field label="Credit note type code" hint="NRS: 380 Credit Note"><input className={inputClass} maxLength={3} disabled={!canEdit} value={form.nrs_credit_note_type_code || ''} onChange={(e) => set('nrs_credit_note_type_code')(e.target.value)} /></Field>
          </div>
          <EInvoicingReadinessPanel />
          <NrsConnectionPanel enabled={!!settings?.einvoicing_enabled} />
        </section>

        {canEdit && (
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => save.mutate()} disabled={save.isPending}><Save className="w-4 h-4 mr-2" /> Save settings</Button>
            {can('accounts.post_journalentry') && settings?.books_start_date && (
              <Button variant="outline" onClick={runSync} disabled={sync.isPending}>
                {sync.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />} Post missing entries
              </Button>
            )}
          </div>
        )}
        {synced && (
          <div className="bg-white rounded-xl border p-4 text-sm">
            <p className="font-semibold mb-2">Posted or checked since go-live</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {Object.entries(synced).map(([k, v]) => <div key={k} className="flex justify-between bg-gray-50 rounded px-2 py-1"><span className="capitalize">{k}</span><span className="font-medium">{v}</span></div>)}
            </div>
          </div>
        )}

        <OpeningBalances />

        <Depreciation />

        <section className="bg-white rounded-xl border overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b">
            <h2 className="font-semibold flex items-center gap-2"><Landmark className="w-5 h-5" /> Bank accounts</h2>
            {can('accounts.add_bankaccount') && (
              <Button size="sm" onClick={() => setBankForm({ currency: 'NGN', is_active: true })}><Plus className="w-4 h-4 mr-1" /> Add bank account</Button>
            )}
          </div>
          {banks.length === 0 ? (
            <p className="p-5 text-sm text-gray-500">No bank accounts yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-2 text-left">Name</th>
                  <th className="px-4 py-2 text-left">Bank</th>
                  <th className="px-4 py-2 text-left">Account no.</th>
                  <th className="px-4 py-2 text-left">Ledger</th>
                  <th className="px-4 py-2 text-right">Balance</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {banks.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-2 font-medium">{b.name}{!b.is_active && <span className="ml-2 text-xs text-gray-400">inactive</span>}</td>
                    <td className="px-4 py-2">{b.bank_name}</td>
                    <td className="px-4 py-2">{b.account_number}</td>
                    <td className="px-4 py-2">
                      <a className="text-primary-700 hover:underline" href={`/finance/statements?tab=ledger&account=${b.ledger_account}`}>{b.ledger_code}</a>
                    </td>
                    <td className="px-4 py-2 text-right font-semibold">{formatCurrency(Number(b.balance || 0))}</td>
                    <td className="px-4 py-2 text-right">
                      {can('accounts.change_bankaccount') && <Button size="sm" variant="ghost" onClick={() => setBankForm(b)}>Edit</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {bankForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <h2 className="text-lg font-semibold">{bankForm.id ? 'Edit bank account' : 'Add bank account'}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {([['name', 'Name (e.g. Zenith - Operations)'], ['bank_name', 'Bank'], ['account_number', 'Account number'], ['account_name', 'Account name']] as const).map(([key, label]) => (
                <Field key={key} label={label}>
                  <input className={inputClass} value={(bankForm as any)[key] || ''} onChange={(e) => setBankForm({ ...bankForm, [key]: e.target.value })} />
                </Field>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={bankForm.is_active !== false} onChange={(e) => setBankForm({ ...bankForm, is_active: e.target.checked })} /> Active</label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setBankForm(null)}>Cancel</Button>
              <Button disabled={saveBank.isPending || !bankForm.name || !bankForm.bank_name || !bankForm.account_number} onClick={() => saveBank.mutate(bankForm)}>Save</Button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="block text-gray-700 font-medium mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-gray-500 mt-1">{hint}</span>}
    </label>
  )
}
