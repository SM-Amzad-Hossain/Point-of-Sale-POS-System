import { useQuery } from '@tanstack/react-query'
import {
  BookOpen,
  CalendarRange,
  ChartPie,
  FileBarChart,
  HandCoins,
  Landmark,
  Scale,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Card, CardContent } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { useSettings } from '../context/SettingsProvider'
import { supabase } from '../lib/supabase'
import {
  accountTypeMeta,
  agingBucket,
  agingBuckets,
  buildBalanceSheet,
  buildIncomeStatement,
  buildLedger,
  buildTrialBalance,
  round2,
  type Account,
  type AgingRow,
  type JournalEntry,
  type JournalLine,
} from '../lib/finance'
import { cn, formatDate } from '../lib/utils'

type Tab = 'trial' | 'income' | 'balance' | 'ledger' | 'receivable' | 'payable'

const tabs: { key: Tab; label: string; icon: typeof Scale }[] = [
  { key: 'trial', label: 'Trial balance', icon: Scale },
  { key: 'income', label: 'Income statement', icon: ChartPie },
  { key: 'balance', label: 'Balance sheet', icon: Landmark },
  { key: 'ledger', label: 'General ledger', icon: BookOpen },
  { key: 'receivable', label: 'Receivables', icon: HandCoins },
  { key: 'payable', label: 'Payables', icon: FileBarChart },
]

const iso = (date: Date) => date.toISOString().slice(0, 10)
const today = () => iso(new Date())

const startOfMonth = (offset = 0) => {
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() + offset)
  return iso(date)
}

const startOfQuarter = () => {
  const date = new Date()
  date.setMonth(Math.floor(date.getMonth() / 3) * 3, 1)
  return iso(date)
}

const startOfYear = () => `${new Date().getFullYear()}-01-01`

const presets = [
  { key: 'month', label: 'This month', from: () => startOfMonth(), to: () => today() },
  { key: 'last', label: 'Last month', from: () => startOfMonth(-1), to: () => startOfMonth() },
  { key: 'quarter', label: 'This quarter', from: () => startOfQuarter(), to: () => today() },
  { key: 'year', label: 'This year', from: () => startOfYear(), to: () => today() },
  { key: 'all', label: 'All time', from: () => '', to: () => today() },
]

interface SaleBalance {
  id: string
  invoice_no: string
  customer_id: string | null
  status: string
  sold_at: string
  total: number
  paid: number
  due: number
}

interface PartyBalance {
  id: string
  name: string
  meta: string | null
  balance: number
}

interface PurchaseOrder {
  id: string
  order_no: string
  supplier_id: string
  order_date: string
  status: string
}

interface PurchaseOrderBalance {
  id: string
  order_no: string
  supplier_id: string
  status: string
  due: number
}

interface DatedDue {
  partyId: string
  amount: number
  date: string | null
}

function buildAging(parties: PartyBalance[], dated: DatedDue[], asOf: Date): AgingRow[] {
  const rows = new Map<string, AgingRow>()
  const allocated = new Map<string, number>()

  for (const party of parties) {
    rows.set(party.id, {
      id: party.id,
      name: party.name,
      meta: party.meta,
      current: 0,
      d30: 0,
      d60: 0,
      d90: 0,
      total: 0,
    })
  }

  for (const due of dated) {
    if (!due.amount || due.amount <= 0.005) continue
    const row = rows.get(due.partyId)
    if (!row) continue
    const bucket = agingBucket(due.date, asOf)
    row[bucket] = round2(row[bucket] + due.amount)
    row.total = round2(row.total + due.amount)
    allocated.set(due.partyId, round2((allocated.get(due.partyId) ?? 0) + due.amount))
  }

  for (const party of parties) {
    const row = rows.get(party.id)
    if (!row) continue
    const leftover = round2(Number(party.balance) - (allocated.get(party.id) ?? 0))
    if (leftover > 0.005) {
      row.current = round2(row.current + leftover)
      row.total = round2(row.total + leftover)
    }
  }

  return Array.from(rows.values())
    .filter((row) => row.total > 0.005)
    .sort((a, b) => b.total - a.total)
}

