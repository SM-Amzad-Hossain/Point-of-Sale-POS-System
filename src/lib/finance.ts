import type { BadgeTone } from '../components/ui/Badge'

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense'

export interface Account {
  id: string
  code: string
  name: string
  type: AccountType
  parent_id: string | null
  system_key: string | null
  opening_balance: number
  is_active: boolean
  created_at: string
}

export interface AccountBalance extends Account {
  total_debit: number
  total_credit: number
  balance: number
}

export interface JournalEntry {
  id: string
  entry_no: string
  entry_date: string
  narration: string | null
  source_type: string
  source_id: string | null
  status: 'posted' | 'void' | string
  reversal_of: string | null
  created_by: string | null
  created_at: string
}

export interface JournalLine {
  id: string
  entry_id: string
  account_id: string
  debit: number
  credit: number
  memo: string | null
}

export interface BankAccount {
  id: string
  name: string
  kind: 'cash' | 'bank' | string
  bank_name: string | null
  account_no: string | null
  branch_id: string | null
  account_id: string
  is_active: boolean
  created_at: string
}

export interface BankBalance {
  bank_account_id: string
  name: string
  kind: string
  bank_name: string | null
  account_no: string | null
  branch_id: string | null
  account_id: string
  is_active: boolean
  account_code: string
  balance: number
}

export interface BankLedgerRow {
  bank_account_id: string
  entry_id: string
  entry_no: string
  entry_date: string
  narration: string | null
  source_type: string
  source_id: string | null
  debit: number
  credit: number
  movement: number
}

export interface Expense {
  id: string
  expense_no: string
  expense_date: string
  account_id: string
  bank_account_id: string | null
  amount: number
  method: string
  reference: string | null
  note: string | null
  status: string
  created_by: string | null
  created_at: string
}

export interface Income {
  id: string
  income_no: string
  income_date: string
  account_id: string
  bank_account_id: string | null
  amount: number
  method: string
  reference: string | null
  note: string | null
  status: string
  created_by: string | null
  created_at: string
}

export interface TrialBalanceRow {
  account_id: string
  code: string
  name: string
  type: AccountType
  opening_balance: number
  total_debit: number
  total_credit: number
  balance: number
}

export const accountTypes: AccountType[] = ['asset', 'liability', 'equity', 'income', 'expense']

export const accountTypeMeta: Record<
  AccountType,
  { label: string; plural: string; tone: BadgeTone; debitNormal: boolean; blurb: string }
> = {
  asset: {
    label: 'Asset',
    plural: 'Assets',
    tone: 'brand',
    debitNormal: true,
    blurb: 'Cash, bank, receivables, stock and equipment owned by the business.',
  },
  liability: {
    label: 'Liability',
    plural: 'Liabilities',
    tone: 'rose',
    debitNormal: false,
    blurb: 'Supplier payables, VAT collected and other amounts owed.',
  },
  equity: {
    label: 'Equity',
    plural: 'Equity',
    tone: 'indigo',
    debitNormal: false,
    blurb: "Owner's capital and retained earnings.",
  },
  income: {
    label: 'Income',
    plural: 'Income',
    tone: 'sky',
    debitNormal: false,
    blurb: 'Sales, discounts and other operating income.',
  },
  expense: {
    label: 'Expense',
    plural: 'Expenses',
    tone: 'amber',
    debitNormal: true,
    blurb: 'Cost of goods sold, rent, salaries and running costs.',
  },
}

export const round2 = (value: number) => Math.round((Number(value) + Number.EPSILON) * 100) / 100

/** Reversal vouchers carry their own status; both kinds affect the ledger. */
export const isEffectiveEntry = (entry: JournalEntry) => entry.status === 'posted' || entry.status === 'reversal'

export function naturalBalance(type: AccountType, balance: number) {
  const meta = accountTypeMeta[type]
  return round2(meta.debitNormal ? balance : -balance)
}

export function accountById(accounts: Account[]) {
  return new Map(accounts.map((account) => [account.id, account]))
}

interface Movement {
  debit: number
  credit: number
}

function entryMap(entries: JournalEntry[]) {
  return new Map(entries.map((entry) => [entry.id, entry]))
}

