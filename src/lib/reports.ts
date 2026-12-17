import { round2 } from './finance'

const iso = (date: Date) => date.toISOString().slice(0, 10)

export const today = () => iso(new Date())

export const startOfMonth = (offset = 0) => {
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() + offset)
  return iso(date)
}

export const startOfQuarter = () => {
  const date = new Date()
  date.setMonth(Math.floor(date.getMonth() / 3) * 3, 1)
  return iso(date)
}

export const startOfYear = () => `${new Date().getFullYear()}-01-01`

export const endOfMonth = (offset = 0) => {
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() + offset + 1)
  date.setDate(0)
  return iso(date)
}

export const rangePresets = [
  { key: 'month', label: 'This month', from: () => startOfMonth(), to: () => today() },
  { key: 'last', label: 'Last month', from: () => startOfMonth(-1), to: () => endOfMonth(-1) },
  { key: 'quarter', label: 'This quarter', from: () => startOfQuarter(), to: () => today() },
  { key: 'year', label: 'This year', from: () => startOfYear(), to: () => today() },
  { key: 'all', label: 'All time', from: () => '', to: () => today() },
]

/** Everything at or before today, expressed as an ISO range for API filters. */
export function apiRange(from: string, to: string) {
  return { start: from ? `${from}T00:00:00` : '1970-01-01T00:00:00', end: `${to}T23:59:59` }
}

export function withinRange(value: string | null | undefined, from: string, to: string) {
  if (!value) return false
  const date = value.slice(0, 10)
  if (from && date < from) return false
  if (to && date > to) return false
  return true
}

export interface CsvColumn<T> {
  label: string
  value: (row: T) => string | number | null | undefined
}

function escapeCsv(value: string | number | null | undefined) {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]) {
  const header = columns.map((column) => escapeCsv(column.label)).join(',')
  const body = rows.map((row) => columns.map((column) => escapeCsv(column.value(row))).join(','))
  return [header, ...body].join('\r\n')
}

export function downloadCsv<T>(filename: string, rows: T[], columns: CsvColumn<T>[]) {
  if (rows.length === 0) return false
  const blob = new Blob([`\uFEFF${toCsv(rows, columns)}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  return true
}

export function fileStamp(from: string, to: string) {
  return `${from || 'inception'}_to_${to}`
}

export function sumBy<T>(rows: T[], pick: (row: T) => number) {
  return round2(rows.reduce((sum, row) => sum + Number(pick(row) ?? 0), 0))
}

export function groupSum<T, K extends string>(rows: T[], key: (row: T) => K, pick: (row: T) => number) {
  const map = new Map<K, number>()
  for (const row of rows) {
    map.set(key(row), round2((map.get(key(row)) ?? 0) + Number(pick(row) ?? 0)))
  }
  return map
}

export const movementLabels: Record<string, string> = {
  opening: 'Opening stock',
  purchase: 'Purchases',
  purchase_return: 'Purchase returns',
  transfer_in: 'Transfers in',
  transfer_out: 'Transfers out',
  damage: 'Damage',
  adjustment: 'Count adjustments',
  sale: 'Sales',
  sale_return: 'Sale returns',
}

export const movementTone: Record<string, 'brand' | 'rose' | 'amber' | 'indigo' | 'sky' | 'slate'> = {
  opening: 'slate',
  purchase: 'brand',
  purchase_return: 'rose',
  transfer_in: 'indigo',
  transfer_out: 'indigo',
  damage: 'rose',
  adjustment: 'amber',
  sale: 'sky',
  sale_return: 'amber',
}