export function FinancialReports() {
  const { currency } = useSettings()
  const [tab, setTab] = useState<Tab>('trial')
  const [from, setFrom] = useState(startOfMonth())
  const [to, setTo] = useState(today())
  const [preset, setPreset] = useState('month')
  const [ledgerAccount, setLedgerAccount] = useState('')

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('*').order('code')
      if (error) throw new Error(error.message)
      return (data ?? []) as Account[]
    },
  })

  const { data: entries = [] } = useQuery({
    queryKey: ['journal-entries'],
    queryFn: async () => {
      const { data, error } = await supabase.from('journal_entries').select('*').order('entry_date')
      if (error) throw new Error(error.message)
      return (data ?? []) as JournalEntry[]
    },
  })

  const { data: lines = [] } = useQuery({
    queryKey: ['journal-lines'],
    queryFn: async () => {
      const { data, error } = await supabase.from('journal_lines').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as JournalLine[]
    },
  })

  const { data: saleBalances = [] } = useQuery({
    queryKey: ['sale-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sale_balances').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as SaleBalance[]
    },
  })

  const { data: customerBalances = [] } = useQuery({
    queryKey: ['customer-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('customer_balances').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as { customer_id: string; name: string; phone: string | null; balance: number }[]
    },
  })

  const { data: supplierBalances = [] } = useQuery({
    queryKey: ['supplier-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_balances').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as { supplier_id: string; name: string; balance: number }[]
    },
  })

  const { data: purchaseOrders = [] } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_orders').select('id, order_no, supplier_id, order_date, status')
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrder[]
    },
  })

  const { data: purchaseBalances = [] } = useQuery({
    queryKey: ['purchase-order-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_order_balances').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrderBalance[]
    },
  })

  const asOfDate = useMemo(() => new Date(`${to}T23:59:59`), [to])

  const trial = useMemo(() => buildTrialBalance(accounts, entries, lines, to), [accounts, entries, lines, to])
  const statement = useMemo(
    () => buildIncomeStatement(accounts, entries, lines, from || null, to),
    [accounts, entries, lines, from, to],
  )
  const sheet = useMemo(() => buildBalanceSheet(accounts, entries, lines, to), [accounts, entries, lines, to])

  const selectedAccount = useMemo(() => {
    if (ledgerAccount) return accounts.find((account) => account.id === ledgerAccount) ?? null
    return accounts.find((account) => account.system_key === 'cash') ?? accounts[0] ?? null
  }, [accounts, ledgerAccount])

  const ledger = useMemo(
    () => (selectedAccount ? buildLedger(selectedAccount, entries, lines, from || null, to) : null),
    [selectedAccount, entries, lines, from, to],
  )

  const receivables = useMemo(() => {
    const parties = customerBalances.map((row) => ({
      id: row.customer_id,
      name: row.name,
      meta: row.phone,
      balance: Number(row.balance),
    }))
    const dated = saleBalances.map((sale) => ({
      partyId: sale.customer_id ?? '',
      amount: sale.status === 'voided' ? 0 : Number(sale.due),
      date: sale.sold_at,
    }))
    return buildAging(parties, dated, asOfDate)
  }, [customerBalances, saleBalances, asOfDate])

  const payables = useMemo(() => {
    const orderMap = new Map(purchaseOrders.map((order) => [order.id, order]))
    const parties = supplierBalances.map((row) => ({
      id: row.supplier_id,
      name: row.name,
      meta: null,
      balance: Number(row.balance),
    }))
    const dated = purchaseBalances.map((row) => ({
      partyId: row.supplier_id,
      amount: row.status === 'received' ? Number(row.due) : 0,
      date: orderMap.get(row.id)?.order_date ?? null,
    }))
    return buildAging(parties, dated, asOfDate)
  }, [supplierBalances, purchaseBalances, purchaseOrders, asOfDate])

  const applyPreset = (key: string) => {
    const presetDef = presets.find((entry) => entry.key === key)
    if (!presetDef) return
    setPreset(key)
    setFrom(presetDef.from())
    setTo(presetDef.to())
  }

  const agingTotals = (rows: AgingRow[]) => ({
    current: round2(rows.reduce((sum, row) => sum + row.current, 0)),
    d30: round2(rows.reduce((sum, row) => sum + row.d30, 0)),
    d60: round2(rows.reduce((sum, row) => sum + row.d60, 0)),
    d90: round2(rows.reduce((sum, row) => sum + row.d90, 0)),
    total: round2(rows.reduce((sum, row) => sum + row.total, 0)),
  })

  const arTotals = agingTotals(receivables)
  const apTotals = agingTotals(payables)

  const rangeLabel = from ? `${formatDate(from)} → ${formatDate(to)}` : `Up to ${formatDate(to)}`

  const renderAging = (rows: AgingRow[], totals: ReturnType<typeof agingTotals>, emptyCopy: string) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-left">
        <thead>
          <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
            <th className="px-4 py-2.5">Party</th>
            {agingBuckets.map((bucket) => (
              <th key={bucket.key} className="px-4 py-2.5 text-right">
                {bucket.label}
              </th>
            ))}
            <th className="px-4 py-2.5 text-right">Total due</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
              <td className="px-4 py-3">
                <p className="text-[13px] font-medium text-slate-800">{row.name}</p>
                {row.meta ? <p className="text-[11px] text-slate-400">{row.meta}</p> : null}
              </td>
              {agingBuckets.map((bucket) => (
                <td
                  key={bucket.key}
                  className={cn(
                    'px-4 py-3 text-right text-[12.5px]',
                    bucket.key === 'd90' && row.d90 > 0 ? 'font-semibold text-rose-600' : 'text-slate-600',
                  )}
                >
                  {row[bucket.key] > 0 ? currency(row[bucket.key]) : '—'}
                </td>
              ))}
              <td className="px-4 py-3 text-right text-[13px] font-semibold text-slate-900">{currency(row.total)}</td>
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-10 text-center text-[12.5px] text-slate-400">
                {emptyCopy}
              </td>
            </tr>
          ) : (
            <tr className="bg-slate-50/80">
              <td className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">Total</td>
              {agingBuckets.map((bucket) => (
                <td key={bucket.key} className="px-4 py-3 text-right text-[12.5px] font-semibold text-slate-700">
                  {currency(totals[bucket.key])}
                </td>
              ))}
              <td className="px-4 py-3 text-right text-[13px] font-bold text-slate-900">{currency(totals.total)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )

  return (
    <div>
      <PageHeader
        title="Financial reports"
        description="Trial balance, income statement, balance sheet, general ledger and party ageing — all built from the same posted journal."
        actions={<Badge tone="brand">{rangeLabel}</Badge>}
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {tabs.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => setTab(entry.key)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition',
                tab === entry.key ? 'bg-ink-900 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              <entry.icon className="h-3.5 w-3.5" />
              {entry.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CalendarRange className="h-4 w-4 text-slate-400" />
          <Select
            value={preset}
            onChange={(event) => applyPreset(event.target.value)}
            options={presets.map((entry) => ({ value: entry.key, label: entry.label }))}
            containerClassName="w-36"
          />
          <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} containerClassName="w-40" />
          <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} containerClassName="w-40" />
        </div>
      </div>

      {tab === 'trial' ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Trial balance</p>
              <p className="text-[11.5px] text-slate-500">As at {formatDate(to)} · every posted voucher, opening entry included</p>
            </div>
            <Badge tone={trial.difference === 0 ? 'brand' : 'rose'}>
              {trial.difference === 0 ? 'Balanced' : `Out by ${currency(Math.abs(trial.difference))}`}
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Debit</th>
                  <th className="px-4 py-2.5 text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {trial.rows.map((row) => (
                  <tr key={row.account.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono text-[12px] text-slate-500">{row.account.code}</td>
                    <td className="px-4 py-2.5 text-[12.5px] text-slate-800">{row.account.name}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={accountTypeMeta[row.account.type].tone}>{accountTypeMeta[row.account.type].label}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12.5px] text-slate-800">
                      {row.debit ? currency(row.debit) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12.5px] text-slate-800">
                      {row.credit ? currency(row.credit) : '—'}
                    </td>
                  </tr>
                ))}
                {trial.rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-[12.5px] text-slate-400">
                      No postings yet.
                    </td>
                  </tr>
                ) : (
                  <tr className="bg-slate-50/80">
                    <td colSpan={3} className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Totals
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] font-bold text-slate-900">{currency(trial.totalDebit)}</td>
                    <td className="px-4 py-3 text-right text-[13px] font-bold text-slate-900">{currency(trial.totalCredit)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {tab === 'income' ? (
        <div className="grid gap-5 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <div className="border-b border-slate-100 px-5 py-3">
              <p className="text-[13px] font-semibold text-slate-900">Income statement</p>
              <p className="text-[11.5px] text-slate-500">{rangeLabel}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <tbody>
                  <tr className="bg-slate-50/80">
                    <td colSpan={2} className="px-5 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Revenue
                    </td>
                  </tr>
                  {statement.income.map((row) => (
                    <tr key={row.account.id} className="border-b border-slate-50">
                      <td className="px-5 py-2.5 text-[12.5px] text-slate-700">
                        <span className="mr-2 font-mono text-[11px] text-slate-400">{row.account.code}</span>
                        {row.account.name}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono text-[12.5px] text-slate-800">{currency(row.amount)}</td>
                    </tr>
                  ))}
                  <tr className="border-b border-slate-100">
                    <td className="px-5 py-2.5 text-[12.5px] font-semibold text-slate-700">Total revenue</td>
                    <td className="px-5 py-2.5 text-right text-[13px] font-bold text-slate-900">{currency(statement.totalIncome)}</td>
                  </tr>
                  <tr className="bg-slate-50/80">
                    <td colSpan={2} className="px-5 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Expenses
                    </td>
                  </tr>
                  {statement.expenses.map((row) => (
                    <tr key={row.account.id} className="border-b border-slate-50">
                      <td className="px-5 py-2.5 text-[12.5px] text-slate-700">
                        <span className="mr-2 font-mono text-[11px] text-slate-400">{row.account.code}</span>
                        {row.account.name}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono text-[12.5px] text-slate-800">{currency(row.amount)}</td>
                    </tr>
                  ))}
                  <tr className="border-b border-slate-100">
                    <td className="px-5 py-2.5 text-[12.5px] font-semibold text-slate-700">Total expenses</td>
                    <td className="px-5 py-2.5 text-right text-[13px] font-bold text-slate-900">{currency(statement.totalExpense)}</td>
                  </tr>
                  <tr className="bg-ink-900">
                    <td className="px-5 py-3 text-[12.5px] font-semibold text-white">Net profit</td>
                    <td
                      className={cn(
                        'px-5 py-3 text-right text-[15px] font-bold',
                        statement.netProfit >= 0 ? 'text-brand-300' : 'text-rose-300',
                      )}
                    >
                      {currency(statement.netProfit)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          <div className="space-y-4">
            {[
              { label: 'Revenue', value: statement.totalIncome, hint: 'Sales less returns and discounts' },
              { label: 'Cost of goods sold', value: statement.costOfGoods, hint: 'Stock consumed on sold items' },
              { label: 'Gross profit', value: statement.grossProfit, hint: 'Revenue less cost of goods' },
              { label: 'Net profit', value: statement.netProfit, hint: 'After every expense' },
            ].map((stat) => (
              <Card key={stat.label}>
                <CardContent>
                  <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                  <p className="mt-1 text-[21px] font-bold tracking-tight text-slate-900">{currency(stat.value)}</p>
                  <p className="mt-0.5 text-[11.5px] text-slate-500">{stat.hint}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'balance' ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <div className="border-b border-slate-100 px-5 py-3">
              <p className="text-[13px] font-semibold text-slate-900">Assets</p>
              <p className="text-[11.5px] text-slate-500">As at {formatDate(to)}</p>
            </div>
            <table className="w-full text-left">
              <tbody>
                {sheet.assets.map((row) => (
                  <tr key={row.account.id} className="border-b border-slate-50">
                    <td className="px-5 py-2.5 text-[12.5px] text-slate-700">
                      <span className="mr-2 font-mono text-[11px] text-slate-400">{row.account.code}</span>
                      {row.account.name}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-[12.5px] text-slate-800">{currency(row.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-50/80">
                  <td className="px-5 py-3 text-[12px] font-bold uppercase tracking-wide text-slate-600">Total assets</td>
                  <td className="px-5 py-3 text-right text-[14px] font-bold text-slate-900">{currency(sheet.totalAssets)}</td>
                </tr>
              </tbody>
            </table>
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <div>
                <p className="text-[13px] font-semibold text-slate-900">Liabilities & equity</p>
                <p className="text-[11.5px] text-slate-500">As at {formatDate(to)}</p>
              </div>
              <Badge tone={Math.abs(sheet.difference) < 0.01 ? 'brand' : 'rose'}>
                {Math.abs(sheet.difference) < 0.01 ? 'Balanced' : `Out by ${currency(Math.abs(sheet.difference))}`}
              </Badge>
            </div>
            <table className="w-full text-left">
              <tbody>
                <tr className="bg-slate-50/80">
                  <td colSpan={2} className="px-5 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Liabilities
                  </td>
                </tr>
                {sheet.liabilities.map((row) => (
                  <tr key={row.account.id} className="border-b border-slate-50">
                    <td className="px-5 py-2.5 text-[12.5px] text-slate-700">
                      <span className="mr-2 font-mono text-[11px] text-slate-400">{row.account.code}</span>
                      {row.account.name}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-[12.5px] text-slate-800">{currency(row.amount)}</td>
                  </tr>
                ))}
                <tr className="border-b border-slate-100">
                  <td className="px-5 py-2.5 text-[12px] font-semibold text-slate-700">Total liabilities</td>
                  <td className="px-5 py-2.5 text-right text-[13px] font-bold text-slate-900">{currency(sheet.totalLiabilities)}</td>
                </tr>
                <tr className="bg-slate-50/80">
                  <td colSpan={2} className="px-5 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Equity
                  </td>
                </tr>
                {sheet.equity.map((row) => (
                  <tr key={row.account.id} className="border-b border-slate-50">
                    <td className="px-5 py-2.5 text-[12.5px] text-slate-700">
                      <span className="mr-2 font-mono text-[11px] text-slate-400">{row.account.code}</span>
                      {row.account.name}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-[12.5px] text-slate-800">{currency(row.amount)}</td>
                  </tr>
                ))}
                <tr className="border-b border-slate-50">
                  <td className="px-5 py-2.5 text-[12.5px] text-slate-700">Current earnings</td>
                  <td className="px-5 py-2.5 text-right font-mono text-[12.5px] text-slate-800">{currency(sheet.earnings)}</td>
                </tr>
                <tr className="bg-slate-50/80">
                  <td className="px-5 py-3 text-[12px] font-bold uppercase tracking-wide text-slate-600">
                    Total liabilities & equity
                  </td>
                  <td className="px-5 py-3 text-right text-[14px] font-bold text-slate-900">
                    {currency(round2(sheet.totalLiabilities + sheet.totalEquity))}
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>
        </div>
      ) : null}

      {tab === 'ledger' ? (
        <Card>
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-end">
            <Select
              label="Account"
              value={selectedAccount?.id ?? ''}
              onChange={(event) => setLedgerAccount(event.target.value)}
              options={accounts.map((account) => ({
                value: account.id,
                label: `${account.code} · ${account.name}`,
              }))}
              containerClassName="sm:max-w-sm"
            />
            {ledger ? (
              <div className="sm:ml-auto sm:text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Closing balance</p>
                <p className="text-[18px] font-bold text-slate-900">{currency(ledger.closing)}</p>
              </div>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Voucher</th>
                  <th className="px-4 py-2.5">Particulars</th>
                  <th className="px-4 py-2.5 text-right">Debit</th>
                  <th className="px-4 py-2.5 text-right">Credit</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-slate-50/80">
                  <td className="px-4 py-2.5 text-[12px] text-slate-500">{from ? formatDate(from) : 'Inception'}</td>
                  <td className="px-4 py-2.5 text-[12px] font-semibold text-slate-600" colSpan={4}>
                    Opening balance
                  </td>
                  <td className="px-4 py-2.5 text-right text-[12.5px] font-semibold text-slate-800">
                    {currency(ledger?.opening ?? 0)}
                  </td>
                </tr>
                {ledger?.rows.map((row) => (
                  <tr key={row.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 text-[12px] text-slate-500">{formatDate(row.entry_date)}</td>
                    <td className="px-4 py-2.5 font-mono text-[11.5px] text-slate-600">{row.entry_no}</td>
                    <td className="px-4 py-2.5 text-[12.5px] text-slate-700">
                      {row.memo ?? row.narration ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">
                      {row.debit ? currency(row.debit) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">
                      {row.credit ? currency(row.credit) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[12.5px] font-semibold text-slate-900">
                      {currency(row.balance)}
                    </td>
                  </tr>
                ))}
                {ledger && ledger.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-[12.5px] text-slate-400">
                      No movements on this account for the selected period.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {tab === 'receivable' ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Receivable ageing</p>
              <p className="text-[11.5px] text-slate-500">
                Outstanding invoices by age · {currency(arTotals.total)} across {receivables.length} customers
              </p>
            </div>
            <Badge tone={Number(customerBalances.reduce((sum, row) => sum + Number(row.balance), 0)) > 0 ? 'amber' : 'brand'}>
              Ledger AR {currency(customerBalances.reduce((sum, row) => sum + Number(row.balance), 0))}
            </Badge>
          </div>
          {renderAging(receivables, arTotals, 'No customer dues — everything is collected.')}
        </Card>
      ) : null}

      {tab === 'payable' ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Payable ageing</p>
              <p className="text-[11.5px] text-slate-500">
                Supplier dues by voucher age · {currency(apTotals.total)} across {payables.length} suppliers
              </p>
            </div>
            <Badge tone={Number(supplierBalances.reduce((sum, row) => sum + Number(row.balance), 0)) > 0 ? 'amber' : 'brand'}>
              Ledger AP {currency(supplierBalances.reduce((sum, row) => sum + Number(row.balance), 0))}
            </Badge>
          </div>
          {renderAging(payables, apTotals, 'No supplier dues outstanding.')}
        </Card>
      ) : null}

    </div>
  )
}
