import type { UserRole } from './types'

export type ModuleKey =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'catalog'
  | 'partners'
  | 'accounts'
  | 'reports'
  | 'website'
  | 'settings'
  | 'team'
  | 'activity'
  | 'profile'

const matrix: Record<UserRole, ModuleKey[]> = {
  admin: [
    'dashboard', 'pos', 'sales', 'purchases', 'inventory', 'catalog', 'partners',
    'accounts', 'reports', 'website', 'settings', 'team', 'activity', 'profile',
  ],
  manager: [
    'dashboard', 'pos', 'sales', 'purchases', 'inventory', 'catalog', 'partners',
    'reports', 'website', 'team', 'activity', 'profile',
  ],
  accountant: ['dashboard', 'sales', 'purchases', 'accounts', 'reports', 'profile'],
  cashier: ['dashboard', 'pos', 'sales', 'partners', 'profile'],
  storekeeper: ['dashboard', 'purchases', 'inventory', 'catalog', 'reports', 'profile'],
}

export function can(role: UserRole | null | undefined, module: ModuleKey) {
  if (!role) return false
  return matrix[role].includes(module)
}

export function modulesForRole(role: UserRole | null | undefined) {
  return role ? matrix[role] : []
}

export const permissionSummary: Record<UserRole, string[]> = {
  admin: [
    'Everything across every module',
    'Manage staff, roles and branches',
    'Business settings, tax and numbering',
    'Approve backdated and cancelled vouchers',
  ],
  manager: [
    'Run POS and sales operations',
    'Purchasing, receiving and stock control',
    'Customers, suppliers and team rosters',
    'Operational and sales reporting',
  ],
  accountant: [
    'Chart of accounts and journal entries',
    'Bank, cash and voucher posting',
    'Financial statements and tax reports',
    'Read-only sales and purchasing data',
  ],
  cashier: [
    'POS terminal and barcode selling',
    'Create invoices and take payment',
    'Customer directory and due collection',
    'Print and reprint receipts',
  ],
  storekeeper: [
    'Product catalogue and barcodes',
    'Receive goods and adjust stock',
    'Stock transfers, counts and damages',
    'Stock valuation and movement reports',
  ],
}