export function movementsByAccount(
  entries: JournalEntry[],
  lines: JournalLine[],
  { from, to }: { from?: string | null; to?: string | null } = {},
) {
  const lookup = entryMap(entries)
  const result = new Map<string, Movement>()
  for (const line of lines) {
    const entry = lookup.get(line.entry_id)
    if (!entry || !isEffectiveEntry(entry)) continue
    if (from && entry.entry_date < from) continue
    if (to && entry.entry_date > to) continue
    const current = result.get(line.account_id) ?? { debit: 0, credit: 0 }
    current.debit += Number(line.debit)
    current.credit += Number(line.credit)
    result.set(line.account_id, current)
  }
  return result
}

export interface StatementRow {
  account: Account
  amount: number
}

export interface IncomeStatement {
  income: StatementRow[]
  expenses: StatementRow[]
  totalIncome: number
  totalExpense: number
  netProfit: number
  grossProfit: number
  costOfGoods: number
}

export function buildIncomeStatement(
  accounts: Account[],
  entries: JournalEntry[],
  lines: JournalLine[],
  from: string | null,
  to: string | null,
): IncomeStatement {
  const movements = movementsByAccount(entries, lines, { from, to })
  const income: StatementRow[] = []
  const expenses: StatementRow[] = []

  for (const account of accounts) {
    const movement = movements.get(account.id)
    if (!movement) continue
    const meta = accountTypeMeta[account.type]
    const amount = round2(meta.debitNormal ? movement.debit - movement.credit : movement.credit - movement.debit)
    if (Math.abs(amount) < 0.005) continue
    if (account.type === 'income') income.push({ account, amount })
    else if (account.type === 'expense') expenses.push({ account, amount })
  }

  income.sort((a, b) => a.account.code.localeCompare(b.account.code))
  expenses.sort((a, b) => a.account.code.localeCompare(b.account.code))

  const totalIncome = round2(income.reduce((sum, row) => sum + row.amount, 0))
  const totalExpense = round2(expenses.reduce((sum, row) => sum + row.amount, 0))
  const costOfGoods = round2(
    expenses.filter((row) => row.account.system_key === 'cogs').reduce((sum, row) => sum + row.amount, 0),
  )

  return {
    income,
    expenses,
    totalIncome,
    totalExpense,
    costOfGoods,
    grossProfit: round2(totalIncome - costOfGoods),
    netProfit: round2(totalIncome - totalExpense),
  }
}

export interface BalanceSheet {
  assets: StatementRow[]
  liabilities: StatementRow[]
  equity: StatementRow[]
  earnings: number
  totalAssets: number
  totalLiabilities: number
  totalEquity: number
  difference: number
}

export function buildBalanceSheet(
  accounts: Account[],
  entries: JournalEntry[],
  lines: JournalLine[],
  asOf: string | null,
): BalanceSheet {
  const movements = movementsByAccount(entries, lines, { to: asOf })
  const assets: StatementRow[] = []
  const liabilities: StatementRow[] = []
  const equity: StatementRow[] = []
  let totalIncome = 0
  let totalExpense = 0

  for (const account of accounts) {
    const movement = movements.get(account.id) ?? { debit: 0, credit: 0 }
    const meta = accountTypeMeta[account.type]
    const delta = meta.debitNormal ? movement.debit - movement.credit : movement.credit - movement.debit
    const amount = round2(Number(account.opening_balance) + delta)

    if (account.type === 'income') totalIncome += delta
    if (account.type === 'expense') totalExpense += delta
    if (Math.abs(amount) < 0.005) continue

    const row = { account, amount }
    if (account.type === 'asset') assets.push(row)
    else if (account.type === 'liability') liabilities.push(row)
    else if (account.type === 'equity') equity.push(row)
  }

  const sortRows = (rows: StatementRow[]) => rows.sort((a, b) => a.account.code.localeCompare(b.account.code))
  sortRows(assets)
  sortRows(liabilities)
  sortRows(equity)

  const earnings = round2(totalIncome - totalExpense)
  const totalAssets = round2(assets.reduce((sum, row) => sum + row.amount, 0))
  const totalLiabilities = round2(liabilities.reduce((sum, row) => sum + row.amount, 0))
  const totalEquity = round2(equity.reduce((sum, row) => sum + row.amount, 0) + earnings)

  return {
    assets,
    liabilities,
    equity,
    earnings,
    totalAssets,
    totalLiabilities,
    totalEquity,
    difference: round2(totalAssets - (totalLiabilities + totalEquity)),
  }
}

export interface TrialBalanceLine {
  account: Account
  openingDebit: number
  openingCredit: number
  debit: number
  credit: number
  balance: number
}

export interface TrialBalance {
  rows: TrialBalanceLine[]
  totalDebit: number
  totalCredit: number
  difference: number
}

