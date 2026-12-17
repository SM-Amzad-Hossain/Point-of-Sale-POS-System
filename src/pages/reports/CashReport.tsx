import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Banknote, Landmark, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Card, CardContent } from '../../components/ui/Card'
import {
  RangeBadge,
  RangePicker,
  ReportActions,
  ReportEmpty,
  ReportTabs,
  StatGrid,
  headRowClass,
  rowClass,
} from '../../components/reports/shared'
import { useSettings } from '../../context/SettingsProvider'
import { supabase } from '../../lib/supabase'
import { round2, sourceTypeLabels, type Account, type BankBalance, type BankLedgerRow, type Expense, type Income } from '../../lib/finance'
import { startOfMonth, sumBy, today, withinRange } from '../../lib/reports'
import { formatDate, formatDateTime } from '../../lib/utils'

interface ShiftRow {
  id: string
  shift_no: string
  branch_id: string
  opened_by: string
  opened_at: string
  closed_at: string | null
  opening_float: number
  closing_amount: number | null
  expected_amount: number | null
  difference: number | null
  status: string
}

export function CashReport() {
  const { currency, branches } = useSettings()
  const [from, setFrom] = useState(startOfMonth())
  const [to, setTo] = useState(today())

  const { data: banks = [] } = useQuery({
    queryKey: ['bank-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('bank_balances').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as BankBalance[]
    },
  })

  const { data: ledger = [] } = useQuery({
    queryKey: ['bank-ledger'],
    queryFn: async () => {
      const { data, error } = await supabase.from('bank_ledger').select('*').order('entry_date', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as BankLedgerRow[]
    },
  })

  const { data: shifts = [] } = useQuery({
    queryKey: ['cash-shifts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('cash_shifts').select('*').order('opened_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as ShiftRow[]
    },
  })

  const { data: expenses = [] } = useQuery({
    queryKey: ['expenses'],
    queryFn: async () => {
      const { data, error } = await supabase.from('expenses').select('*').order('expense_date', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as Expense[]
    },
  })

  const { data: incomes = [] } = useQuery({
    queryKey: ['incomes'],
    queryFn: async () => {
      const { data, error } = await supabase.from('incomes').select('*').order('income_date', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as Income[]
    },
  })

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('*').order('code')
      if (error) throw new Error(error.message)
      return (data ?? []) as Account[]
    },
  })

  const { data: team = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, full_name')
      if (error) throw new Error(error.message)
      return (data ?? []) as { id: string; full_name: string }[]
    },
  })

  const bankMap = useMemo(() => new Map(banks.map((bank) => [bank.bank_account_id, bank])), [banks])
  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch.name])), [branches])
  const teamMap = useMemo(() => new Map(team.map((member) => [member.id, member.full_name])), [team])
  const accountMap = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts])

  const rangeLedger = useMemo(() => ledger.filter((row) => withinRange(row.entry_date, from, to)), [ledger, from, to])
  const rangeShifts = useMemo(() => shifts.filter((row) => withinRange(row.opened_at, from, to)), [shifts, from, to])
  const rangeExpenses = useMemo(
    () => expenses.filter((row) => withinRange(row.expense_date, from, to)),
    [expenses, from, to],
  )
  const rangeIncomes = useMemo(
    () => incomes.filter((row) => withinRange(row.income_date, from, to)),
    [incomes, from, to],
  )

  const cashOnHand = sumBy(
    banks.filter((bank) => bank.kind === 'cash'),
    (bank) => bank.balance,
  )
  const bankBalance = sumBy(
    banks.filter((bank) => bank.kind === 'bank'),
    (bank) => bank.balance,
  )

  const moneyIn = sumBy(rangeLedger, (row) => Number(row.debit))
  const moneyOut = sumBy(rangeLedger, (row) => Number(row.credit))
  const shiftVariance = sumBy(
    rangeShifts.filter((row) => row.status === 'closed'),
    (row) => row.difference ?? 0,
  )

  const stats = [
    { label: 'Cash in hand', value: currency(cashOnHand), hint: 'Across all drawers', icon: Wallet },
    { label: 'Bank balance', value: currency(bankBalance), hint: 'Across all accounts', icon: Landmark },
    { label: 'Money in', value: currency(moneyIn, { compact: true }), hint: `${currency(moneyOut, { compact: true })} out`, icon: ArrowDownLeft },
    {
      label: 'Shift variance',
      value: currency(shiftVariance),
      hint: `${rangeShifts.filter((row) => row.status === 'closed').length} closed shifts`,
      icon: Banknote,
    },
  ]

  const csvColumns = [
    { label: 'Date', value: (row: BankLedgerRow) => row.entry_date },
    { label: 'Voucher', value: (row: BankLedgerRow) => row.entry_no },
    { label: 'Account', value: (row: BankLedgerRow) => bankMap.get(row.bank_account_id)?.name ?? '' },
    { label: 'Narration', value: (row: BankLedgerRow) => row.narration ?? '' },
    { label: 'Source', value: (row: BankLedgerRow) => sourceTypeLabels[row.source_type] ?? row.source_type },
    { label: 'In', value: (row: BankLedgerRow) => Number(row.debit) },
    { label: 'Out', value: (row: BankLedgerRow) => Number(row.credit) },
  ]

  return (
    <div>
      <PageHeader
        title="Cash & shift report"
        description="Drawer balances, every cash and bank movement, shift reconciliation and the expenses those drawers paid."
        actions={
          <>
            <RangeBadge from={from} to={to} />
            <ReportActions filename="cash-report" from={from} to={to} rows={rangeLedger} columns={csvColumns} />
          </>
        }
      />

      <ReportTabs />
      <div className="mb-4">
        <RangePicker from={from} to={to} onFrom={setFrom} onTo={setTo} />
      </div>

      <StatGrid stats={stats} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {banks.map((bank) => (
          <Card key={bank.bank_account_id} className="print-area">
            <CardContent>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold text-slate-900">{bank.name}</p>
                  <p className="text-[11px] text-slate-400">
                    {bank.kind === 'cash' ? 'Cash drawer' : bank.bank_name ?? 'Bank account'}
                  </p>
                </div>
                <Badge tone={bank.kind === 'cash' ? 'brand' : 'indigo'}>{bank.kind}</Badge>
              </div>
              <p className="mt-2 text-[19px] font-bold tracking-tight text-slate-900">{currency(bank.balance)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="print-area mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-slate-900">Cash & bank movements</p>
            <p className="text-[11.5px] text-slate-500">Posted vouchers touching a drawer or bank account</p>
          </div>
          <Badge tone="slate">{rangeLedger.length} movements</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead>
              <tr className={headRowClass}>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Voucher</th>
                <th className="px-4 py-2.5">Account</th>
                <th className="px-4 py-2.5">Narration</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5 text-right">In</th>
                <th className="px-4 py-2.5 text-right">Out</th>
              </tr>
            </thead>
            <tbody>
              {rangeLedger.slice(0, 60).map((row) => (
                <tr key={`${row.entry_id}-${row.bank_account_id}`} className={rowClass}>
                  <td className="px-4 py-2.5 text-[12px] text-slate-600">{formatDate(row.entry_date)}</td>
                  <td className="px-4 py-2.5 font-mono text-[11.5px] text-slate-700">{row.entry_no}</td>
                  <td className="px-4 py-2.5 text-[12px] text-slate-700">{bankMap.get(row.bank_account_id)?.name ?? '—'}</td>
                  <td className="px-4 py-2.5 text-[12px] text-slate-500">{row.narration ?? '—'}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone="slate">{sourceTypeLabels[row.source_type] ?? row.source_type}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-brand-700">
                    {Number(row.debit) ? currency(row.debit) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-rose-600">
                    {Number(row.credit) ? currency(row.credit) : '—'}
                  </td>
                </tr>
              ))}
              {rangeLedger.length === 0 ? <ReportEmpty colSpan={7} message="No cash or bank movements in this period." /> : null}
              {rangeLedger.length > 0 ? (
                <tr className="bg-slate-50/80">
                  <td colSpan={5} className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Totals
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[13px] font-bold text-brand-700">{currency(moneyIn)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[13px] font-bold text-rose-600">{currency(moneyOut)}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {rangeLedger.length > 60 ? (
          <div className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">
            Showing the latest 60 movements — export the CSV for the full period.
          </div>
        ) : null}
      </Card>

      <Card className="print-area mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-slate-900">Shift reconciliation</p>
            <p className="text-[11.5px] text-slate-500">Float, expected drawer and counted cash per shift</p>
          </div>
          <Badge tone={Math.abs(shiftVariance) < 0.01 ? 'brand' : 'amber'}>
            {Math.abs(shiftVariance) < 0.01 ? 'No variance' : `${currency(shiftVariance)} variance`}
          </Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] text-left">
            <thead>
              <tr className={headRowClass}>
                <th className="px-4 py-2.5">Shift</th>
                <th className="px-4 py-2.5">Branch</th>
                <th className="px-4 py-2.5">Cashier</th>
                <th className="px-4 py-2.5">Opened</th>
                <th className="px-4 py-2.5 text-right">Float</th>
                <th className="px-4 py-2.5 text-right">Expected</th>
                <th className="px-4 py-2.5 text-right">Counted</th>
                <th className="px-4 py-2.5 text-right">Difference</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {rangeShifts.map((shift) => (
                <tr key={shift.id} className={rowClass}>
                  <td className="px-4 py-2.5 font-mono text-[11.5px] font-semibold text-slate-800">{shift.shift_no}</td>
                  <td className="px-4 py-2.5 text-[12px] text-slate-600">{branchMap.get(shift.branch_id) ?? '—'}</td>
                  <td className="px-4 py-2.5 text-[12px] text-slate-700">{teamMap.get(shift.opened_by) ?? '—'}</td>
                  <td className="px-4 py-2.5 text-[11.5px] text-slate-500">{formatDateTime(shift.opened_at)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-600">{currency(shift.opening_float)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-600">
                    {shift.expected_amount === null ? '—' : currency(shift.expected_amount)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">
                    {shift.closing_amount === null ? '—' : currency(shift.closing_amount)}
                  </td>
                  <td
                    className={
                      shift.difference === null
                        ? 'px-4 py-2.5 text-right text-[12px] text-slate-400'
                        : Number(shift.difference) === 0
                          ? 'px-4 py-2.5 text-right font-mono text-[12px] font-semibold text-slate-700'
                          : 'px-4 py-2.5 text-right font-mono text-[12px] font-semibold text-rose-600'
                    }
                  >
                    {shift.difference === null ? '—' : currency(shift.difference)}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={shift.status === 'closed' ? 'brand' : 'amber'}>{shift.status}</Badge>
                  </td>
                </tr>
              ))}
              {rangeShifts.length === 0 ? <ReportEmpty colSpan={9} message="No shifts opened in this period." /> : null}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="print-area">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Expenses paid</p>
              <p className="text-[11.5px] text-slate-500">Money out of the drawer or bank</p>
            </div>
            <Badge tone="rose">{currency(sumBy(rangeExpenses, (row) => row.amount))}</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className={headRowClass}>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Head</th>
                  <th className="px-4 py-2.5">From</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rangeExpenses.map((row) => (
                  <tr key={row.id} className={rowClass}>
                    <td className="px-4 py-2.5 text-[11.5px] text-slate-500">{formatDate(row.expense_date)}</td>
                    <td className="px-4 py-2.5 text-[12px] text-slate-700">{accountMap.get(row.account_id)?.name ?? '—'}</td>
                    <td className="px-4 py-2.5 text-[12px] text-slate-600">
                      {row.bank_account_id ? bankMap.get(row.bank_account_id)?.name ?? '—' : row.method}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-rose-600">{currency(row.amount)}</td>
                  </tr>
                ))}
                {rangeExpenses.length === 0 ? <ReportEmpty colSpan={4} message="No expenses in this period." /> : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="print-area">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Other income</p>
              <p className="text-[11.5px] text-slate-500">Money into the drawer or bank</p>
            </div>
            <Badge tone="brand">{currency(sumBy(rangeIncomes, (row) => row.amount))}</Badge>
          </div>
          <CardContent className="space-y-1 pt-3">
            {rangeIncomes.map((row) => (
              <div key={row.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-slate-800">
                    {accountMap.get(row.account_id)?.name ?? 'Other income'}
                  </p>
                  <p className="text-[10.5px] text-slate-400">
                    {formatDate(row.income_date)} · {row.bank_account_id ? bankMap.get(row.bank_account_id)?.name ?? row.method : row.method}
                    {row.reference ? ` · ${row.reference}` : ''}
                  </p>
                </div>
                <span className="font-mono text-[12px] text-brand-700">{currency(row.amount)}</span>
              </div>
            ))}
            {rangeIncomes.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-slate-400">No other income in this period.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="mt-5 flex items-center gap-2 text-[11.5px] text-slate-400">
        <ArrowUpRight className="h-3.5 w-3.5" />
        In = debits to a cash or bank head, Out = credits. Rounding: every figure is 2 decimals.
        <span className="ml-3">{round2(moneyIn - moneyOut) >= 0 ? 'Net inflow' : 'Net outflow'} {currency(Math.abs(round2(moneyIn - moneyOut)))}</span>
      </div>
    </div>
  )
}
