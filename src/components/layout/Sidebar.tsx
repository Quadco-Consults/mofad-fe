'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useQuery } from '@tanstack/react-query'
import apiClient from '@/lib/apiClient'
import {
  LayoutDashboard,
  Inbox,
  FileText,
  Users,
  Package,
  ShoppingCart,
  Warehouse,
  TrendingUp,
  Settings,
  ClipboardList,
  ClipboardCheck,
  DollarSign,
  Car,
  Building2,
  ChevronDown,
  ChevronRight,
  Bell,
  Calculator,
  BookOpen,
  Receipt,
  Landmark,
  CreditCard,
  Sparkles,
  Activity,
  Truck,
  Shield,
  Box,
  Coffee,
  FileCheck,
  FileX,
  Clipboard,
  ClipboardPenLine,
  Wrench,
  Fuel,
  MapPin,
  Calendar,
  Building,
  BarChart3,
  Droplets,
  Briefcase,
  UserPlus,
  Plus,
  Archive,
  Store,
  ArrowLeftRight,
} from 'lucide-react'

interface NavItem {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  children?: NavItem[]
  badge?: string
  isNew?: boolean
  color?: string
  // "app_label.codename" permissions (e.g. "inventory.view_warehouse") ticked
  // on the user's roles in Settings -> Roles. The item shows when the user
  // holds ANY of them. Admins hold every permission. Only the Dashboard has
  // none; every other item must list its permissions, so a user without a
  // role sees nothing but the Dashboard.
  permissions?: string[]
}

const navigation: NavItem[] = [
  {
    // Everyone's home (MOFAD redesign): what is waiting for them, from every module.
    label: 'My work',
    href: '/my-work',
    icon: Inbox,
    color: 'from-green-600 to-green-700',
  },
  {
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    color: 'from-green-600 to-green-700',
    // No role restriction - all authenticated users can see
  },
]

interface NavSection {
  title: string
  items: NavItem[]
}

