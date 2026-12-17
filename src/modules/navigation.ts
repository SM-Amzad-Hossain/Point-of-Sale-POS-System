import {
  Activity,
  Archive,
  ArrowLeftRight,
  BadgeDollarSign,
  Banknote,
  Barcode,
  Boxes,
  Building2,
  ChartPie,
  ClipboardList,
  Coins,
  CreditCard,
  FileBarChart,
  FileSpreadsheet,
  Gauge,
  Globe2,
  HandCoins,
  LayoutDashboard,
  LayoutGrid,
  Package,
  PackageSearch,
  Receipt,
  RotateCcw,
  ScrollText,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  Store,
  Tags,
  Truck,
  Users,
  UsersRound,
  Warehouse,
  type LucideIcon,
} from 'lucide-react'
import type { ModuleKey } from '../lib/permissions'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  module: ModuleKey
  phase: number
  status: 'live' | 'soon'
  description: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const navigation: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        label: 'Dashboard',
        to: '/dashboard',
        icon: LayoutDashboard,
        module: 'dashboard',
        phase: 1,
        status: 'live',
        description: 'Business pulse, setup progress and recent team activity.',
      },
    ],
  },
  {
    label: 'Selling',
    items: [
      {
        label: 'POS Terminal',
        to: '/pos',
        icon: ShoppingCart,
        module: 'pos',
        phase: 4,
        status: 'live',
        description: 'Full-screen counter with barcode scanning, hold bills and instant payment.',
      },
      {
        label: 'Sales & Invoices',
        to: '/sales',
        icon: Receipt,
        module: 'sales',
        phase: 4,
        status: 'live',
        description: 'Every invoice, payment status and due balance in one ledger.',
      },
      {
        label: 'Returns & Exchange',
        to: '/sales/returns',
        icon: RotateCcw,
        module: 'sales',
        phase: 4,
        status: 'live',
        description: 'Exchange, wastage exchange, refunds and product returns.',
      },
      {
        label: 'Due Collection',
        to: '/sales/collections',
        icon: HandCoins,
        module: 'sales',
        phase: 4,
        status: 'live',
        description: 'Collect customer dues and record advance deposits.',
      },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      {
        label: 'Products',
        to: '/products',
        icon: Package,
        module: 'catalog',
        phase: 2,
        status: 'live',
        description: 'Product master with cost, price, tax, variants and reorder levels.',
      },
      {
        label: 'Categories & Units',
        to: '/categories',
        icon: Tags,
        module: 'catalog',
        phase: 2,
        status: 'live',
        description: 'Group products, define units of measure and brands.',
      },
      {
        label: 'Barcode Studio',
        to: '/barcode',
        icon: Barcode,
        module: 'catalog',
        phase: 2,
        status: 'live',
        description: 'Generate and assign barcodes, print labels in bulk.',
      },
    ],
  },
  {
    label: 'Purchasing',
    items: [
      {
        label: 'Purchase Vouchers',
        to: '/purchases',
        icon: ClipboardList,
        module: 'purchases',
        phase: 3,
        status: 'live',
        description: 'Supplier-wise purchase vouchers with receiving and dues tracking.',
      },
      {
        label: 'Supplier Payments',
        to: '/purchases/payments',
        icon: CreditCard,
        module: 'purchases',
        phase: 3,
        status: 'live',
        description: 'Settle supplier dues or record advance payments.',
      },
      {
        label: 'Purchase Returns',
        to: '/purchases/returns',
        icon: ArrowLeftRight,
        module: 'purchases',
        phase: 3,
        status: 'live',
        description: 'Return damaged or excess goods and adjust supplier balance.',
      },
    ],
  },
  {
    label: 'Inventory',
    items: [
      {
        label: 'Stock on Hand',
        to: '/inventory',
        icon: Boxes,
        module: 'inventory',
        phase: 3,
        status: 'live',
        description: 'Branch-wise stock on hand, valuation and movement.',
      },
      {
        label: 'Stock Transfers',
        to: '/inventory/transfers',
        icon: Truck,
        module: 'inventory',
        phase: 3,
        status: 'live',
        description: 'Move stock between outlets and the central warehouse.',
      },
      {
        label: 'Damage Entry',
        to: '/inventory/damages',
        icon: Archive,
        module: 'inventory',
        phase: 3,
        status: 'live',
        description: 'Write off damaged goods with reason and approval trail.',
      },
      {
        label: 'Stock Counts',
        to: '/inventory/counts',
        icon: PackageSearch,
        module: 'inventory',
        phase: 3,
        status: 'live',
        description: 'Physical counts with variance review and adjustments.',
      },
    ],
  },
  {
    label: 'Relationships',
    items: [
      {
        label: 'Customers',
        to: '/customers',
        icon: UsersRound,
        module: 'customers',
        phase: 2,
        status: 'live',
        description: 'Customer profiles, credit limits, dues and purchase history.',
      },
      {
        label: 'Suppliers',
        to: '/suppliers',
        icon: Store,
        module: 'suppliers',
        phase: 2,
        status: 'live',
        description: 'Supplier directory with payables and supply history.',
      },
      {
        label: 'Team & Staff',
        to: '/team',
        icon: Users,
        module: 'team',
        phase: 1,
        status: 'live',
        description: 'Staff accounts, roles, branch assignment and access control.',
      },
      {
        label: 'Branches',
        to: '/branches',
        icon: Building2,
        module: 'settings',
        phase: 1,
        status: 'live',
        description: 'Outlets and warehouses with their own stock and registers.',
      },
    ],
  },
  {
    label: 'Finance',
    items: [
      {
        label: 'Chart of Accounts',
        to: '/accounts',
        icon: LayoutGrid,
        module: 'accounts',
        phase: 5,
        status: 'soon',
        description: 'Assets, liabilities, income and expense heads.',
      },
      {
        label: 'Journal Vouchers',
        to: '/accounts/journal',
        icon: FileSpreadsheet,
        module: 'accounts',
        phase: 5,
        status: 'soon',
        description: 'Double-entry journal, contra and adjustment vouchers.',
      },
      {
        label: 'Bank & Cash',
        to: '/accounts/banks',
        icon: Banknote,
        module: 'accounts',
        phase: 5,
        status: 'soon',
        description: 'Cash drawers and bank accounts with running balances.',
      },
    ],
  },
  {
    label: 'Insights',
    items: [
      {
        label: 'Reports',
        to: '/reports',
        icon: FileBarChart,
        module: 'reports',
        phase: 6,
        status: 'soon',
        description: 'Sales, purchase, stock, cash and due reports with export.',
      },
      {
        label: 'Profit & Loss',
        to: '/reports/profit-loss',
        icon: ChartPie,
        module: 'reports',
        phase: 6,
        status: 'soon',
        description: 'Period income and expenditure with margin analysis.',
      },
      {
        label: 'Balance Sheet',
        to: '/reports/balance-sheet',
        icon: ScrollText,
        module: 'reports',
        phase: 6,
        status: 'soon',
        description: 'Assets, liabilities and equity at any point in time.',
      },
    ],
  },
  {
    label: 'Website',
    items: [
      {
        label: 'Public Website',
        to: '/website',
        icon: Globe2,
        module: 'website',
        phase: 7,
        status: 'soon',
        description: 'Noticeboard, events, gallery, employee profiles and contact form.',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        label: 'Business Settings',
        to: '/settings',
        icon: Settings2,
        module: 'settings',
        phase: 1,
        status: 'live',
        description: 'Business identity, currency, tax and document numbering.',
      },
      {
        label: 'Activity Log',
        to: '/activity',
        icon: Activity,
        module: 'activity',
        phase: 1,
        status: 'live',
        description: 'Who changed what, and when — the audit trail.',
      },
      {
        label: 'My Profile',
        to: '/profile',
        icon: ShieldCheck,
        module: 'profile',
        phase: 1,
        status: 'live',
        description: 'Your details, password and session security.',
      },
    ],
  },
]

