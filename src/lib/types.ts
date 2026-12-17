export type UserRole = 'admin' | 'manager' | 'accountant' | 'cashier' | 'storekeeper'

export type BranchKind = 'head_office' | 'outlet' | 'warehouse'

export interface AppSettings {
  id: boolean
  business_name: string
  legal_name: string | null
  logo_url: string | null
  currency_code: string
  currency_symbol: string
  timezone: string
  address: string | null
  phone: string | null
  email: string | null
  website: string | null
  vat_enabled: boolean
  vat_percent: number
  invoice_prefix: string
  purchase_prefix: string
  low_stock_threshold: number
  fiscal_year_start_month: number
  receipt_footer: string | null
  created_at: string
  updated_at: string
}

export interface Branch {
  id: string
  name: string
  code: string
  kind: BranchKind
  address: string | null
  phone: string | null
  is_main: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Profile {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  avatar_url: string | null
  role: UserRole
  designation: string | null
  branch_id: string | null
  employee_code: string | null
  is_active: boolean
  last_login_at: string | null
  created_at: string
  updated_at: string
}

export interface AuditLog {
  id: number
  user_id: string | null
  user_email: string | null
  action: string
  entity: string | null
  entity_id: string | null
  details: Record<string, unknown>
  created_at: string
}

export interface BranchInput {
  name: string
  code: string
  kind: BranchKind
  address?: string | null
  phone?: string | null
  is_main?: boolean
  is_active?: boolean
}