// Navigation sections - grouped into top-level categories
const navigationSections: NavSection[] = [
  {
    title: 'OPERATIONS',
    items: [
      {
        label: 'Orders',
        href: '/orders',
        icon: ShoppingCart,
        color: 'from-gray-500 to-gray-600',
        permissions: ['orders.view_prf', 'orders.view_pro', 'orders.issue_prf', 'orders.receive_pro'],
        children: [
          { label: 'PRF - Purchase Requisition', href: '/orders/prf', icon: FileText, permissions: ['orders.view_prf'] },
          { label: 'PRO - Purchase Request', href: '/orders/pro', icon: ShoppingCart, permissions: ['orders.view_pro'] },
          { label: 'Approvals', href: '/orders/approvals', icon: ClipboardCheck, permissions: ['orders.review_prf', 'orders.approve_prf', 'orders.review_pro', 'orders.approve_pro', 'accounts.approve_lodgement', 'accounts.approve_expense', 'inventory.approve_stocktransfer'] },
          { label: 'Storekeeper Desk', href: '/operations/storekeeper', icon: Package, permissions: ['orders.issue_prf', 'orders.receive_pro'] },
          { label: 'Archive', href: '/archive/orders', icon: Archive, permissions: ['orders.view_prf', 'orders.view_pro'] },
        ],
      },
      {
        label: 'Warehouse Operations',
        href: '/inventory/warehouse',
        icon: Warehouse,
        color: 'from-gray-500 to-gray-600',
        permissions: ['inventory.view_warehouse', 'inventory.view_stocktransfer', 'returns.view_customerreturn'],
        children: [
          { label: 'Warehouse Overview', href: '/inventory/warehouse', icon: Warehouse, permissions: ['inventory.view_warehouse'] },
          { label: 'Stock Transfers', href: '/inventory/transfers', icon: Truck, permissions: ['inventory.view_stocktransfer'] },
          { label: 'Customer Returns', href: '/inventory/returns', icon: Package, permissions: ['returns.view_customerreturn'] },
          { label: 'Archive', href: '/archive/inventory', icon: Archive, permissions: ['inventory.view_stocktransaction', 'inventory.view_stocktransfer'] },
        ],
      },
      {
        label: 'Substores',
        href: '/channels/substores',
        icon: Store,
        color: 'from-gray-500 to-gray-600',
        permissions: ['substores.view_substore', 'substores.view_substoretransaction'],
        children: [
          { label: 'Substores', href: '/channels/substores', icon: Store, permissions: ['substores.view_substore'] },
          { label: 'Transactions', href: '/channels/substores/transactions', icon: ArrowLeftRight, permissions: ['substores.view_substoretransaction'] },
          { label: 'Archive', href: '/archive/substores', icon: Archive, permissions: ['substores.view_substoretransaction', 'substores.view_substorestocktransaction'] },
        ],
      },
      {
        label: 'Product Inventory',
        href: '/products',
        icon: Box,
        color: 'from-gray-500 to-gray-600',
        permissions: ['products.view_product'],
      },
      {
        label: 'Lubebay',
        href: '/channels/lubebays',
        icon: Car,
        color: 'from-gray-500 to-gray-600',
        permissions: ['lubebays.view_lubebay', 'accounts.view_lodgement', 'lubebays.view_lubebayexpense'],
        children: [
          { label: 'Lubebays', href: '/channels/lubebays', icon: Car, permissions: ['lubebays.view_lubebay'] },
          { label: 'Store Inventory', href: '/channels/lubebays/inventory', icon: Package, permissions: ['inventory.view_warehouseinventory', 'lubebays.view_lubebay'] },
          { label: 'Services', href: '/channels/lubebays/services', icon: Wrench, permissions: ['products.view_service'] },
          { label: 'Transactions', href: '/channels/lubebays/transactions', icon: ArrowLeftRight, permissions: ['lubebays.view_lubebayservicetransaction'] },
          { label: 'All Lodgements', href: '/channels/lubebays/lodgements', icon: DollarSign, permissions: ['accounts.view_lodgement'] },
          { label: 'All Expenses', href: '/channels/lubebays/expenses', icon: Receipt, permissions: ['lubebays.view_lubebayexpense'] },
          { label: 'Archive', href: '/archive/lubebays', icon: Archive, permissions: ['lubebays.view_lubebayservicetransaction', 'lubebays.view_lubebaytransaction', 'lubebays.view_lubebayexpense'] },
        ],
      },
      {
        label: 'Car Wash',
        href: '/channels/carwash',
        icon: Droplets,
        color: 'from-green-500 to-green-600',
        permissions: ['carwash.view_carwash', 'carwash.view_carwashexpense'],
        children: [
          { label: 'Car Washes', href: '/channels/carwash', icon: Droplets, permissions: ['carwash.view_carwash'] },
          { label: 'Expenses', href: '/channels/carwash/expenses', icon: Receipt, permissions: ['carwash.view_carwashexpense'] },
        ],
      },
      {
        label: 'Customers',
        href: '/customers',
        icon: Users,
        color: 'from-gray-500 to-gray-600',
        permissions: ['customers.view_customer'],
        children: [
          { label: 'All Customers', href: '/customers', icon: Users, permissions: ['customers.view_customer'] },
          { label: 'Archive', href: '/archive/customers', icon: Archive, permissions: ['customers.view_customertransaction'] },
        ],
      },
      {
        label: 'Suppliers',
        href: '/suppliers',
        icon: Building,
        color: 'from-gray-500 to-gray-600',
        permissions: ['suppliers.view_supplier'],
      },
      {
        label: 'Memo',
        href: '/admin/memo',
        icon: FileCheck,
        color: 'from-gray-500 to-gray-600',
        // Everyone may write memos; without orders.view_memo they see only their own.
      },
      {
        label: 'My Payslips',
        href: '/my-payslips',
        icon: Receipt,
        color: 'from-gray-500 to-gray-600',
        // Every staff member sees their own payslips.
      },
      {
        label: 'Requisitions',
        href: '/admin/inventory-management/requisitions',
        icon: ClipboardPenLine,
        color: 'from-gray-500 to-gray-600',
        // Every staff member raises requisitions and sees their own.
      },
      {
        // Company-wide figures: the "View reports and company dashboards" permission.
        label: 'Reports',
        permissions: ['core.view_reports'],
        href: '/reports',
        icon: TrendingUp,
        color: 'from-green-500 to-green-600',
        children: [
          { label: 'Current Stock Report', href: '/reports/stock-report', icon: Package, permissions: ['core.view_reports'] },
          { label: 'Financial Reports', href: '/reports/financial', icon: TrendingUp, permissions: ['core.view_reports'] },
          { label: 'Monthly P&L', href: '/reports/monthly', icon: Calendar, permissions: ['core.view_reports'] },
          { label: 'Inventory Analytics', href: '/reports/inventory', icon: BarChart3, permissions: ['core.view_reports'] },
        ],
      },
    ]
  },
  {
    title: 'FINANCE & ACCOUNTS',
    items: [
      {
        label: 'Finance (SAGE)',
        href: '/finance',
        icon: Calculator,
        color: 'from-gray-500 to-gray-600',
        isNew: true,
        permissions: ['core.view_finance'],
        children: [
          { label: 'Financial Dashboard', href: '/finance', icon: Calculator, permissions: ['core.view_finance'] },
          { label: 'General Ledger', href: '/finance/general-ledger', icon: BookOpen, permissions: ['core.view_finance'] },
          { label: 'Financial Statements', href: '/finance/statements', icon: FileText, permissions: ['accounts.view_account'] },
          { label: 'Customer Invoices', href: '/finance/invoices', icon: Receipt, permissions: ['accounts.view_invoice'] },
          { label: 'Customer Statements', href: '/finance/customer-statement', icon: FileText, permissions: ['accounts.view_invoice'] },
          { label: 'Books & Bank Accounts', href: '/finance/books', icon: Landmark, permissions: ['accounts.view_financesettings', 'accounts.view_bankaccount'] },
          { label: 'Accounts Receivable', href: '/finance/receivables', icon: Receipt, permissions: ['core.view_finance'] },
          { label: 'Accounts Payable', href: '/finance/payables', icon: CreditCard, permissions: ['core.view_finance'] },
          { label: 'Cash Flow Analysis', href: '/finance/cash-flow', icon: TrendingUp, permissions: ['core.view_finance'] },
          { label: 'Budget Management', href: '/finance/budget', icon: DollarSign, permissions: ['budget.view_budget'] },
        ],
      },
      {
        label: 'Accounting Dashboard',
        href: '/accounts',
        icon: BookOpen,
        color: 'from-gray-500 to-gray-600',
        permissions: ['accounts.view_account'],
        children: [
          { label: 'Overview', href: '/accounts', icon: BookOpen, permissions: ['accounts.view_account'] },
          { label: 'Archive', href: '/archive/accounts', icon: Archive, permissions: ['accounts.view_expense', 'accounts.view_journalentry'] },
        ],
      },
      {
        label: 'Lodgements',
        href: '/accounts/lodgements',
        icon: DollarSign,
        color: 'from-gray-500 to-gray-600',
        permissions: ['accounts.view_lodgement'],
      },
      {
        label: 'Expenses',
        href: '/accounts/expenses',
        icon: Receipt,
        color: 'from-gray-500 to-gray-600',
        permissions: ['accounts.view_expense'],
      },
      {
        label: 'PRF Reversals',
        href: '/accounts/reversals',
        icon: ArrowLeftRight,
        color: 'from-gray-500 to-gray-600',
        permissions: ['orders.view_prfreversalrequest'],
      },
      {
        label: 'Payment Vouchers',
        href: '/admin/payment-vouchers',
        icon: CreditCard,
        color: 'from-gray-500 to-gray-600',
        permissions: ['orders.view_paymentvoucher'],
      },
      {
        label: 'Supplier Returns',
        href: '/supplier-returns',
        icon: Package,
        color: 'from-gray-500 to-gray-600',
        permissions: ['orders.view_supplierreturnnote'],
      },
    ]
  },
  {
    title: 'HUMAN RESOURCES',
    items: [
      {
        label: 'HR Dashboard',
        href: '/hr',
        icon: Briefcase,
        color: 'from-gray-500 to-gray-600',
        permissions: ['hr.view_employee', 'hr.view_payroll'],
      },
      {
        label: 'Employees',
        href: '/hr/employees',
        icon: Users,
        color: 'from-gray-500 to-gray-600',
        permissions: ['hr.view_employee'],
        children: [
          { label: 'All Employees', href: '/hr/employees', icon: Users, permissions: ['hr.view_employee'] },
          { label: 'Add Employee', href: '/hr/employees/create', icon: UserPlus, permissions: ['hr.add_employee'] },
        ],
      },
      {
        label: 'Compensation',
        href: '/hr/compensation',
        icon: DollarSign,
        color: 'from-gray-500 to-gray-600',
        permissions: ['hr.view_compensationtemplate'],
      },
      {
        label: 'Payroll',
        href: '/hr/payroll',
        icon: Calculator,
        color: 'from-gray-500 to-gray-600',
        permissions: ['hr.view_payroll', 'hr.view_payslip'],
        children: [
          { label: 'All Payrolls', href: '/hr/payroll', icon: ClipboardList, permissions: ['hr.view_payroll'] },
          { label: 'Run Payroll', href: '/hr/payroll/create', icon: Plus, permissions: ['hr.add_payroll'] },
          { label: 'Payslips', href: '/hr/payslips', icon: FileText, permissions: ['hr.view_payslip'] },
        ],
      },
    ]
  },
  {
    title: 'ADMIN',
    items: [
      {
        label: 'Asset Management',
        href: '/admin/inventory-management',
        icon: Box,
        color: 'from-gray-500 to-gray-600',
        permissions: ['assets.view_asset', 'assets.view_consumable', 'assets.view_requisition'],
        children: [
          { label: 'Assets', href: '/admin/inventory-management/assets', icon: Box, permissions: ['assets.view_asset'] },
          { label: 'Consumables', href: '/admin/inventory-management/consumables', icon: Coffee, permissions: ['assets.view_consumable'] },
          { label: 'Item Requisition', href: '/admin/inventory-management/requisitions', icon: ClipboardPenLine, permissions: ['assets.view_requisition'] },
        ],
      },
      {
        label: 'Fleet Management',
        href: '/admin/fleet-management',
        icon: Truck,
        color: 'from-gray-500 to-gray-600',
        permissions: ['fleet.view_vehicle', 'fleet.view_fuelrecord', 'fleet.view_vehicleassignment', 'fleet.view_triplog'],
        children: [
          { label: 'Vehicle Registry', href: '/admin/fleet-management/vehicles', icon: Truck, permissions: ['fleet.view_vehicle'] },
          { label: 'Fuel Management', href: '/admin/fleet-management/fuel', icon: Fuel, permissions: ['fleet.view_fuelrecord'] },
          { label: 'Vehicle Assignment', href: '/admin/fleet-management/assignments', icon: MapPin, permissions: ['fleet.view_vehicleassignment'] },
          { label: 'Trip Logs', href: '/admin/fleet-management/trips', icon: Calendar, permissions: ['fleet.view_triplog'] },
          { label: 'Vehicle Reports', href: '/admin/fleet-management/reports', icon: ClipboardCheck, permissions: ['fleet.view_vehicle'] },
        ],
      },
      {
        label: 'Maintenance',
        href: '/admin/maintenance',
        icon: Wrench,
        color: 'from-gray-500 to-gray-600',
        permissions: ['maintenance.view_maintenanceschedule', 'maintenance.view_workorder', 'maintenance.view_serviceprovider'],
        children: [
          { label: 'Maintenance Schedule', href: '/admin/maintenance/schedule', icon: Calendar, permissions: ['maintenance.view_maintenanceschedule'] },
          { label: 'Work Orders', href: '/admin/maintenance/work-orders', icon: ClipboardList, permissions: ['maintenance.view_workorder'] },
          { label: 'Preventive Maintenance', href: '/admin/maintenance/preventive', icon: Wrench, permissions: ['maintenance.view_maintenanceschedule'] },
          { label: 'Equipment History', href: '/admin/maintenance/history', icon: BookOpen, permissions: ['maintenance.view_workorder'] },
          { label: 'Service Providers', href: '/admin/maintenance/providers', icon: Users, permissions: ['maintenance.view_serviceprovider'] },
        ],
      },
    ]
  },
  {
    title: 'SETTINGS',
    items: [
      {
        label: 'User & Employee Management',
        href: '/settings/users',
        icon: Users,
        color: 'from-gray-500 to-gray-600',
        permissions: ['authentication.view_user', 'authorization.view_role', 'authentication.view_department'],
        children: [
          { label: 'Users', href: '/settings/users', icon: Users, permissions: ['authentication.view_user'] },
          { label: 'Roles and Permissions', href: '/settings/roles', icon: Shield, permissions: ['authorization.view_role'] },
          { label: 'Departments', href: '/settings/departments', icon: Building2, permissions: ['authentication.view_department'] },
        ],
      },
      {
        label: 'System Configuration',
        href: '/settings/system',
        icon: Settings,
        color: 'from-gray-500 to-gray-600',
        permissions: [
          'core.view_systemsettings',
          'inventory.view_warehouse',
          'core.view_state',
          'core.view_location',
          'products.view_service',
          'carwash.view_carwashservice',
          'core.view_expensetype',
          'core.view_auditlog',
        ],
        children: [
          { label: 'Warehouses', href: '/settings/warehouses', icon: Warehouse, permissions: ['inventory.view_warehouse'] },
          { label: 'States', href: '/settings/states', icon: Building2, permissions: ['core.view_state'] },
          { label: 'Locations', href: '/settings/locations', icon: MapPin, permissions: ['core.view_location'] },
          { label: 'Lubebay Catalog', href: '/settings/lubebay-catalog', icon: Wrench, permissions: ['products.view_service', 'carwash.view_carwashservice'] },
          { label: 'Expense Types', href: '/settings/expense-types', icon: Receipt, permissions: ['core.view_expensetype'] },
          { label: 'Audit Logs', href: '/settings/audit-logs', icon: ClipboardCheck, permissions: ['core.view_auditlog'] },
        ],
      },
    ]
  },
]

