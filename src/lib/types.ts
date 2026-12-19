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
  theme_mode: 'light' | 'dark' | 'system'
  accent_color: 'emerald' | 'blue' | 'violet' | 'amber' | 'rose'
  ui_density: 'comfortable' | 'compact'
  reduce_motion: boolean
  print_paper: '58mm' | '80mm' | 'a4'
  print_font_size: number
  print_header_note: string | null
  print_show_logo: boolean
  print_show_tax: boolean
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

export interface ProductCategory {
  id: string
  name: string
  parent_id: string | null
  description: string | null
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface Brand {
  id: string
  name: string
  logo_url: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Unit {
  id: string
  name: string
  short_name: string
  allow_decimal: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Product {
  id: string
  sku: string | null
  barcode: string | null
  name: string
  description: string | null
  category_id: string | null
  brand_id: string | null
  unit_id: string | null
  cost_price: number
  selling_price: number
  wholesale_price: number | null
  vat_percent: number
  reorder_level: number
  image_url: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type CustomerType = 'retail' | 'wholesale'

export interface Customer {
  id: string
  code: string | null
  name: string
  phone: string | null
  email: string | null
  address: string | null
  customer_type: CustomerType
  credit_limit: number
  opening_balance: number
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Supplier {
  id: string
  code: string | null
  name: string
  contact_person: string | null
  phone: string | null
  email: string | null
  address: string | null
  opening_balance: number
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type DocumentStatus = 'draft' | 'received' | 'posted' | 'cancelled'

export type StockMovementType =
  | 'opening'
  | 'purchase'
  | 'purchase_return'
  | 'transfer_in'
  | 'transfer_out'
  | 'damage'
  | 'adjustment'
  | 'sale'
  | 'sale_return'

export type PaymentMethod = 'cash' | 'bank' | 'mobile' | 'cheque'

export interface PurchaseOrder {
  id: string
  order_no: string
  supplier_id: string
  branch_id: string
  status: DocumentStatus
  order_date: string
  received_at: string | null
  subtotal: number
  discount: number
  vat_percent: number
  vat_amount: number
  total: number
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface PurchaseOrderItem {
  id: string
  order_id: string
  product_id: string
  quantity: number
  unit_cost: number
  line_total: number
}

export interface PurchaseOrderBalance {
  id: string
  order_no: string
  supplier_id: string
  branch_id: string
  status: DocumentStatus
  total: number
  paid: number
  due: number
}

export interface SupplierPayment {
  id: string
  payment_no: string
  supplier_id: string
  branch_id: string
  purchase_order_id: string | null
  amount: number
  method: PaymentMethod
  reference: string | null
  paid_at: string
  note: string | null
  created_at: string
}

export interface PurchaseReturn {
  id: string
  return_no: string
  supplier_id: string
  branch_id: string
  purchase_order_id: string | null
  status: DocumentStatus
  return_date: string
  total: number
  reason: string | null
  created_at: string
}

export interface PurchaseReturnItem {
  id: string
  return_id: string
  product_id: string
  quantity: number
  unit_cost: number
  line_total: number
}

export interface StockTransfer {
  id: string
  transfer_no: string
  from_branch_id: string
  to_branch_id: string
  status: DocumentStatus
  transfer_date: string
  total_value: number
  note: string | null
  created_at: string
}

export interface StockTransferItem {
  id: string
  transfer_id: string
  product_id: string
  quantity: number
  unit_cost: number
  line_total: number
}

export interface DamageEntry {
  id: string
  damage_no: string
  branch_id: string
  status: DocumentStatus
  damage_date: string
  reason: string
  total_cost: number
  notes: string | null
  created_at: string
}

export interface DamageEntryItem {
  id: string
  damage_id: string
  product_id: string
  quantity: number
  unit_cost: number
  line_total: number
}

export interface StockCount {
  id: string
  count_no: string
  branch_id: string
  status: DocumentStatus
  count_date: string
  total_variance_value: number
  note: string | null
  created_at: string
}

export interface StockCountItem {
  id: string
  count_id: string
  product_id: string
  system_qty: number
  counted_qty: number
  variance: number
  unit_cost: number
  variance_value: number
}

export interface StockOnHand {
  branch_id: string
  product_id: string
  quantity: number
  avg_cost: number
  stock_value: number
}

export interface SupplierBalance {
  supplier_id: string
  code: string | null
  name: string
  opening_balance: number
  purchases: number
  payments: number
  returns: number
  balance: number
}

export interface StockMovement {
  id: number
  branch_id: string
  product_id: string
  quantity: number
  unit_cost: number
  movement_type: StockMovementType
  reference_type: string | null
  reference_id: string | null
  reference_no: string | null
  note: string | null
  created_at: string
}

export type SaleStatus = 'completed' | 'voided'

export type ReturnType = 'refund' | 'exchange' | 'wastage'

export interface Sale {
  id: string
  invoice_no: string
  branch_id: string
  customer_id: string | null
  cashier_id: string | null
  shift_id: string | null
  status: SaleStatus
  sold_at: string
  subtotal: number
  discount: number
  vat_percent: number
  vat_amount: number
  total: number
  notes: string | null
  voided_at: string | null
  void_reason: string | null
  created_by: string | null
  created_at: string
}

export interface SaleBalance extends Sale {
  paid: number
  due: number
}

export interface SaleItem {
  id: string
  sale_id: string
  product_id: string
  quantity: number
  unit_price: number
  unit_cost: number
  discount: number
  line_total: number
}

export interface SalePayment {
  id: string
  sale_id: string
  method: string
  amount: number
  reference: string | null
  paid_at: string
}

export interface SalesReturn {
  id: string
  return_no: string
  sale_id: string | null
  branch_id: string
  customer_id: string | null
  shift_id: string | null
  return_type: ReturnType
  return_date: string
  restock: boolean
  total: number
  applied_to_due: number
  refund_amount: number
  refund_method: string | null
  note: string | null
  status: string
  created_by: string | null
  created_at: string
}

export interface SalesReturnItem {
  id: string
  return_id: string
  product_id: string
  quantity: number
  unit_price: number
  unit_cost: number
  line_total: number
}

export interface CustomerPayment {
  id: string
  receipt_no: string
  customer_id: string
  branch_id: string | null
  sale_id: string | null
  shift_id: string | null
  amount: number
  method: string
  reference: string | null
  received_at: string
  note: string | null
  created_by: string | null
  created_at: string
}

export interface CustomerBalance {
  customer_id: string
  code: string | null
  name: string
  phone: string | null
  customer_type: string
  credit_limit: number
  opening_balance: number
  sales_total: number
  sales_due: number
  payments: number
  return_credits: number
  balance: number
}

export interface CashShift {
  id: string
  shift_no: string
  branch_id: string
  opened_by: string | null
  opened_at: string
  opening_float: number
  closed_by: string | null
  closed_at: string | null
  closing_amount: number | null
  expected_amount: number | null
  difference: number | null
  status: 'open' | 'closed'
  note: string | null
  created_at: string
}

export interface CashShiftSummary extends CashShift {
  cash_sales: number
  cash_receipts: number
  cash_refunds: number
  expected_cash: number
}

export interface HeldBill {
  id: string
  branch_id: string
  customer_id: string | null
  label: string | null
  items: { product_id: string; quantity: number; unit_price: number; discount?: number }[]
  discount: number
  vat_percent: number
  note: string | null
  created_by: string | null
  created_at: string
}
