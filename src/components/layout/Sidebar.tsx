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
  // The permissions that make this group someone's main job (e.g. recording bay sales). Groups the
  // user leads move to the top of their menu; admins and everyone else keep the standard order.
  lead?: string[]
}

// Navigation grouped by job (MOFAD redesign, step 3). Each person sees only the groups their
// role's permissions open, so a storekeeper gets Stock, a bay manager gets Outlets, finance gets
// one Finance section. Old per-module "Archive" links are gathered in one Archive group at the end.
const navigationSections: NavSection[] = [
  {
    title: 'SALES',
    lead: ['orders.add_prf'],
    items: [
      { label: 'Sales orders (PRF)', href: '/orders/prf', icon: FileText, permissions: ['orders.view_prf'] },
      { label: 'Customers', href: '/customers', icon: Users, permissions: ['customers.view_customer'] },
      { label: 'Invoices', href: '/finance/invoices', icon: Receipt, permissions: ['accounts.view_invoice'] },
      { label: 'Customer statements', href: '/finance/customer-statement', icon: FileText, permissions: ['accounts.view_invoice'] },
      { label: 'Lodgements', href: '/accounts/lodgements', icon: DollarSign, permissions: ['accounts.view_lodgement'] },
      { label: 'Customer returns', href: '/inventory/returns', icon: Package, permissions: ['returns.view_customerreturn'] },
      { label: 'PRF reversals', href: '/accounts/reversals', icon: FileX, permissions: ['orders.view_prfreversalrequest'] },
    ],
  },
  {
    title: 'PURCHASING',
    lead: ['orders.add_pro'],
    items: [
      { label: 'Purchase orders (PRO)', href: '/orders/pro', icon: ShoppingCart, permissions: ['orders.view_pro'] },
      // Everyone may write memos; without orders.view_memo they see only their own.
      { label: 'Memos', href: '/admin/memo', icon: FileCheck },
      { label: 'Suppliers', href: '/suppliers', icon: Building, permissions: ['suppliers.view_supplier'] },
      { label: 'Supplier returns', href: '/supplier-returns', icon: Truck, permissions: ['orders.view_supplierreturnnote'] },
    ],
  },
  {
    title: 'STOCK',
    lead: ['orders.issue_prf', 'orders.receive_pro'],
    items: [
      { label: 'Storekeeper desk', href: '/operations/storekeeper', icon: ClipboardCheck, permissions: ['orders.issue_prf', 'orders.receive_pro'] },
      { label: 'Warehouses', href: '/inventory/warehouse', icon: Warehouse, permissions: ['inventory.view_warehouse'] },
      { label: 'Stock transfers', href: '/inventory/transfers', icon: Truck, permissions: ['inventory.view_stocktransfer'] },
      { label: 'Products', href: '/products', icon: Package, permissions: ['products.view_product'] },
    ],
  },
  {
    title: 'OUTLETS',
    lead: ['lubebays.add_lubebayservicetransaction', 'carwash.add_carwashservicetransaction'],
    items: [
      {
        label: 'Lube bays',
        href: '/channels/lubebays',
        icon: Car,
        permissions: ['lubebays.view_lubebay', 'lubebays.view_lubebayservicetransaction', 'lubebays.view_lubebayexpense', 'lubebays.add_lubebayservicetransaction'],
        children: [
          { label: 'New sale', href: '/channels/lubebays/sell', icon: Plus, permissions: ['lubebays.add_lubebayservicetransaction'] },
          { label: 'Bays', href: '/channels/lubebays', icon: Car, permissions: ['lubebays.view_lubebay'] },
          { label: 'Sales', href: '/channels/lubebays/transactions', icon: ArrowLeftRight, permissions: ['lubebays.view_lubebayservicetransaction'] },
          { label: 'Bay stock', href: '/channels/lubebays/inventory', icon: Package, permissions: ['inventory.view_warehouseinventory', 'lubebays.view_lubebay'] },
          { label: 'Services', href: '/channels/lubebays/services', icon: Wrench, permissions: ['products.view_service'] },
          { label: 'Bay lodgements', href: '/channels/lubebays/lodgements', icon: DollarSign, permissions: ['accounts.view_lodgement'] },
          { label: 'Bay expenses', href: '/channels/lubebays/expenses', icon: Receipt, permissions: ['lubebays.view_lubebayexpense'] },
        ],
      },
      {
        label: 'Car wash',
        href: '/channels/carwash',
        icon: Droplets,
        permissions: ['carwash.view_carwash', 'carwash.view_carwashexpense'],
        children: [
          { label: 'Car washes', href: '/channels/carwash', icon: Droplets, permissions: ['carwash.view_carwash'] },
          { label: 'Expenses', href: '/channels/carwash/expenses', icon: Receipt, permissions: ['carwash.view_carwashexpense'] },
        ],
      },
      // Shops MOFAD stocks, which sell and bank their takings (Gudu).
      { label: 'Substores', href: '/channels/substores', icon: Store, permissions: ['substores.view_substore'] },
    ],
  },
  {
    title: 'FINANCE',
    lead: ['accounts.approve_lodgement', 'orders.pay_paymentvoucher'],
    items: [
      { label: 'Finance overview', href: '/finance', icon: Calculator, permissions: ['core.view_finance'] },
      { label: 'Accounting overview', href: '/accounts', icon: BookOpen, permissions: ['accounts.view_account'] },
      { label: 'Payment vouchers', href: '/admin/payment-vouchers', icon: CreditCard, permissions: ['orders.view_paymentvoucher'] },
      { label: 'Expenses', href: '/accounts/expenses', icon: Receipt, permissions: ['accounts.view_expense'] },
      { label: 'Receivables', href: '/finance/receivables', icon: Receipt, permissions: ['core.view_finance'] },
      { label: 'Payables', href: '/finance/payables', icon: CreditCard, permissions: ['core.view_finance'] },
      { label: 'Books & bank accounts', href: '/finance/books', icon: Landmark, permissions: ['accounts.view_financesettings', 'accounts.view_bankaccount'] },
      { label: 'E-invoicing (NRS)', href: '/finance/e-invoicing', icon: FileText, permissions: ['accounts.view_invoice'] },
      { label: 'General ledger', href: '/finance/general-ledger', icon: BookOpen, permissions: ['core.view_finance'] },
      { label: 'Financial statements', href: '/finance/statements', icon: FileText, permissions: ['accounts.view_account'] },
      { label: 'Cash flow', href: '/finance/cash-flow', icon: TrendingUp, permissions: ['core.view_finance'] },
      { label: 'Budget', href: '/finance/budget', icon: DollarSign, permissions: ['budget.view_budget'] },
    ],
  },
  {
    title: 'REPORTS',
    items: [
      // Company-wide figures: the "View reports and company dashboards" permission.
      { label: 'Monthly P&L', href: '/reports/monthly', icon: Calendar, permissions: ['core.view_reports'] },
      { label: 'Financial reports', href: '/reports/financial', icon: TrendingUp, permissions: ['core.view_reports'] },
      { label: 'Stock report', href: '/reports/stock-report', icon: Package, permissions: ['core.view_reports'] },
      { label: 'Inventory analytics', href: '/reports/inventory', icon: BarChart3, permissions: ['core.view_reports'] },
    ],
  },
  {
    title: 'PEOPLE',
    lead: ['hr.add_payroll', 'hr.add_employee'],
    items: [
      // Every staff member sees their own payslips.
      { label: 'My payslips', href: '/my-payslips', icon: Receipt },
      { label: 'HR overview', href: '/hr', icon: Briefcase, permissions: ['hr.view_employee', 'hr.view_payroll'] },
      { label: 'Employees', href: '/hr/employees', icon: Users, permissions: ['hr.view_employee'] },
      { label: 'Compensation', href: '/hr/compensation', icon: DollarSign, permissions: ['hr.view_compensationtemplate'] },
      {
        label: 'Payroll',
        href: '/hr/payroll',
        icon: ClipboardList,
        permissions: ['hr.view_payroll', 'hr.view_payslip'],
        children: [
          { label: 'All payrolls', href: '/hr/payroll', icon: ClipboardList, permissions: ['hr.view_payroll'] },
          { label: 'Run payroll', href: '/hr/payroll/create', icon: Plus, permissions: ['hr.add_payroll'] },
          { label: 'Payslips', href: '/hr/payslips', icon: FileText, permissions: ['hr.view_payslip'] },
        ],
      },
    ],
  },
  {
    title: 'OFFICE',
    items: [
      // Every staff member raises requisitions and sees their own.
      { label: 'Requisitions', href: '/admin/inventory-management/requisitions', icon: ClipboardPenLine },
      {
        label: 'Assets',
        href: '/admin/inventory-management',
        icon: Box,
        permissions: ['assets.view_asset', 'assets.view_consumable'],
        children: [
          { label: 'Assets', href: '/admin/inventory-management/assets', icon: Box, permissions: ['assets.view_asset'] },
          { label: 'Consumables', href: '/admin/inventory-management/consumables', icon: Coffee, permissions: ['assets.view_consumable'] },
        ],
      },
      {
        label: 'Fleet',
        href: '/admin/fleet-management',
        icon: Truck,
        permissions: ['fleet.view_vehicle', 'fleet.view_fuelrecord', 'fleet.view_vehicleassignment', 'fleet.view_triplog'],
        children: [
          { label: 'Vehicles', href: '/admin/fleet-management/vehicles', icon: Truck, permissions: ['fleet.view_vehicle'] },
          { label: 'Fuel', href: '/admin/fleet-management/fuel', icon: Fuel, permissions: ['fleet.view_fuelrecord'] },
          { label: 'Assignments', href: '/admin/fleet-management/assignments', icon: MapPin, permissions: ['fleet.view_vehicleassignment'] },
          { label: 'Trip logs', href: '/admin/fleet-management/trips', icon: Calendar, permissions: ['fleet.view_triplog'] },
          { label: 'Vehicle reports', href: '/admin/fleet-management/reports', icon: ClipboardCheck, permissions: ['fleet.view_vehicle'] },
        ],
      },
      {
        label: 'Maintenance',
        href: '/admin/maintenance',
        icon: Wrench,
        permissions: ['maintenance.view_maintenanceschedule', 'maintenance.view_workorder', 'maintenance.view_serviceprovider'],
        children: [
          { label: 'Schedule', href: '/admin/maintenance/schedule', icon: Calendar, permissions: ['maintenance.view_maintenanceschedule'] },
          { label: 'Work orders', href: '/admin/maintenance/work-orders', icon: ClipboardList, permissions: ['maintenance.view_workorder'] },
          { label: 'Preventive', href: '/admin/maintenance/preventive', icon: Wrench, permissions: ['maintenance.view_maintenanceschedule'] },
          { label: 'Equipment history', href: '/admin/maintenance/history', icon: BookOpen, permissions: ['maintenance.view_workorder'] },
          { label: 'Service providers', href: '/admin/maintenance/providers', icon: Users, permissions: ['maintenance.view_serviceprovider'] },
        ],
      },
    ],
  },
  {
    title: 'SETTINGS',
    items: [
      {
        label: 'Users & roles',
        href: '/settings/users',
        icon: Shield,
        permissions: ['authentication.view_user', 'authorization.view_role', 'authentication.view_department'],
        children: [
          { label: 'Users', href: '/settings/users', icon: Users, permissions: ['authentication.view_user'] },
          { label: 'Roles and permissions', href: '/settings/roles', icon: Shield, permissions: ['authorization.view_role'] },
          { label: 'Departments', href: '/settings/departments', icon: Building2, permissions: ['authentication.view_department'] },
        ],
      },
      {
        label: 'System setup',
        href: '/settings/system',
        icon: Settings,
        permissions: [
          'core.view_systemsettings', 'inventory.view_warehouse', 'core.view_state', 'core.view_location',
          'products.view_service', 'carwash.view_carwashservice', 'core.view_expensetype', 'core.view_auditlog',
        ],
        children: [
          { label: 'Warehouses', href: '/settings/warehouses', icon: Warehouse, permissions: ['inventory.view_warehouse'] },
          { label: 'States', href: '/settings/states', icon: Building2, permissions: ['core.view_state'] },
          { label: 'Locations', href: '/settings/locations', icon: MapPin, permissions: ['core.view_location'] },
          { label: 'Lube bay catalogue', href: '/settings/lubebay-catalog', icon: Wrench, permissions: ['products.view_service', 'carwash.view_carwashservice'] },
          { label: 'Expense types', href: '/settings/expense-types', icon: Receipt, permissions: ['core.view_expensetype'] },
          { label: 'Audit logs', href: '/settings/audit-logs', icon: ClipboardCheck, permissions: ['core.view_auditlog'] },
        ],
      },
    ],
  },
  {
    title: 'ARCHIVE',
    items: [
      {
        label: 'Archive',
        href: '/archive/orders',
        icon: Archive,
        permissions: [
          'orders.view_prf', 'orders.view_pro', 'inventory.view_stocktransaction', 'inventory.view_stocktransfer',
          'lubebays.view_lubebayservicetransaction', 'customers.view_customertransaction', 'accounts.view_expense',
          'accounts.view_journalentry', 'substores.view_substoretransaction',
        ],
        children: [
          { label: 'Orders', href: '/archive/orders', icon: ShoppingCart, permissions: ['orders.view_prf', 'orders.view_pro'] },
          { label: 'Stock', href: '/archive/inventory', icon: Warehouse, permissions: ['inventory.view_stocktransaction', 'inventory.view_stocktransfer'] },
          { label: 'Lube bays', href: '/archive/lubebays', icon: Car, permissions: ['lubebays.view_lubebayservicetransaction', 'lubebays.view_lubebaytransaction', 'lubebays.view_lubebayexpense'] },
          { label: 'Customers', href: '/archive/customers', icon: Users, permissions: ['customers.view_customertransaction'] },
          { label: 'Accounts', href: '/archive/accounts', icon: BookOpen, permissions: ['accounts.view_expense', 'accounts.view_journalentry'] },
          { label: 'Substore records', href: '/archive/substores', icon: Archive, permissions: ['substores.view_substoretransaction', 'substores.view_substorestocktransaction'] },
        ],
      },
    ],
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
const LEAD_ORDER = ['OUTLETS', 'STOCK', 'PEOPLE', 'FINANCE', 'SALES', 'PURCHASING']

const filterNavigationSections = (sections: typeof navigationSections, userPermissions: Set<string>) => {
  const visible = sections
    .map(section => ({
      ...section,
      items: filterNavigation(section.items, userPermissions),
    }))
    .filter(section => section.items.length > 0)
  const leads = (s: NavSection) => !!s.lead?.some(p => userPermissions.has(p))
  // Someone who leads every group (an admin) keeps the standard order.
  if (visible.every(s => !s.lead || leads(s))) return visible
  // Many roles also hold order permissions; the more specific job wins the top spot.
  const rank = (s: NavSection) => LEAD_ORDER.indexOf(s.title)
  return [...visible.filter(leads).sort((a, b) => rank(a) - rank(b)), ...visible.filter(s => !leads(s))]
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

  // The one menu link for this page: the longest href that matches it, across the whole menu
  // (/accounts must not light up on /accounts/lodgements). A parent is active when it holds it.
  const matchesPath = (href: string) => pathname === href || pathname.startsWith(href + '/')
  const activeHref = useMemo(() => {
    const all: NavItem[] = []
    const walk = (items: NavItem[]) => items.forEach((i) => { all.push(i); if (i.children) walk(i.children) })
    walk(navigation)
    navigationSections.forEach((sec) => walk(sec.items))
    return all.filter((i) => matchesPath(i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  const renderNavItem = (item: NavItem, depth = 0, _siblings: NavItem[] = []) => {
    const isActive = !!activeHref && (item.href === activeHref || !!item.children?.some((c) => c.href === activeHref))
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
            href={hasChildren && !collapsed ? '#' : item.href}
            aria-label={collapsed && depth === 0 ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-md transition-all duration-200",
              isActive
                ? "bg-mofad-green text-white"
                : "text-gray-700 hover:bg-gray-100",
              depth > 0 && "pl-10 py-2 text-sm"
            )}
            onClick={(e) => hasChildren && !collapsed && e.preventDefault()}
          >
            {/* Count on the icon when the menu is collapsed */}
            {collapsed && depth === 0 && item.badge && (
              <span className="absolute right-1.5 top-1 min-w-[16px] rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-4 text-white">
                {item.badge}
              </span>
            )}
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
            {item.children?.map((child) => renderNavItem(child, depth + 1, item.children))}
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
          {navWithCounts.map((item) => renderNavItem(item, 0, navWithCounts))}

          {/* Render sectioned navigation */}
          {filteredNavigationSections.map((section, sectionIndex) => (
            <div key={section.title} className={cn(collapsed ? "mt-3 border-t border-gray-100 pt-3" : "mt-6", !collapsed && sectionIndex === 0 && "mt-5")}>
              {/* Section Header */}
              <div className={cn("px-3 mb-2", collapsed && "sr-only")}>
                <h3 className="text-[11px] font-semibold text-mofad-green uppercase tracking-wider">
                  {section.title}
                </h3>
              </div>

              {/* Section Items */}
              <div>
                {section.items.map((item: NavItem) => renderNavItem(item, 0, section.items))}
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