interface SidebarProps {
  collapsed: boolean
}

// An item shows when the user holds ANY of its permissions. Only items with
// no permissions at all (the Dashboard) show to everyone signed in.
const hasAccess = (item: NavItem, userPermissions: Set<string>): boolean => {
  if (!item.permissions || item.permissions.length === 0) {
    return true
  }
  return item.permissions.some(p => userPermissions.has(p))
}

// Filters a nav item list, recursing into children. A parent with a
// children list is dropped unless it's independently accessible or at
// least one child survives filtering - an expandable item with nothing
// inside it isn't useful.
const filterNavigation = (items: NavItem[], userPermissions: Set<string>): NavItem[] => {
  return items.reduce<NavItem[]>((acc, item) => {
    const filteredChildren = item.children ? filterNavigation(item.children, userPermissions) : undefined
    const ownAccess = hasAccess(item, userPermissions)
    const visible = item.children ? (ownAccess || (filteredChildren?.length ?? 0) > 0) : ownAccess

    if (visible) {
      acc.push({ ...item, children: filteredChildren })
    }
    return acc
  }, [])
}

// Helper function to filter navigation sections, dropping any section left with no items
const filterNavigationSections = (sections: typeof navigationSections, userPermissions: Set<string>) => {
  return sections
    .map(section => ({
      ...section,
      items: filterNavigation(section.items, userPermissions),
    }))
    .filter(section => section.items.length > 0)
}

