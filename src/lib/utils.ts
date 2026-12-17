import { clsx, type ClassValue } from 'clsx'
import { differenceInMinutes, format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { twMerge } from 'tailwind-merge'
import type { BranchKind, UserRole } from './types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(
  amount: number | null | undefined,
  symbol = '৳',
  options: { compact?: boolean; decimals?: boolean } = {},
) {
  const value = Number(amount ?? 0)
  const { compact = false, decimals = true } = options
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
    notation: compact ? 'compact' : 'standard',
  }).format(value)
  return `${symbol} ${formatted}`
}

export function formatNumber(value: number | null | undefined, decimals = 0) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value ?? 0))
}

export function formatDate(value: string | Date | null | undefined, pattern = 'dd MMM yyyy') {
  if (!value) return '—'
  const date = typeof value === 'string' ? parseISO(value) : value
  return format(date, pattern)
}

export function formatDateTime(value: string | Date | null | undefined) {
  return formatDate(value, 'dd MMM yyyy, h:mm a')
}

export function timeAgo(value: string | null | undefined) {
  if (!value) return '—'
  const date = parseISO(value)
  if (differenceInMinutes(new Date(), date) < 1) return 'just now'
  return `${formatDistanceToNowStrict(date)} ago`
}

export function initials(name: string | null | undefined) {
  if (!name) return '?'
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function greeting(date = new Date()) {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function percent(part: number, total: number) {
  if (!total) return 0
  return Math.round((part / total) * 100)
}

const roleStyles: Record<UserRole, { label: string; className: string; description: string }> = {
  admin: {
    label: 'Administrator',
    className: 'bg-brand-50 text-brand-700 ring-brand-200',
    description: 'Full control of the business, staff and settings.',
  },
  manager: {
    label: 'Manager',
    className: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    description: 'Runs day-to-day sales, purchasing, stock and team.',
  },
  accountant: {
    label: 'Accountant',
    className: 'bg-amber-50 text-amber-700 ring-amber-200',
    description: 'Owns the ledger, vouchers and financial statements.',
  },
  cashier: {
    label: 'Cashier',
    className: 'bg-sky-50 text-sky-700 ring-sky-200',
    description: 'Handles the POS counter, customers and collections.',
  },
  storekeeper: {
    label: 'Storekeeper',
    className: 'bg-rose-50 text-rose-700 ring-rose-200',
    description: 'Manages receiving, stock counts and damages.',
  },
}

export function roleMeta(role: UserRole | null | undefined) {
  return roleStyles[role ?? 'cashier']
}

export const roleOptions = Object.entries(roleStyles).map(([value, meta]) => ({
  value: value as UserRole,
  label: meta.label,
}))

const branchKindLabels: Record<BranchKind, string> = {
  head_office: 'Head office',
  outlet: 'Outlet',
  warehouse: 'Warehouse',
}

export function branchKindLabel(kind: BranchKind) {
  return branchKindLabels[kind] ?? kind
}

export function toNumber(value: string | number | null | undefined) {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(parsed) ? parsed : 0
}

export function marginPercent(cost: number, price: number) {
  if (!price) return 0
  return ((price - cost) / price) * 100
}

export function truncate(value: string, length = 32) {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value
}

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}