export const allNavItems = navigation.flatMap((group) => group.items)

export const phases = [
  {
    number: 1,
    title: 'Foundation & access control',
    summary: 'Auth, roles, branches, business settings, audit trail and the app shell.',
    icon: Gauge,
  },
  {
    number: 2,
    title: 'Catalogue & partners',
    summary: 'Products, categories, units, barcodes, customers and suppliers.',
    icon: Package,
  },
  {
    number: 3,
    title: 'Purchasing & inventory',
    summary: 'Purchase vouchers, receiving, transfers, damages and stock valuation.',
    icon: Warehouse,
  },
  {
    number: 4,
    title: 'Sales & POS terminal',
    summary: 'Barcode counter, invoicing, dues, advances and returns.',
    icon: BadgeDollarSign,
  },
  {
    number: 5,
    title: 'Accounts & finance',
    summary: 'Chart of accounts, journals, banks, payables and receivables.',
    icon: Coins,
  },
  {
    number: 6,
    title: 'Reports & statements',
    summary: 'Daily, stock, sales, purchase, P&L and balance sheet reporting.',
    icon: FileBarChart,
  },
  {
    number: 7,
    title: 'Public website & messaging',
    summary: 'Noticeboard, events, gallery, employee profiles, contact and notifications.',
    icon: Globe2,
  },
]