export function Sidebar({ collapsed }: SidebarProps) {
  const pathname = usePathname()
  const { user } = useAuthStore()
  const [expandedItems, setExpandedItems] = useState<string[]>([])
  const activeItemRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)

  // Permissions come from the user's roles; the app reloads them when it opens and when the
  // tab regains focus, so changes in Settings -> Roles show up without signing out.
  const userPermissions = useMemo(() => new Set<string>(user?.permission_codenames || []), [user])

  const filteredNavigation = useMemo(() => filterNavigation(navigation, userPermissions), [userPermissions])
  // Live count on "My work" (shares the inbox's cache).
  const { data: myWork } = useQuery({
    queryKey: ['my-work'],
    queryFn: async () => {
      const d: any = await apiClient.get('/my-work/')
      return d && 'data' in d && !('items' in d) ? d.data : d
    },
    refetchInterval: 60000,
    enabled: !!user,
  })
  const navWithCounts = useMemo(
    () => filteredNavigation.map((item) =>
      item.href === '/my-work' && myWork?.total ? { ...item, badge: String(myWork.total) } : item),
    [filteredNavigation, myWork]
  )

  const filteredNavigationSections = useMemo(
    () => filterNavigationSections(navigationSections, userPermissions),
    [userPermissions]
  )

  const toggleExpanded = (href: string) => {
    setExpandedItems(prev =>
      prev.includes(href)
        ? prev.filter(item => item !== href)
        : [...prev, href]
    )
  }

  // Auto-expand active parent
  useEffect(() => {
    // Check main navigation
    filteredNavigation.forEach(item => {
      if (item.children) {
        const hasActiveChild = item.children.some(child =>
          pathname === child.href || pathname.startsWith(child.href + '/')
        )
        if (hasActiveChild && !expandedItems.includes(item.href)) {
          setExpandedItems(prev => [...prev, item.href])
        }
      }
    })

    // Check navigation sections
    filteredNavigationSections.forEach(section => {
      section.items.forEach((item: NavItem) => {
        if (item.children) {
          const hasActiveChild = item.children.some(child =>
            pathname === child.href || pathname.startsWith(child.href + '/')
          )
          if (hasActiveChild && !expandedItems.includes(item.href)) {
            setExpandedItems(prev => [...prev, item.href])
          }
        }
      })
    })
  }, [pathname]) // Only depend on pathname to avoid infinite loop

  // Scroll active item into view when pathname changes
  useEffect(() => {
    if (activeItemRef.current && navRef.current) {
      // Small delay to ensure DOM has updated
      setTimeout(() => {
        activeItemRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'nearest'
        })
      }, 100)
    }
  }, [pathname])

  const renderNavItem = (item: NavItem, depth = 0) => {
    const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
    const hasChildren = item.children && item.children.length > 0
    const isExpanded = expandedItems.includes(item.href)
    const Icon = item.icon

    return (
      <div key={item.href} ref={isActive ? activeItemRef : null}>
        {/* Main Nav Item */}
        <div
          className={cn(
            "relative group cursor-pointer",
            depth === 0 ? "mb-0.5" : "mb-0.5"
          )}
          onClick={() => hasChildren ? toggleExpanded(item.href) : null}
        >
          <Link
            href={hasChildren ? '#' : item.href}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-md transition-all duration-200",
              isActive
                ? "bg-mofad-green text-white"
                : "text-gray-700 hover:bg-gray-100",
              depth > 0 && "pl-10 py-2 text-sm"
            )}
            onClick={(e) => hasChildren && e.preventDefault()}
          >
            {/* Icon */}
            <Icon className={cn(
              "flex-shrink-0",
              depth === 0 ? "w-5 h-5" : "w-4 h-4",
              isActive ? "text-white" : "text-gray-600"
            )} />

            {/* Label and badges */}
            {(!collapsed || depth > 0) && (
              <div className="flex items-center justify-between flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className={cn(
                    "truncate font-medium",
                    depth === 0 ? "text-sm" : "text-xs"
                  )}>{item.label}</span>
                  {item.isNew && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-mofad-gold text-gray-900 uppercase">
                      <Sparkles className="w-3 h-3" />
                      New
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {item.badge && (
                    <span className="bg-red-500 text-white text-xs font-semibold rounded-full min-w-[20px] px-1.5 py-0.5 text-center">
                      {item.badge}
                    </span>
                  )}

                  {hasChildren && (
                    <ChevronRight className={cn(
                      "transition-transform duration-200 flex-shrink-0 w-4 h-4",
                      isExpanded && "rotate-90",
                      isActive ? "text-white" : "text-gray-400"
                    )} />
                  )}
                </div>
              </div>
            )}
          </Link>

          {/* Tooltip for collapsed state */}
          {collapsed && depth === 0 && (
            <div className="absolute left-full ml-2 px-3 py-2 bg-gray-900 text-white text-sm rounded-md opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 whitespace-nowrap shadow-lg">
              {item.label}
            </div>
          )}
        </div>

        {/* Submenu */}
        {hasChildren && isExpanded && !collapsed && (
          <div className="mt-0.5 mb-1">
            {item.children?.map((child) => renderNavItem(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={cn(
      "h-full flex flex-col transition-all duration-300 bg-white border-r border-gray-200",
      collapsed ? "w-20" : "w-72"
    )}>
      {/* Logo Area */}
      <div className={cn(
        "flex items-center border-b border-gray-200",
        collapsed ? "px-4 py-5 justify-center" : "px-6 py-5"
      )}>
        {!collapsed && (
          <div className="flex items-center gap-3">
            <img
              src="/modah_logo-removebg-preview.png"
              alt="MOFAD Energy Solutions"
              className="h-12 w-auto"
            />
            <div>
              <h1 className="text-lg font-bold text-gray-900">MOFAD Energy</h1>
              <p className="text-xs text-gray-600">ERP System</p>
            </div>
          </div>
        )}

        {collapsed && (
          <img
            src="/modah_logo-removebg-preview.png"
            alt="MOFAD"
            className="h-10 w-auto"
          />
        )}
      </div>

      {/* Navigation */}
      <nav ref={navRef} className="flex-1 py-4 overflow-y-auto scrollbar-thin">
        <div className={cn(collapsed ? "px-2" : "px-3")}>
          {/* Render main navigation (Dashboard) */}
          {navWithCounts.map((item) => renderNavItem(item))}

          {/* Render sectioned navigation */}
          {!collapsed && filteredNavigationSections.map((section, sectionIndex) => (
            <div key={section.title} className={cn("mt-6", sectionIndex === 0 && "mt-5")}>
              {/* Section Header */}
              <div className="px-3 mb-2">
                <h3 className="text-[11px] font-semibold text-mofad-green uppercase tracking-wider">
                  {section.title}
                </h3>
              </div>

              {/* Section Items */}
              <div>
                {section.items.map((item: NavItem) => renderNavItem(item))}
              </div>
            </div>
          ))}
        </div>
      </nav>

      {/* Footer */}
      {!collapsed && (
        <div className="p-4 border-t border-gray-200">
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-md bg-green-50 border border-green-100">
            <div className="flex-shrink-0">
              <div className="w-8 h-8 bg-mofad-green rounded-md flex items-center justify-center">
                <Activity className="w-4 h-4 text-white" />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-gray-900">System Status</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
                <p className="text-xs text-gray-600">Online</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}