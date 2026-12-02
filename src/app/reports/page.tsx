'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  BarChart3,
  Building2,
  Calculator,
  ChevronLeft,
  DollarSign,
  Download,
  FileText,
  Loader2,
  Package,
  PieChart,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { StatValue, StatHint } from '@/components/ui/StatValue'
import apiClient from '@/lib/apiClient'
import { financeApi, PERIOD_OPTIONS } from '@/lib/api/finance'
import { formatCurrency, formatDate, formatNumber } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Report catalogue
// ---------------------------------------------------------------------------

type Category = 'financial' | 'inventory' | 'sales' | 'customer'

interface ReportDef {
  id: string
  name: string
  description: string
  icon: any
  category: Category
  /** Path under /reports/ ; the 'custom' report posts to /reports/custom-report/ instead. */
  endpoint: string
}

const STANDARD_REPORTS: ReportDef[] = [
  {
    id: 'expense-report',
    name: 'Expense Report',
    description: 'Head-office expenses against gross margin by location (consolidated P&L)',
    icon: Calculator,
    category: 'financial',
    endpoint: 'financial-dashboard',
  },
  {
    id: 'profit-loss',
    name: 'Profit & Loss Statement',
    description: 'Revenue, operating expenses and net profit with a monthly breakdown',
    icon: TrendingUp,
    category: 'financial',
    endpoint: 'profit-loss',
  },
  {
    id: 'stock-report',
    name: 'Stock Report',
    description: 'Current stock value by warehouse and category, plus slow-moving items',
    icon: Package,
    category: 'inventory',
    endpoint: 'inventory-analytics',
  },
  {
    id: 'debtors-list',
    name: 'Debtors List',
    description: 'Customers owing money, with receivable aging',
    icon: Users,
    category: 'customer',
    endpoint: 'ar-aging',
  },
  {
    id: 'cash-flow',
    name: 'Cash Flow Statement',
    description: 'Cash inflows and outflows from recorded payments, month by month',
    icon: DollarSign,
    category: 'financial',
    endpoint: 'cash-flow',
  },
  {
    id: 'sales-summary',
    name: 'Sales Summary',
    description: 'Revenue by sales channel and product category',
    icon: ShoppingCart,
    category: 'sales',
    endpoint: 'sales-by-type',
  },
]

const CUSTOM_REPORTS: ReportDef[] = [
  {
    id: 'sales-by-lubebay',
    name: 'Sales by Lube Bay',
    description: 'Confirmed sales per lube bay, split into services and lubricant sales',
    icon: Building2,
    category: 'sales',
    endpoint: 'sales-by-lubebay',
  },
  {
    id: 'sales-by-type',
    name: 'Sales by Type',
    description: 'Sales breakdown by channel and product category',
    icon: PieChart,
    category: 'sales',
    endpoint: 'sales-by-type',
  },
  {
    id: 'direct-sales',
    name: 'Direct Sales Report',
    description: 'Customer sales from approved PRFs: top customers, categories and trend',
    icon: Target,
    category: 'sales',
    endpoint: 'direct-sales',
  },
  {
    id: 'custom',
    name: 'Custom Report',
    description: 'Raw sales-order or inventory rows for the selected period',
    icon: Settings,
    category: 'sales',
    endpoint: 'custom-report',
  },
]

const ALL_REPORTS = [...STANDARD_REPORTS, ...CUSTOM_REPORTS]

const CATEGORY_ICON: Record<Category, any> = {
  financial: DollarSign,
  inventory: Package,
  sales: ShoppingCart,
  customer: Users,
}

// ---------------------------------------------------------------------------
// Generic report building blocks
// ---------------------------------------------------------------------------

type CellFormat = 'money' | 'number' | 'percent' | 'text' | 'date' | 'days'

interface Column {
  key: string
  label: string
  format?: CellFormat
}

interface TableSpec {
  title: string
  columns: Column[]
  rows: Record<string, any>[]
  empty?: string
}

interface KpiSpec {
  label: string
  value: number | null | undefined
  format?: 'currency' | 'number' | 'percent' | 'days'
  sub?: string
}

interface BuiltReport {
  kpis: KpiSpec[]
  tables: TableSpec[]
}

const num = (v: any): number => Number(v) || 0

const titleCase = (s: string) =>
  String(s || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())

function formatCell(value: any, format: CellFormat = 'text'): string {
  if (value === null || value === undefined || value === '') return '-'
  switch (format) {
    case 'money':
      return formatCurrency(num(value))
    case 'number':
      return formatNumber(num(value))
    case 'percent':
      return `${num(value).toFixed(1)}%`
    case 'days':
      return `${formatNumber(num(value))} days`
    case 'date': {
      const d = new Date(value)
      return isNaN(d.getTime()) ? String(value) : formatDate(d)
    }
    default:
      return typeof value === 'object' ? JSON.stringify(value) : String(value)
  }
}

