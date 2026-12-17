import { supabase } from './supabase'

export type DatasetKey = 'website' | 'catalog' | 'sales' | 'purchasing' | 'finance' | 'settings' | 'full'

export interface DatasetDefinition {
  key: DatasetKey
  label: string
  description: string
  tables: string[]
}

/** Ordered so that parents come before children when a snapshot is restored. */
export const datasets: DatasetDefinition[] = [
  {
    key: 'website',
    label: 'Website content',
    description: 'Notices, events, gallery, public team, inbox, notifications and schedules.',
    tables: [
      'notices',
      'events',
      'gallery_albums',
      'gallery_photos',
      'website_team',
      'contact_messages',
      'notification_templates',
      'notification_queue',
      'export_schedules',
    ],
  },
  {
    key: 'catalog',
    label: 'Catalogue & partners',
    description: 'Products, categories, brands, units, customers and suppliers.',
    tables: ['product_categories', 'brands', 'units', 'products', 'customers', 'suppliers'],
  },
  {
    key: 'sales',
    label: 'Sales',
    description: 'Invoices, lines, tenders, returns, receipts and cash shifts.',
    tables: ['sales', 'sale_items', 'sale_payments', 'sales_returns', 'sales_return_items', 'customer_payments', 'cash_shifts'],
  },
  {
    key: 'purchasing',
    label: 'Purchasing & stock',
    description: 'Purchase vouchers, returns, payments, stock movements, transfers, damages and counts.',
    tables: [
      'purchase_orders',
      'purchase_order_items',
      'purchase_returns',
      'purchase_return_items',
      'supplier_payments',
      'stock_movements',
      'stock_transfers',
      'stock_transfer_items',
      'damage_entries',
      'damage_entry_items',
      'stock_counts',
      'stock_count_items',
    ],
  },
  {
    key: 'finance',
    label: 'Accounts',
    description: 'Chart of accounts, vouchers, their lines, expenses, income and bank accounts.',
    tables: ['accounts', 'journal_entries', 'journal_lines', 'expenses', 'incomes', 'bank_accounts'],
  },
  {
    key: 'settings',
    label: 'Business & staff',
    description: 'Business identity, branches, staff profiles, counters and the activity log.',
    tables: ['app_settings', 'branches', 'profiles', 'code_counters', 'audit_logs'],
  },
]

datasets.push({
  key: 'full',
  label: 'Everything',
  description: 'Every dataset above, in dependency order.',
  tables: datasets.flatMap((dataset) => dataset.tables),
})

export function tablesFor(key: DatasetKey) {
  return datasets.find((dataset) => dataset.key === key)?.tables ?? []
}

const PAGE_SIZE = 1000

async function fetchAllRows(table: string) {
  const rows: Record<string, unknown>[] = []
  let from = 0
  for (;;) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(`${table}: ${error.message}`)
    const batch = (data ?? []) as Record<string, unknown>[]
    rows.push(...batch)
    if (batch.length < PAGE_SIZE) break
    from += PAGE_SIZE
  }
  return rows
}

export async function fetchTableForCsv(table: string) {
  return fetchAllRows(table)
}

export interface Snapshot {
  meta: {
    app: 'nexus-pos'
    dataset: DatasetKey
    created_at: string
    tables: { table: string; rows: number }[]
  }
  data: Record<string, Record<string, unknown>[]>
}

export async function buildSnapshot(key: DatasetKey, onProgress?: (label: string) => void): Promise<Snapshot> {
  const tables = tablesFor(key)
  const data: Record<string, Record<string, unknown>[]> = {}
  const counts: { table: string; rows: number }[] = []

  for (const table of tables) {
    onProgress?.(table)
    const rows = await fetchAllRows(table)
    data[table] = rows
    counts.push({ table, rows: rows.length })
  }

  return { meta: { app: 'nexus-pos', dataset: key, created_at: new Date().toISOString(), tables: counts }, data }
}

export function downloadJson(snapshot: Snapshot, filename: string) {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
  triggerDownload(blob, filename.endsWith('.json') ? filename : `${filename}.json`)
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (rows.length === 0) return ''
  const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))))
  const escape = (value: unknown) => {
    if (value === null || value === undefined) return ''
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const lines = [headers.join(',')]
  for (const row of rows) lines.push(headers.map((header) => escape(row[header])).join(','))
  return lines.join('\r\n')
}

export function downloadCsv(rows: Record<string, unknown>[], filename: string) {
  if (!rows.length) throw new Error('There is nothing to export in that table yet')
  const csv = `\ufeff${toCsv(rows)}`
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function stamp(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
}

export function nextRun(frequency: 'daily' | 'weekly' | 'monthly', lastRunAt: string | null) {
  if (!lastRunAt) return { due: true, label: 'Never run — due now' }
  const last = new Date(lastRunAt)
  const next = new Date(last)
  if (frequency === 'daily') next.setDate(next.getDate() + 1)
  if (frequency === 'weekly') next.setDate(next.getDate() + 7)
  if (frequency === 'monthly') next.setMonth(next.getMonth() + 1)
  const due = next.getTime() <= Date.now()
  return {
    due,
    label: due ? 'Due now' : `Next ${next.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`,
  }
}

/** Website content is the one dataset that can be restored safely from the browser. */
export const restorableTables = ['gallery_albums', 'gallery_photos', 'notices', 'events', 'website_team']

export interface RestorePlan {
  dataset: DatasetKey
  createdAt: string
  tables: { table: string; rows: number; restorable: boolean }[]
  totalRows: number
}

export function planRestore(parsed: unknown): RestorePlan {
  const snapshot = parsed as Partial<Snapshot>
  if (!snapshot || typeof snapshot !== 'object' || !snapshot.meta || !snapshot.data) {
    throw new Error('That file is not a Nexus POS backup')
  }
  if (snapshot.meta.app !== 'nexus-pos') throw new Error('That file was not produced by this app')

  const tables = Object.entries(snapshot.data).map(([table, rows]) => ({
    table,
    rows: Array.isArray(rows) ? rows.length : 0,
    restorable: restorableTables.includes(table),
  }))

  return {
    dataset: snapshot.meta.dataset,
    createdAt: snapshot.meta.created_at,
    tables,
    totalRows: tables.reduce((sum, table) => sum + table.rows, 0),
  }
}

export async function restoreWebsiteContent(parsed: unknown, onProgress?: (table: string) => void) {
  const snapshot = parsed as Snapshot
  planRestore(parsed)
  let restored = 0

  for (const table of restorableTables) {
    const rows = snapshot.data[table]
    if (!rows?.length) continue
    onProgress?.(table)
    const { error } = await supabase.from(table).upsert(rows)
    if (error) throw new Error(`${table}: ${error.message}`)
    restored += rows.length
  }

  if (restored === 0) throw new Error('That backup has no website content to restore')
  return restored
}