export function buildTrialBalance(
  accounts: Account[],
  entries: JournalEntry[],
  lines: JournalLine[],
  asOf: string | null,
): TrialBalance {
  const movements = movementsByAccount(entries, lines, { to: asOf })
  const rows: TrialBalanceLine[] = []

  for (const account of accounts) {
    const movement = movements.get(account.id) ?? { debit: 0, credit: 0 }
    const meta = accountTypeMeta[account.type]
    const opening = Number(account.opening_balance) || 0
    const openingDebit = meta.debitNormal ? opening : 0
    const openingCredit = meta.debitNormal ? 0 : opening
    const debit = round2(openingDebit + movement.debit)
    const credit = round2(openingCredit + movement.credit)
    if (debit === 0 && credit === 0) continue
    rows.push({
      account,
      openingDebit: round2(openingDebit),
      openingCredit: round2(openingCredit),
      debit,
      credit,
      balance: round2(debit - credit),
    })
  }

  rows.sort((a, b) => a.account.code.localeCompare(b.account.code))
  const totalDebit = round2(rows.reduce((sum, row) => sum + row.debit, 0))
  const totalCredit = round2(rows.reduce((sum, row) => sum + row.credit, 0))

  return { rows, totalDebit, totalCredit, difference: round2(totalDebit - totalCredit) }
}

export interface LedgerRow {
  id: string
  entry_id: string
  entry_no: string
  entry_date: string
  narration: string | null
  source_type: string
  memo: string | null
  debit: number
  credit: number
  balance: number
}

export function buildLedger(
  account: Account,
  entries: JournalEntry[],
  lines: JournalLine[],
  from: string | null,
  to: string | null,
) {
  const lookup = entryMap(entries)
  const meta = accountTypeMeta[account.type]
  const sign = meta.debitNormal ? 1 : -1

  const scoped = lines
    .filter((line) => line.account_id === account.id)
    .map((line) => ({ line, entry: lookup.get(line.entry_id) }))
    .filter((row): row is { line: JournalLine; entry: JournalEntry } => Boolean(row.entry))
    .sort((a, b) => a.entry.entry_date.localeCompare(b.entry.entry_date) || a.line.id.localeCompare(b.line.id))

  let opening = Number(account.opening_balance) || 0
  let running = opening
  const rows: LedgerRow[] = []

  for (const row of scoped) {
    if (!isEffectiveEntry(row.entry)) continue
    const movement = sign * (Number(row.line.debit) - Number(row.line.credit))
    if (from && row.entry.entry_date < from) {
      opening += movement
      running = opening
      continue
    }
    if (to && row.entry.entry_date > to) continue
    running = round2(running + movement)
    rows.push({
      id: row.line.id,
      entry_id: row.entry.id,
      entry_no: row.entry.entry_no,
      entry_date: row.entry.entry_date,
      narration: row.entry.narration,
      source_type: row.entry.source_type,
      memo: row.line.memo,
      debit: round2(Number(row.line.debit)),
      credit: round2(Number(row.line.credit)),
      balance: running,
    })
  }

  return { opening: round2(opening), closing: round2(running), rows }
}

export type AgingBucket = 'current' | 'd30' | 'd60' | 'd90'

export const agingBuckets: { key: AgingBucket; label: string }[] = [
  { key: 'current', label: '0–30 days' },
  { key: 'd30', label: '31–60 days' },
  { key: 'd60', label: '61–90 days' },
  { key: 'd90', label: '90+ days' },
]

export function agingBucket(date: string | null | undefined, asOf = new Date()): AgingBucket {
  if (!date) return 'current'
  const days = Math.floor((asOf.getTime() - new Date(date).getTime()) / 86_400_000)
  if (days <= 30) return 'current'
  if (days <= 60) return 'd30'
  if (days <= 90) return 'd60'
  return 'd90'
}

export interface AgingRow {
  id: string
  name: string
  meta: string | null
  current: number
  d30: number
  d60: number
  d90: number
  total: number
}

export const sourceTypeLabels: Record<string, string> = {
  manual: 'Manual',
  sale: 'Sale',
  sale_return: 'Sales return',
  purchase: 'Purchase',
  purchase_return: 'Purchase return',
  supplier_payment: 'Supplier payment',
  customer_payment: 'Customer receipt',
  damage: 'Damage',
  stock_count: 'Stock count',
  expense: 'Expense',
  income: 'Other income',
  transfer: 'Funds transfer',
  opening: 'Opening',
  reversal: 'Reversal',
  sale_void: 'Sale void',
}