function downloadCsv(filename: string, table: TableSpec) {
  const escape = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const header = table.columns.map((c) => escape(c.label)).join(',')
  const lines = table.rows.map((row) =>
    table.columns
      .map((c) => {
        const v = row[c.key]
        if (v === null || v === undefined) return ''
        // Keep numbers raw so spreadsheets can sum them.
        if (c.format === 'money' || c.format === 'number' || c.format === 'percent' || c.format === 'days') {
          return String(num(v))
        }
        return escape(formatCell(v, c.format))
      })
      .join(','),
  )
  const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function KpiCard({ kpi }: { kpi: KpiSpec }) {
  const hasValue = kpi.value !== null && kpi.value !== undefined
  const isStat = kpi.format === undefined || kpi.format === 'currency' || kpi.format === 'number'
  return (
    <div className="bg-white p-4 sm:p-6 rounded-lg border border-gray-200 min-w-0">
      <p className="text-sm font-medium text-gray-600 flex items-center gap-1">
        {kpi.label}
        {isStat && hasValue && <StatHint />}
      </p>
      <p className="text-xl sm:text-2xl font-bold text-gray-900 mt-1 break-words">
        {!hasValue ? (
          '—'
        ) : isStat ? (
          <StatValue value={num(kpi.value)} format={kpi.format === 'number' ? 'number' : 'currency'} />
        ) : kpi.format === 'percent' ? (
          `${num(kpi.value).toFixed(1)}%`
        ) : (
          `${num(kpi.value).toFixed(0)} days`
        )}
      </p>
      {kpi.sub && <p className="text-xs text-gray-500 mt-1">{kpi.sub}</p>}
    </div>
  )
}

function DataTable({ table }: { table: TableSpec }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-gray-200">
        <h3 className="text-lg font-semibold text-gray-900">{table.title}</h3>
      </div>
      {table.rows.length === 0 ? (
        <div className="p-8 text-center text-gray-500">
          <FileText className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          {table.empty || 'No data for this period.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                {table.columns.map((c) => (
                  <th
                    key={c.key}
                    className={`px-4 sm:px-6 py-3 text-sm font-medium text-gray-700 whitespace-nowrap ${
                      c.format && c.format !== 'text' && c.format !== 'date' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {table.rows.map((row, i) => (
                <tr key={i} className="hover:bg-gray-50">
                  {table.columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 sm:px-6 py-3 text-sm text-gray-900 whitespace-nowrap ${
                        c.format && c.format !== 'text' && c.format !== 'date' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {formatCell(row[c.key], c.format)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Per-report builders: map each endpoint's response to KPIs and tables.
// The first table is the report's main table (used for CSV export).
// ---------------------------------------------------------------------------

function buildExpenseReport(d: any): BuiltReport {
  const totals = d.gross_margin_totals || {}
  const expenses = Object.entries(d.head_office_expenses || {}).map(([category, amount]) => ({
    category,
    amount: num(amount),
  }))
  return {
    kpis: [
      { label: 'Gross Margin', value: totals.total },
      { label: 'Total Expenses', value: d.total_expenses },
      { label: 'Net Profit', value: d.net_profit },
      { label: 'Profit Margin', value: d.profit_margin, format: 'percent' },
    ],
    tables: [
      {
        title: 'Head Office Expenses',
        columns: [
          { key: 'category', label: 'Expense category' },
          { key: 'amount', label: 'Amount', format: 'money' },
        ],
        rows: expenses,
        empty: 'No paid expenses in this period.',
      },
      {
        title: 'Gross Margin by Location',
        columns: [
          { key: 'location', label: 'Location' },
          { key: 'station_margin', label: 'Stations', format: 'money' },
          { key: 'lubebay_margin', label: 'Lube bays', format: 'money' },
          { key: 'direct_sales_margin', label: 'Direct sales', format: 'money' },
          { key: 'total_margin', label: 'Total', format: 'money' },
        ],
        rows: d.gross_margin_by_location || [],
        empty: 'No sales recorded against any location in this period.',
      },
    ],
  }
}

function buildProfitLoss(d: any): BuiltReport {
  const revenue = d.revenue || {}
  const opex = d.operating_expenses || {}
  const statement = [
    { line: 'Direct sales (customer PRFs)', amount: revenue.direct_sales ?? revenue.substore_sales },
    { line: 'Lube bay lubricants & filters', amount: revenue.lubebay_products },
    { line: 'Lube bay services', amount: revenue.lubebay_services },
    { line: 'Car wash', amount: revenue.car_wash },
    { line: 'Total revenue', amount: revenue.total },
    { line: 'Cost of goods sold', amount: d.cost_of_goods_sold },
    { line: 'Gross profit', amount: d.gross_profit },
    { line: 'Salaries', amount: opex.salaries },
    { line: 'Rent & service charge', amount: opex.rent },
    { line: 'Utilities', amount: opex.utilities },
    { line: 'Marketing', amount: opex.marketing },
    { line: 'Other operating expenses', amount: opex.other },
    { line: 'Lube bay expenses (incl. bay staff)', amount: opex.lubebay },
    { line: 'Car wash expenses (incl. car wash staff)', amount: opex.car_wash },
    { line: 'Fleet fuel', amount: opex.fleet_fuel },
    { line: 'Trip expenses', amount: opex.fleet_trips },
    { line: 'Vehicle & equipment maintenance', amount: opex.maintenance },
    { line: 'Total operating expenses', amount: opex.total },
    { line: 'Operating income', amount: d.operating_income },
    { line: 'Other expenses', amount: d.other_expenses },
    { line: 'Net profit', amount: d.net_profit },
  ]
  return {
    kpis: [
      { label: 'Revenue', value: revenue.total },
      { label: 'Gross Profit', value: d.gross_profit },
      { label: 'Operating Expenses', value: opex.total },
      { label: 'Net Profit', value: d.net_profit, sub: `${num(d.profit_margin).toFixed(1)}% margin` },
    ],
    tables: [
      {
        title: 'Monthly Breakdown',
        columns: [
          { key: 'month', label: 'Month' },
          { key: 'revenue', label: 'Revenue', format: 'money' },
          { key: 'expenses', label: 'Expenses', format: 'money' },
          { key: 'profit', label: 'Profit', format: 'money' },
        ],
        rows: d.monthly_breakdown || [],
      },
      {
        title: 'Statement',
        columns: [
          { key: 'line', label: 'Line' },
          { key: 'amount', label: 'Amount', format: 'money' },
        ],
        rows: statement,
      },
    ],
  }
}

function buildStock(d: any): BuiltReport {
  const o = d.overview || {}
  return {
    kpis: [
      { label: 'Stock Value', value: o.total_value },
      { label: 'Products', value: o.total_products, format: 'number' },
      { label: 'Total Quantity', value: o.total_quantity, format: 'number' },
      { label: 'Low Stock Lines', value: o.low_stock_items, format: 'number', sub: `${num(o.out_of_stock)} out of stock` },
    ],
    tables: [
      {
        title: 'Stock by Warehouse',
        columns: [
          { key: 'warehouse__name', label: 'Warehouse' },
          { key: 'warehouse__warehouse_type', label: 'Type' },
          { key: 'total_products', label: 'Products', format: 'number' },
          { key: 'total_quantity', label: 'Quantity', format: 'number' },
          { key: 'total_value', label: 'Value', format: 'money' },
        ],
        rows: d.warehouse_breakdown || [],
        empty: 'No stock held in any warehouse.',
      },
      {
        title: 'Stock by Category',
        columns: [
          { key: 'product__category', label: 'Category' },
          { key: 'product_count', label: 'Products', format: 'number' },
          { key: 'total_quantity', label: 'Quantity', format: 'number' },
          { key: 'total_value', label: 'Value', format: 'money' },
        ],
        rows: d.category_breakdown || [],
      },
      {
        title: 'Slow-Moving Stock (no issue in 90 days)',
        columns: [
          { key: 'product__name', label: 'Product' },
          { key: 'product__code', label: 'Code' },
          { key: 'quantity_on_hand', label: 'On hand', format: 'number' },
          { key: 'value', label: 'Value', format: 'money' },
          { key: 'last_issued', label: 'Last issued', format: 'date' },
        ],
        rows: d.slow_moving_inventory || [],
        empty: 'No slow-moving stock.',
      },
    ],
  }
}

function buildDebtors(d: any): BuiltReport {
  const buckets: any[] = d.buckets || []
  return {
    kpis: [
      { label: 'Total Outstanding', value: d.total_outstanding, sub: `${num(d.customer_count)} debtors` },
      { label: 'Older than 30 days', value: d.overdue_over_30 },
      { label: 'Collected (last 30 days)', value: d.collected_last_30_days },
      { label: 'Days Sales Outstanding', value: d.dso_days, format: 'days' },
    ],
    tables: [
      {
        title: 'Debtors',
        columns: [
          { key: 'name', label: 'Customer' },
          { key: 'customer_code', label: 'Code' },
          { key: 'outstanding', label: 'Outstanding', format: 'money' },
          { key: 'credit_limit', label: 'Credit limit', format: 'money' },
          { key: 'oldest_days', label: 'Oldest', format: 'days' },
          { key: 'b0_30', label: '0-30 days', format: 'money' },
          { key: 'b31_60', label: '31-60 days', format: 'money' },
          { key: 'b61_90', label: '61-90 days', format: 'money' },
          { key: 'bover_90', label: 'Over 90 days', format: 'money' },
        ],
        rows: (d.customers || []).map((c: any) => ({
          ...c,
          b0_30: c.buckets?.['0_30'],
          b31_60: c.buckets?.['31_60'],
          b61_90: c.buckets?.['61_90'],
          bover_90: c.buckets?.over_90,
        })),
        empty: 'No customer currently owes money.',
      },
      {
        title: 'Aging Summary',
        columns: [
          { key: 'label', label: 'Age' },
          { key: 'count', label: 'Items', format: 'number' },
          { key: 'amount', label: 'Amount', format: 'money' },
        ],
        rows: buckets,
      },
    ],
  }
}

function buildCashFlow(d: any): BuiltReport {
  return {
    kpis: [
      { label: 'Cash Inflows', value: d.cash_inflows?.total, sub: `${num(d.cash_inflows?.count)} payments received` },
      { label: 'Cash Outflows', value: d.cash_outflows?.total, sub: `${num(d.cash_outflows?.count)} payments made` },
      { label: 'Net Cash Flow', value: d.net_cash_flow },
      { label: 'Cash & Bank Balance', value: d.cash_balance, sub: `${num(d.cash_account_count)} cash/bank accounts` },
    ],
    tables: [
      {
        title: 'Monthly Cash Flow',
        columns: [
          { key: 'month', label: 'Month' },
          { key: 'inflow', label: 'Inflow', format: 'money' },
          { key: 'outflow', label: 'Outflow', format: 'money' },
          { key: 'net', label: 'Net', format: 'money' },
        ],
        rows: d.monthly || [],
        empty: 'No payments recorded in this period.',
      },
      {
        title: 'By Purpose',
        columns: [
          { key: 'payment_type_label', label: 'Direction' },
          { key: 'reference_label', label: 'Purpose' },
          { key: 'count', label: 'Payments', format: 'number' },
          { key: 'total', label: 'Amount', format: 'money' },
        ],
        rows: (d.by_reference || []).map((r: any) => ({
          ...r,
          payment_type_label: r.payment_type === 'incoming' ? 'In' : 'Out',
          reference_label: titleCase(r.reference_type),
        })),
      },
    ],
  }
}

const CHANNEL_COLUMNS: Column[] = [
  { key: 'direct_sales', label: 'Direct sales', format: 'money' },
  { key: 'substore_sales', label: 'Substores', format: 'money' },
  { key: 'lubebay_services', label: 'Lube bay services', format: 'money' },
  { key: 'lubebay_lubricants', label: 'Lube bay lubricants', format: 'money' },
  { key: 'car_wash', label: 'Car wash', format: 'money' },
]

function buildSalesByType(d: any): BuiltReport {
  const s = d.summary || {}
  const channels: any[] = d.channels || []
  const top = [...channels].sort((a, b) => num(b.total) - num(a.total))[0]
  return {
    kpis: [
      { label: 'Total Sales', value: s.total_sales },
      { label: 'Active Channels', value: s.channel_count, format: 'number' },
      { label: 'Largest Channel', value: top && num(top.total) ? top.total : null, sub: top && num(top.total) ? top.label : undefined },
    ],
    tables: [
      {
        title: 'Sales by Channel',
        columns: [
          { key: 'label', label: 'Channel' },
          { key: 'count', label: 'Transactions', format: 'number' },
          { key: 'total', label: 'Sales', format: 'money' },
          { key: 'share', label: 'Share', format: 'percent' },
        ],
        rows: channels,
      },
      {
        title: 'Sales by Product Category',
        columns: [
          { key: 'category_label', label: 'Category' },
          { key: 'quantity', label: 'Quantity', format: 'number' },
          { key: 'total', label: 'Value', format: 'money' },
        ],
        rows: (d.by_category || []).map((c: any) => ({ ...c, category_label: titleCase(c.category) })),
        empty: 'No product lines in this period.',
      },
      {
        title: 'Monthly Sales by Channel',
        columns: [{ key: 'month', label: 'Month' }, ...CHANNEL_COLUMNS],
        rows: d.monthly || [],
      },
    ],
  }
}

function buildSalesByLubebay(d: any): BuiltReport {
  const s = d.summary || {}
  return {
    kpis: [
      { label: 'Total Sales', value: s.total_sales, sub: `${num(s.lubebay_count)} lube bays` },
      { label: 'Services', value: s.services },
      { label: 'Lubricant Sales', value: s.lubricant_sales },
      { label: 'Transactions', value: s.transactions, format: 'number' },
    ],
    tables: [
      {
        title: 'Sales by Lube Bay',
        columns: [
          { key: 'lubebay', label: 'Lube bay' },
          { key: 'code', label: 'Code' },
          { key: 'services', label: 'Services', format: 'money' },
          { key: 'lubricant_sales', label: 'Lubricants', format: 'money' },
          { key: 'total', label: 'Total', format: 'money' },
          { key: 'transactions', label: 'Transactions', format: 'number' },
          { key: 'average_sale', label: 'Average sale', format: 'money' },
          { key: 'share', label: 'Share', format: 'percent' },
        ],
        rows: d.lubebays || [],
        empty: 'No confirmed lube bay sales in this period.',
      },
      {
        title: 'Monthly Trend',
        columns: [
          { key: 'month', label: 'Month' },
          { key: 'count', label: 'Transactions', format: 'number' },
          { key: 'total', label: 'Sales', format: 'money' },
        ],
        rows: d.monthly || [],
      },
    ],
  }
}

function buildDirectSales(d: any): BuiltReport {
  const s = d.summary || {}
  return {
    kpis: [
      { label: 'Total Sales', value: s.total_sales, sub: `${num(s.order_count)} PRFs` },
      { label: 'Average Order', value: s.average_order },
      { label: 'Payment Confirmed', value: s.payment_confirmed },
      { label: 'Awaiting Payment', value: s.awaiting_payment, sub: `${num(s.customer_count)} customers` },
    ],
    tables: [
      {
        title: 'Top Customers',
        columns: [
          { key: 'customer', label: 'Customer' },
          { key: 'category_label', label: 'Category' },
          { key: 'orders', label: 'PRFs', format: 'number' },
          { key: 'total', label: 'Sales', format: 'money' },
        ],
        rows: (d.top_customers || []).map((c: any) => ({ ...c, category_label: c.category ? titleCase(c.category) : '-' })),
        empty: 'No approved customer PRFs in this period.',
      },
      {
        title: 'By Customer Category',
        columns: [
          { key: 'category_label', label: 'Category' },
          { key: 'customers', label: 'Customers', format: 'number' },
          { key: 'orders', label: 'PRFs', format: 'number' },
          { key: 'total', label: 'Sales', format: 'money' },
        ],
        rows: (d.by_category || []).map((c: any) => ({ ...c, category_label: titleCase(c.category) })),
      },
      {
        title: 'By PRF Status',
        columns: [
          { key: 'status_label', label: 'Status' },
          { key: 'count', label: 'PRFs', format: 'number' },
          { key: 'total', label: 'Value', format: 'money' },
        ],
        rows: (d.by_status || []).map((r: any) => ({ ...r, status_label: titleCase(r.status) })),
      },
      {
        title: 'Monthly Trend',
        columns: [
          { key: 'month', label: 'Month' },
          { key: 'count', label: 'PRFs', format: 'number' },
          { key: 'total', label: 'Sales', format: 'money' },
        ],
        rows: d.monthly || [],
      },
    ],
  }
}

const MONEY_KEYS = /(amount|value|cost|price|total)/i
const QTY_KEYS = /(quantity|qty|count)/i

function buildCustom(d: any, customType: 'sales' | 'inventory'): BuiltReport {
  const rows: Record<string, any>[] = Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : []
  const keys = rows.length ? Object.keys(rows[0]) : []
  const columns: Column[] = keys
    .filter((k) => k !== 'id')
    .map((k) => ({
      key: k,
      label: titleCase(k.replace(/__/g, ' ')),
      format: MONEY_KEYS.test(k) ? 'money' : QTY_KEYS.test(k) ? 'number' : /date/i.test(k) ? 'date' : 'text',
    }))
  const totalKey = customType === 'sales' ? 'total_amount' : 'total_value'
  return {
    kpis: [
      { label: 'Rows', value: rows.length, format: 'number' },
      { label: customType === 'sales' ? 'Total Order Value' : 'Total Stock Value', value: rows.reduce((t, r) => t + num(r[totalKey]), 0) },
    ],
    tables: [
      {
        title: customType === 'sales' ? 'Sales Orders' : 'Inventory Lines',
        columns,
        rows,
        empty: customType === 'sales' ? 'No sales orders in this period.' : 'No inventory lines.',
      },
    ],
  }
}

function buildReport(id: string, data: any, customType: 'sales' | 'inventory'): BuiltReport {
  switch (id) {
    case 'expense-report':
      return buildExpenseReport(data)
    case 'profit-loss':
      return buildProfitLoss(data)
    case 'stock-report':
      return buildStock(data)
    case 'debtors-list':
      return buildDebtors(data)
    case 'cash-flow':
      return buildCashFlow(data)
    case 'sales-summary':
    case 'sales-by-type':
      return buildSalesByType(data)
    case 'sales-by-lubebay':
      return buildSalesByLubebay(data)
    case 'direct-sales':
      return buildDirectSales(data)
    case 'custom':
      return buildCustom(data, customType)
    default:
      return { kpis: [], tables: [] }
  }
}

/** Describe the period a response covers, from whichever shape the endpoint returns. */
function describeRange(data: any): string | null {
  if (!data || Array.isArray(data)) return null
  if (data.as_of) return `As of ${formatDate(data.as_of)}`
  const range = data.date_range || (typeof data.period === 'object' ? data.period : null)
  if (range?.start && range?.end) return `${formatDate(range.start)} – ${formatDate(range.end)}`
  return null
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

function ReportsPage() {
  const [activeView, setActiveView] = useState<'dashboard' | 'standard' | 'custom' | 'view'>('dashboard')
  const [selectedReport, setSelectedReport] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [period, setPeriod] = useState<string>('ytd')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [customType, setCustomType] = useState<'sales' | 'inventory'>('sales')
  const [showCustomModal, setShowCustomModal] = useState(false)

  const customRange = Boolean(startDate && endDate)
  const rangeParams = useMemo(
    () => (customRange ? { period, start_date: startDate, end_date: endDate } : { period }),
    [customRange, period, startDate, endDate],
  )

  // Quick stats
  const revenueQuery = useQuery({
    queryKey: ['reports', 'quick', 'profit-loss'],
    queryFn: () => financeApi.profitLoss({ period: 'ytd' }),
  })
  const debtorsQuery = useQuery({
    queryKey: ['reports', 'quick', 'ar-aging'],
    queryFn: () => financeApi.arAging(),
  })
  const stockQuery = useQuery({
    queryKey: ['reports', 'quick', 'inventory-analytics'],
    queryFn: () => financeApi.report('inventory-analytics'),
  })

  const reportDef = ALL_REPORTS.find((r) => r.id === selectedReport) || null

  const reportQuery = useQuery({
    queryKey: ['reports', 'view', selectedReport, rangeParams, selectedReport === 'custom' ? customType : null],
    enabled: activeView === 'view' && !!reportDef,
    queryFn: () => {
      if (!reportDef) return null
      if (reportDef.id === 'custom') {
        return apiClient.post('/reports/custom-report/', {
          report_config: {
            type: customType,
            period,
            filters: customRange ? { start_date: startDate, end_date: endDate } : {},
          },
        })
      }
      return financeApi.report(reportDef.endpoint, rangeParams)
    },
  })

  const built = useMemo(
    () => (reportQuery.data && selectedReport ? buildReport(selectedReport, reportQuery.data, customType) : null),
    [reportQuery.data, selectedReport, customType],
  )

  const openReport = (id: string) => {
    setSelectedReport(id)
    setActiveView('view')
  }

  const refreshQuickStats = () => {
    revenueQuery.refetch()
    debtorsQuery.refetch()
    stockQuery.refetch()
  }

  const matchesSearch = (r: ReportDef) =>
    !searchTerm ||
    r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.description.toLowerCase().includes(searchTerm.toLowerCase())

  // -------------------------------------------------------------------------

  const renderPeriodControls = () => (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Period</label>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          disabled={customRange}
          className="w-full sm:w-auto px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500 disabled:bg-gray-100"
        >
          {PERIOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">From</label>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="w-full sm:w-auto px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">To</label>
        <input
          type="date"
          value={endDate}
          min={startDate || undefined}
          onChange={(e) => setEndDate(e.target.value)}
          className="w-full sm:w-auto px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
        />
      </div>
      {(startDate || endDate) && (
        <button
          onClick={() => {
            setStartDate('')
            setEndDate('')
          }}
          className="px-3 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
        >
          Clear dates
        </button>
      )}
      {(startDate || endDate) && !customRange && (
        <p className="text-xs text-amber-600 sm:self-center">Set both dates to use a custom range.</p>
      )}
    </div>
  )

  const QuickStat = ({
    title,
    gradient,
    icon: Icon,
    query,
    value,
    sub,
  }: {
    title: string
    gradient: string
    icon: any
    query: { isLoading: boolean; error: unknown }
    value: number | undefined
    sub?: string
  }) => (
    <div className={`bg-gradient-to-r ${gradient} text-white p-6 rounded-lg min-w-0`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-white/80 flex items-center gap-1">
            {title} <StatHint className="text-white/70 hover:text-white" />
          </p>
          {query.isLoading ? (
            <div className="h-8 w-28 bg-white/30 rounded animate-pulse my-1" />
          ) : query.error ? (
            <p className="text-sm font-medium mt-1">
              {(query.error as any)?.message || 'Failed to load'}
            </p>
          ) : (
            <p className="text-2xl font-bold">
              <StatValue value={value ?? 0} />
            </p>
          )}
          {sub && !query.isLoading && !query.error && <p className="text-sm text-white/80">{sub}</p>}
        </div>
        <Icon className="h-8 w-8 text-white/70 flex-shrink-0" />
      </div>
    </div>
  )

  const ReportCard = ({ report }: { report: ReportDef }) => {
    const Icon = report.icon
    const CategoryIcon = CATEGORY_ICON[report.category]
    const isCustom = report.id === 'custom'
    return (
      <div className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-lg transition-shadow flex flex-col">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 bg-orange-100 rounded-lg">
            <Icon className="h-6 w-6 text-orange-600" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-gray-900">{report.name}</h3>
            <div className="flex items-center gap-2 mt-1">
              <CategoryIcon className="h-3 w-3 text-gray-400" />
              <span className="text-xs text-gray-500 capitalize">{report.category}</span>
            </div>
          </div>
        </div>
        <p className="text-sm text-gray-600 mb-4 flex-1">{report.description}</p>
        <button
          onClick={() => (isCustom ? setShowCustomModal(true) : openReport(report.id))}
          className="w-full bg-orange-600 text-white px-4 py-2 rounded-lg hover:bg-orange-700 transition-colors"
        >
          <BarChart3 className="h-4 w-4 inline mr-2" />
          {isCustom ? 'Build Report' : 'Generate Report'}
        </button>
      </div>
    )
  }

  const renderReportGrid = (reports: ReportDef[]) => {
    const visible = reports.filter(matchesSearch)
    if (visible.length === 0) {
      return <p className="text-gray-500 text-sm">No reports match &quot;{searchTerm}&quot;.</p>
    }
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visible.map((r) => (
          <ReportCard key={r.id} report={r} />
        ))}
      </div>
    )
  }

  const renderDashboard = () => {
    const revenue = revenueQuery.data
    const debtors = debtorsQuery.data
    const stock: any = stockQuery.data
    return (
      <div className="space-y-8">
        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <QuickStat
            title="Total Revenue"
            gradient="from-green-500 to-green-600"
            icon={TrendingUp}
            query={revenueQuery}
            value={revenue?.revenue?.total}
            sub="Year to date"
          />
          <QuickStat
            title="Outstanding Debts"
            gradient="from-yellow-500 to-yellow-600"
            icon={AlertCircle}
            query={debtorsQuery}
            value={debtors?.total_outstanding}
            sub={debtors ? `${formatNumber(debtors.customer_count)} debtors` : undefined}
          />
          <QuickStat
            title="Stock Value"
            gradient="from-purple-500 to-purple-600"
            icon={Package}
            query={stockQuery}
            value={num(stock?.overview?.total_value)}
            sub={stock ? `${formatNumber(num(stock?.overview?.total_products))} products` : undefined}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900">Standard Reports</h2>
            <button onClick={() => setActiveView('standard')} className="text-orange-600 hover:text-orange-700 font-medium">
              View All
            </button>
          </div>
          {renderReportGrid(STANDARD_REPORTS)}
        </div>

        <div>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900">Custom Reports</h2>
            <button onClick={() => setActiveView('custom')} className="text-orange-600 hover:text-orange-700 font-medium">
              View All
            </button>
          </div>
          {renderReportGrid(CUSTOM_REPORTS)}
        </div>
      </div>
    )
  }

  const renderListView = (reports: ReportDef[]) => (
    <div className="space-y-6">
      <button
        onClick={() => setActiveView('dashboard')}
        className="flex items-center gap-2 text-gray-600 hover:text-gray-800"
      >
        <ChevronLeft className="h-4 w-4" />
        Back to Dashboard
      </button>
      <div className="bg-white border border-gray-200 rounded-lg p-4">{renderPeriodControls()}</div>
      {renderReportGrid(reports)}
    </div>
  )

  const renderReportViewer = () => {
    if (!reportDef) return null
    const range = describeRange(reportQuery.data)
    const mainTable = built?.tables[0]
    const errorMessage = (reportQuery.error as any)?.message || 'Failed to generate report.'

    return (
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <button
              onClick={() => setActiveView('dashboard')}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-800 mt-1 flex-shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
            <div className="min-w-0">
              <h2 className="text-2xl font-bold text-gray-900">{reportDef.name}</h2>
              <p className="text-gray-600">{reportDef.description}</p>
              {range && <p className="text-sm text-gray-500 mt-1">{range}</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => reportQuery.refetch()}
              disabled={reportQuery.isFetching}
              className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${reportQuery.isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => mainTable && downloadCsv(`${reportDef.id}-${new Date().toISOString().slice(0, 10)}.csv`, mainTable)}
              disabled={!mainTable || mainTable.rows.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-4">
          {renderPeriodControls()}
          {reportDef.id === 'stock-report' && (
            <p className="text-xs text-gray-500 mt-2">Stock figures are a current snapshot; the period only affects turnover.</p>
          )}
          {reportDef.id === 'debtors-list' && (
            <p className="text-xs text-gray-500 mt-2">
              Debtors are current balances; amounts are aged by PRF date (no due dates are recorded).
            </p>
          )}
          {reportDef.id === 'custom' && (
            <div className="mt-3 flex items-center gap-3">
              <label className="text-sm text-gray-600">Data</label>
              <select
                value={customType}
                onChange={(e) => setCustomType(e.target.value as 'sales' | 'inventory')}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
              >
                <option value="sales">Sales orders</option>
                <option value="inventory">Inventory lines</option>
              </select>
            </div>
          )}
        </div>

        {reportQuery.isLoading ? (
          <div className="bg-white border border-gray-200 rounded-lg p-12 text-center text-gray-500">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3 text-orange-600" />
            Generating report…
          </div>
        ) : reportQuery.error ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-8 w-8 text-red-600 flex-shrink-0" />
              <div>
                <h3 className="text-lg font-semibold text-red-900">Could not generate this report</h3>
                <p className="text-red-700">{errorMessage}</p>
                <button
                  onClick={() => reportQuery.refetch()}
                  className="mt-4 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
                >
                  Try Again
                </button>
              </div>
            </div>
          </div>
        ) : built ? (
          <div className="space-y-6">
            {built.kpis.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {built.kpis.map((kpi) => (
                  <KpiCard key={kpi.label} kpi={kpi} />
                ))}
              </div>
            )}
            {built.tables.map((table) => (
              <DataTable key={table.title} table={table} />
            ))}
          </div>
        ) : null}
      </div>
    )
  }

  const renderCustomModal = () => {
    if (!showCustomModal) return null
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <h2 className="text-xl font-bold text-gray-900">Custom Report</h2>
            <button
              onClick={() => setShowCustomModal(false)}
              className="p-2 hover:bg-gray-100 rounded-lg"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Data</label>
              <select
                value={customType}
                onChange={(e) => setCustomType(e.target.value as 'sales' | 'inventory')}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
              >
                <option value="sales">Sales orders in the period</option>
                <option value="inventory">Current inventory lines</option>
              </select>
            </div>
            {renderPeriodControls()}
          </div>
          <div className="flex justify-end gap-3 p-6 border-t border-gray-200">
            <button
              onClick={() => setShowCustomModal(false)}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                setShowCustomModal(false)
                openReport('custom')
              }}
              className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-lg hover:from-orange-600 hover:to-amber-600 flex items-center gap-2"
            >
              <BarChart3 className="w-4 h-4" />
              Generate Report
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-6">
        {activeView === 'dashboard' && (
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Business Reports</h1>
              <p className="text-gray-600 mt-1">Generate and export reports from live data</p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search reports..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 w-full sm:w-64 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                />
              </div>
              <button
                onClick={refreshQuickStats}
                className="flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </button>
            </div>
          </div>
        )}

        {activeView === 'dashboard' && (
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-sm text-gray-600 mb-3">Reports below use this period:</p>
            {renderPeriodControls()}
          </div>
        )}

        {activeView !== 'dashboard' && activeView !== 'view' && (
          <div className="border-b border-gray-200 overflow-x-auto">
            <nav className="flex space-x-8">
              {(
                [
                  ['dashboard', 'Dashboard'],
                  ['standard', 'Standard Reports'],
                  ['custom', 'Custom Reports'],
                ] as const
              ).map(([view, label]) => (
                <button
                  key={view}
                  onClick={() => setActiveView(view)}
                  className={`py-4 px-1 border-b-2 font-medium whitespace-nowrap transition-colors ${
                    activeView === view
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>
        )}

        {activeView === 'dashboard' && renderDashboard()}
        {activeView === 'standard' && renderListView(STANDARD_REPORTS)}
        {activeView === 'custom' && renderListView(CUSTOM_REPORTS)}
        {activeView === 'view' && renderReportViewer()}

        {renderCustomModal()}
      </div>
    </AppLayout>
  )
}

export default ReportsPage
