import type { UserRole } from './types'

export type ModuleKey =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'catalog'
  | 'customers'
  | 'suppliers'
  | 'accounts'
  | 'reports'
  | 'website'
  | 'settings'
  | 'team'
  | 'website'
  | 'activity'
  | 'profile'

const matrix: Record<UserRole, ModuleKey[]> = {
  admin: [
    'dashboard', 'pos', 'sales', 'purchases', 'inventory', 'catalog', 'customers',
    'suppliers', 'accounts', 'reports', 'website', 'settings', 'team', 'activity', 'profile',
  ],
  manager: [
    'dashboard', 'pos', 'sales', 'purchases', 'inventory', 'catalog', 'customers',
    'suppliers', 'accounts', 'reports', 'website', 'team', 'activity', 'profile',
  ],
  accountant: [
    'dashboard', 'sales', 'purchases', 'customers', 'suppliers', 'accounts', 'reports', 'profile',
  ],
  cashier: ['dashboard', 'pos', 'sales', 'customers', 'profile'],
  storekeeper: ['dashboard', 'purchases', 'inventory', 'catalog', 'suppliers', 'reports', 'profile'],
}

export function can(role: UserRole | null | undefined, module: ModuleKey) {
  if (!role) return false
  return matrix[role].includes(module)
}

export type WriteArea =
  | 'catalog'
  | 'customers'
  | 'suppliers'
  | 'purchases'
  | 'inventory'
  | 'sales'
  | 'finance'
  | 'finance_admin'
  | 'settings'
  | 'team'
  | 'website'

const writeMatrix: Record<WriteArea, UserRole[]> = {
  catalog: ['admin', 'manager', 'storekeeper'],
  customers: ['admin', 'manager', 'cashier'],
  suppliers: ['admin', 'manager', 'storekeeper'],
  purchases: ['admin', 'manager', 'storekeeper'],
  inventory: ['admin', 'manager', 'storekeeper'],
  sales: ['admin', 'manager', 'cashier'],
  finance: ['admin', 'manager', 'accountant'],
  finance_admin: ['admin', 'manager'],
  settings: ['admin'],
  team: ['admin'],
  website: ['admin', 'manager'],
}

/** Write rights are narrower than view rights — mirrors the RLS policies exactly. */
export function canWrite(role: UserRole | null | undefined, area: WriteArea) {
  if (!role) return false
  return writeMatrix[area].includes(role)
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
    'Cash, bank, expenses and voucher posting',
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
