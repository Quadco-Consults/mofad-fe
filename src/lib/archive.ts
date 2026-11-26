/**
 * Archive sections: the pre-2026 history, read-only.
 *
 * The system starts from the 2026 data. History that existed before that cut is flagged archived on
 * the backend; every list endpoint below returns it with `?archived=true` and refuses changes to it.
 */

export type ArchiveFormat = 'money' | 'number' | 'date' | 'datetime' | 'status' | 'text'

export interface ArchiveColumn {
  key: string
  label: string
  format?: ArchiveFormat
  /** Alternative keys tried in order when `key` is empty. */
  fallback?: string[]
  align?: 'left' | 'right'
}

export interface ArchiveTab {
  key: string
  label: string
  /** List endpoint, e.g. "/prfs/". Detail is `${endpoint}${id}/`. */
  endpoint: string
  columns: ArchiveColumn[]
  searchPlaceholder: string
}

export interface ArchiveSection {
  key: string
  title: string
  description: string
  /** Where the live (2026) records of this module are. */
  liveHref: string
  liveLabel: string
  tabs: ArchiveTab[]
}

const legacyId: ArchiveColumn = { key: 'legacy_id', label: 'Old system ID' }

export const ARCHIVE_SECTIONS: ArchiveSection[] = [
  {
    key: 'orders',
    title: 'Orders Archive',
    description: 'Purchase requisitions (PRFs) and purchase requests (PROs) from before 2026.',
    liveHref: '/orders/prf',
    liveLabel: 'Current PRFs',
    tabs: [
      {
        key: 'prfs', label: 'PRFs', endpoint: '/prfs/', searchPlaceholder: 'Search PRF number, title…',
        columns: [
          { key: 'prf_number', label: 'PRF No.' },
          { key: 'customer_name', label: 'Customer', fallback: ['title'] },
          { key: 'estimated_total', label: 'Amount', format: 'money', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
          { key: 'payment_status', label: 'Payment', format: 'status' },
        ],
      },
      {
        key: 'pros', label: 'PROs', endpoint: '/pros/', searchPlaceholder: 'Search PRO number, supplier…',
        columns: [
          { key: 'pro_number', label: 'PRO No.' },
          { key: 'supplier', label: 'Supplier' },
          { key: 'total_amount', label: 'Amount', format: 'money', align: 'right' },
          { key: 'paid_amount', label: 'Paid', format: 'money', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
      },
    ],
  },
  {
    key: 'inventory',
    title: 'Warehouse Archive',
    description: 'Stock movements and transfers from before 2026. Closing stock was carried into 2026 as opening balances.',
    liveHref: '/inventory/warehouse',
    liveLabel: 'Warehouse overview',
    tabs: [
      {
        key: 'stock', label: 'Stock movements', endpoint: '/stock-transactions/', searchPlaceholder: 'Search number, reference…',
        columns: [
          { key: 'transaction_number', label: 'Number' },
          { key: 'transaction_type', label: 'Type', format: 'status' },
          { key: 'product_name', label: 'Product' },
          { key: 'warehouse_name', label: 'Warehouse' },
          { key: 'quantity', label: 'Qty', format: 'number', align: 'right' },
          { key: 'reference_number', label: 'Reference' },
        ],
      },
      {
        key: 'transfers', label: 'Stock transfers', endpoint: '/stock-transfers/', searchPlaceholder: 'Search transfer number…',
        columns: [
          { key: 'transfer_number', label: 'Number' },
          { key: 'from_warehouse_name', label: 'From' },
          { key: 'to_warehouse_name', label: 'To' },
          { key: 'total_quantity', label: 'Qty', format: 'number', align: 'right' },
          { key: 'transfer_date', label: 'Date', format: 'date' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
      },
    ],
  },
  {
    key: 'substores',
    title: 'Substore Archive',
    description: 'Substore sales and stock movements from before 2026. Substore stock was carried into 2026 as opening balances.',
    liveHref: '/channels/substores',
    liveLabel: 'Substores',
    tabs: [
      {
        key: 'sales', label: 'Sales (SST)', endpoint: '/substore-transactions/', searchPlaceholder: 'Search transaction number…',
        columns: [
          { key: 'transaction_number', label: 'Number' },
          { key: 'substore_name', label: 'Substore' },
          { key: 'transaction_type', label: 'Type', format: 'status' },
          { key: 'amount', label: 'Amount', format: 'money', align: 'right' },
          { key: 'approval_status', label: 'Status', format: 'status' },
        ],
      },
      {
        key: 'stock', label: 'Stock movements', endpoint: '/substore-stock-transactions/', searchPlaceholder: 'Search number, reference…',
        columns: [
          { key: 'transaction_number', label: 'Number' },
          { key: 'substore_name', label: 'Substore' },
          { key: 'product_name', label: 'Product' },
          { key: 'transaction_type', label: 'Type', format: 'status' },
          { key: 'quantity', label: 'Qty', format: 'number', align: 'right' },
          { key: 'stock_balance', label: 'Balance', format: 'number', align: 'right' },
        ],
      },
    ],
  },
  {
    key: 'lubebays',
    title: 'Lubebay Archive',
    description: 'Lube bay service sales, bay cash ledger and expenses from before 2026.',
    liveHref: '/channels/lubebays',
    liveLabel: 'Lubebays',
    tabs: [
      {
        key: 'services', label: 'Service sales (LST)', endpoint: '/lubebay-service-transactions/', searchPlaceholder: 'Search transaction number…',
        columns: [
          { key: 'transaction_number', label: 'Number' },
          { key: 'lubebay_name', label: 'Lubebay' },
          { key: 'total_amount', label: 'Amount', format: 'money', align: 'right' },
          { key: 'payment_method', label: 'Payment', format: 'status' },
          { key: 'approval_status', label: 'Status', format: 'status' },
        ],
      },
      {
        key: 'ledger', label: 'Bay cash ledger', endpoint: '/lubebay-transactions/', searchPlaceholder: 'Search comment, bank reference…',
        columns: [
          { key: 'lubebay_name', label: 'Lubebay' },
          { key: 'transaction_type', label: 'Type', format: 'status' },
          { key: 'process_type', label: 'Process', format: 'status' },
          { key: 'amount', label: 'Amount', format: 'money', align: 'right' },
          { key: 'balance', label: 'Balance', format: 'money', align: 'right' },
        ],
      },
      {
        key: 'expenses', label: 'Expenses', endpoint: '/lubebay-expenses/', searchPlaceholder: 'Search expense number, name…',
        columns: [
          { key: 'expense_number', label: 'Number' },
          { key: 'lubebay_name', label: 'Lubebay' },
          { key: 'name', label: 'Expense' },
          { key: 'amount', label: 'Amount', format: 'money', align: 'right' },
          { key: 'expense_date', label: 'Date', format: 'date' },
          { key: 'approval_status', label: 'Status', format: 'status' },
        ],
      },
    ],
  },
  {
    key: 'customers',
    title: 'Customer Archive',
    description: 'Customer account history from before 2026. Each balance was carried into 2026 as an opening balance.',
    liveHref: '/customers',
    liveLabel: 'Customers',
    tabs: [
      {
        key: 'transactions', label: 'Customer transactions', endpoint: '/customer-transactions/', searchPlaceholder: 'Search reference, customer…',
        columns: [
          { key: 'reference_number', label: 'Reference' },
          { key: 'customer_name', label: 'Customer' },
          { key: 'transaction_type', label: 'Type', format: 'status' },
          { key: 'amount', label: 'Amount', format: 'money', align: 'right' },
          { key: 'description', label: 'Description' },
          legacyId,
        ],
      },
    ],
  },
  {
    key: 'accounts',
    title: 'Accounts Archive',
    description: 'Expenses and journal entries from before 2026. Account balances were carried into 2026 as opening balances.',
    liveHref: '/accounts',
    liveLabel: 'Accounting dashboard',
    tabs: [
      {
        key: 'expenses', label: 'Expenses', endpoint: '/expenses/', searchPlaceholder: 'Search expense number, description…',
        columns: [
          { key: 'expense_number', label: 'Number' },
          { key: 'description', label: 'Description' },
          { key: 'expense_type_name', label: 'Type' },
          { key: 'amount', label: 'Amount', format: 'money', align: 'right' },
          { key: 'expense_date', label: 'Date', format: 'date' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
      },
      {
        key: 'journal', label: 'Journal entries', endpoint: '/journal-entries/', searchPlaceholder: 'Search entry number, description…',
        columns: [
          { key: 'entry_number', label: 'Entry' },
          { key: 'entry_date', label: 'Date', format: 'date' },
          { key: 'description', label: 'Description' },
          { key: 'total_debits', label: 'Debits', format: 'money', align: 'right' },
          { key: 'total_credits', label: 'Credits', format: 'money', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
      },
    ],
  },
]

export const archiveSection = (key: string) => ARCHIVE_SECTIONS.find((s) => s.key === key)
