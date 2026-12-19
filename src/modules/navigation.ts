import {
  Activity,
  Archive,
  ArrowLeftRight,
  Banknote,
  Boxes,
  Barcode,
  Building2,
  PieChart,
  ClipboardList,
  Coins,
  CreditCard,
  FileBarChart,
  FileSpreadsheet,
  Globe2,
  DatabaseBackup,
  Inbox,
  BellRing,
  ExternalLink,
  HandCoins,
  LayoutDashboard,
  LayoutGrid,
  Package,
  PackageSearch,
  Receipt,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Palette,
  Settings2,
  ShieldCheck,
  ScrollText,
  ShoppingCart,
  Store,
  Tags,
  Truck,
  Users,
  UsersRound,
  Warehouse,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { ModuleKey } from '../lib/permissions'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  module: ModuleKey
  description: string
}

export interface NavGroup {
  label: string
  icon: LucideIcon
  items: NavItem[]
}

export const navigation: NavGroup[] = [
  {
    label: 'Overview',
    icon: LayoutDashboard,
    items: [
      {
        label: 'Dashboard',
        to: '/dashboard',
        icon: LayoutDashboard,
        module: 'dashboard',
        description: 'Business pulse, setup progress and recent team activity.',
      },
    ],
  },
  {
    label: 'Selling',
    icon: ShoppingCart,
    items: [
      {
        label: 'POS Terminal',
        to: '/pos',
        icon: ShoppingCart,
        module: 'pos',
        description: 'Full-screen counter with barcode scanning, hold bills and instant payment.',
      },
      {
        label: 'Sales & Invoices',
        to: '/sales',
        icon: Receipt,
        module: 'sales',
        description: 'Every invoice, payment status and due balance in one ledger.',
      },
      {
        label: 'Returns & Exchange',
        to: '/sales/returns',
        icon: RotateCcw,
        module: 'sales',
        description: 'Exchange, wastage exchange, refunds and product returns.',
      },
      {
        label: 'Due Collection',
        to: '/sales/collections',
        icon: HandCoins,
        module: 'sales',
        description: 'Collect customer dues and record advance deposits.',
      },
    ],
  },
  {
    label: 'Catalogue',
    icon: Package,
    items: [
      {
        label: 'Products',
        to: '/products',
        icon: Package,
        module: 'catalog',
        description: 'Product master with cost, price, tax, variants and reorder levels.',
      },
      {
        label: 'Categories & Units',
        to: '/categories',
        icon: Tags,
        module: 'catalog',
        description: 'Group products, define units of measure and brands.',
      },
      {
        label: 'Barcode Studio',
        to: '/barcode',
        icon: Barcode,
        module: 'catalog',
        description: 'Generate and assign barcodes, print labels in bulk.',
      },
    ],
  },
  {
    label: 'Purchasing',
    icon: Truck,
    items: [
      {
        label: 'Purchase Vouchers',
        to: '/purchases',
        icon: ClipboardList,
        module: 'purchases',
        description: 'Supplier-wise purchase vouchers with receiving and dues tracking.',
      },
      {
        label: 'Supplier Payments',
        to: '/purchases/payments',
        icon: CreditCard,
        module: 'purchases',
        description: 'Settle supplier dues or record advance payments.',
      },
      {
        label: 'Purchase Returns',
        to: '/purchases/returns',
        icon: ArrowLeftRight,
        module: 'purchases',
        description: 'Return damaged or excess goods and adjust supplier balance.',
      },
    ],
  },
  {
    label: 'Inventory',
    icon: Warehouse,
    items: [
      {
        label: 'Stock on Hand',
        to: '/inventory',
        icon: Boxes,
        module: 'inventory',
        description: 'Branch-wise stock on hand, valuation and movement.',
      },
      {
        label: 'Stock Transfers',
        to: '/inventory/transfers',
        icon: Truck,
        module: 'inventory',
        description: 'Move stock between outlets and the central warehouse.',
      },
      {
        label: 'Damage Entry',
        to: '/inventory/damages',
        icon: Archive,
        module: 'inventory',
        description: 'Write off damaged goods with reason and approval trail.',
      },
      {
        label: 'Stock Counts',
        to: '/inventory/counts',
        icon: PackageSearch,
        module: 'inventory',
        description: 'Physical counts with variance review and adjustments.',
      },
    ],
  },
  {
    label: 'Relationships',
    icon: UsersRound,
    items: [
      {
        label: 'Customers',
        to: '/customers',
        icon: UsersRound,
        module: 'customers',
        description: 'Customer profiles, credit limits, dues and purchase history.',
      },
      {
        label: 'Suppliers',
        to: '/suppliers',
        icon: Store,
        module: 'suppliers',
        description: 'Supplier directory with payables and supply history.',
      },
    ],
  },
  {
    label: 'Finance',
    icon: Wallet,
    items: [
      {
        label: 'Chart of Accounts',
        to: '/accounts',
        icon: LayoutGrid,
        module: 'accounts',
        description: 'Assets, liabilities, equity, income and expense heads with live balances.',
      },
      {
        label: 'Journal Vouchers',
        to: '/accounts/journal',
        icon: FileSpreadsheet,
        module: 'accounts',
        description: 'Double-entry journal, contra and adjustment vouchers.',
      },
      {
        label: 'Expenses',
        to: '/accounts/expenses',
        icon: TrendingDown,
        module: 'accounts',
        description: 'Rent, salaries, utilities and running costs posted to the ledger.',
      },
      {
        label: 'Other Income',
        to: '/accounts/income',
        icon: TrendingUp,
        module: 'accounts',
        description: 'Non-sales income such as rent received, scrap and commission.',
      },
      {
        label: 'Bank & Cash',
        to: '/accounts/banks',
        icon: Banknote,
        module: 'accounts',
        description: 'Cash drawers and bank accounts with transfers and running balances.',
      },
      {
        label: 'Financial Reports',
        to: '/accounts/reports',
        icon: PieChart,
        module: 'accounts',
        description: 'Trial balance, income statement, balance sheet, ledger and ageing.',
      },
    ],
  },
  {
    label: 'Insights',
    icon: FileBarChart,
    items: [
      {
        label: 'Sales Report',
        to: '/reports',
        icon: FileBarChart,
        module: 'reports',
        description: 'Daily takings, payment mix, cashier and product performance, VAT position.',
      },
      {
        label: 'Purchase Report',
        to: '/reports/purchases',
        icon: Truck,
        module: 'reports',
        description: 'Supplier-wise purchases, input VAT, returns and payments.',
      },
      {
        label: 'Stock Report',
        to: '/reports/stock',
        icon: Boxes,
        module: 'reports',
        description: 'Valuation, low stock, movement by type and slow movers.',
      },
      {
        label: 'Cash & Shifts',
        to: '/reports/cash',
        icon: Banknote,
        module: 'reports',
        description: 'Drawer and bank movements, shift reconciliation, expenses paid.',
      },
      {
        label: 'Party Statements',
        to: '/reports/statements',
        icon: ScrollText,
        module: 'reports',
        description: 'Running customer and supplier statements with opening and closing.',
      },
    ],
  },
  {
    label: 'Website',
    icon: Globe2,
    items: [
      {
        label: 'Website Content',
        to: '/website',
        icon: Globe2,
        module: 'website',
        description: 'Publish notices, events, gallery photos and public team profiles.',
      },
      {
        label: 'Contact Inbox',
        to: '/website/messages',
        icon: Inbox,
        module: 'website',
        description: 'Messages sent from the public contact form, with reply tracking.',
      },
      {
        label: 'Notifications',
        to: '/website/notifications',
        icon: BellRing,
        module: 'website',
        description: 'Due reminders, receipts and low stock alerts, written and sent in one place.',
      },
      {
        label: 'Public Website',
        to: '/site',
        icon: ExternalLink,
        module: 'website',
        description: 'The customer-facing site: noticeboard, events, gallery, team and contact.',
      },
    ],
  },
  {
    label: 'System',
    icon: Settings2,
    items: [
      {
        label: 'Backup & exports',
        to: '/backup',
        icon: DatabaseBackup,
        module: 'settings',
        description: 'Snapshots, scheduled copies, CSV exports and website restore.',
      },
      {
        label: 'Appearance',
        to: '/appearance',
        icon: Palette,
        module: 'settings',
        description: 'Theme, accent colour, density and receipt print format.',
      },
      {
        label: 'Business Settings',
        to: '/settings',
        icon: Settings2,
        module: 'settings',
        description: 'Business identity, currency, tax and document numbering.',
      },
      {
        label: 'Team & Staff',
        to: '/team',
        icon: Users,
        module: 'team',
        description: 'Staff accounts, roles, branch assignment and access control.',
      },
      {
        label: 'Branches',
        to: '/branches',
        icon: Building2,
        module: 'settings',
        description: 'Outlets and warehouses with their own stock and registers.',
      },
      {
        label: 'Activity Log',
        to: '/activity',
        icon: Activity,
        module: 'activity',
        description: 'Who changed what, and when: the audit trail.',
      },
      {
        label: 'My Profile',
        to: '/profile',
        icon: ShieldCheck,
        module: 'profile',
        description: 'Your details, password and session security.',
      },
    ],
  },
]

export const allNavItems = navigation.flatMap((group) => group.items)
