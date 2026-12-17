import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Coins, Plus, Receipt, Search, TrendingUp, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { Textarea } from '../../components/ui/Textarea'
import { useAuth } from '../../context/AuthProvider'
import { useSettings } from '../../context/SettingsProvider'
import { supabase, logActivity } from '../../lib/supabase'
import type { Account, BankBalance } from '../../lib/finance'
import { canWrite } from '../../lib/permissions'
import { formatDate, toNumber } from '../../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

interface EntryRow {
  id: string
  amount: number
  method: string
  reference: string | null
  note: string | null
  bank_account_id: string | null
  account_id: string
  created_at: string
  expense_no?: string
  expense_date?: string
  income_no?: string
  income_date?: string
}

const config = {
  expense: {
    table: 'expenses' as const,
    rpc: 'create_expense',
    numberField: 'expense_no' as const,
    dateField: 'expense_date' as const,
    accountType: 'expense' as const,
    title: 'Expenses',
    description:
      'Rent, salaries, utilities, transport and every other running cost. Each entry debits the expense head and credits the cash or bank account it was paid from.',
    numberLabel: 'Expense',
    dateLabel: 'Expense date',
    headLabel: 'Expense head',
    sourceLabel: 'Paid from',
    amountLabel: 'Amount',
    submitLabel: 'Record expense',
    statTotal: 'Total expenses',
    statMonth: 'This month',
    statCount: 'Entries',
    statAvg: 'Average entry',
    icon: Receipt,
  },
  income: {
    table: 'incomes' as const,
    rpc: 'create_income',
    numberField: 'income_no' as const,
    dateField: 'income_date' as const,
    accountType: 'income' as const,
    title: 'Other income',
    description:
      'Non-sales income such as rent received, scrap sales, commission or bank interest. Each entry debits the receiving account and credits the income head.',
    numberLabel: 'Receipt',
    dateLabel: 'Received on',
    headLabel: 'Income head',
    sourceLabel: 'Received in',
    amountLabel: 'Amount',
    submitLabel: 'Record income',
    statTotal: 'Total income',
    statMonth: 'This month',
    statCount: 'Receipts',
    statAvg: 'Average receipt',
    icon: TrendingUp,
  },
}

export function FinanceEntriesPage({ mode }: { mode: 'expense' | 'income' }) {
  const cfg = config[mode]
  const { role } = useAuth()
  const { currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'finance')

  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [entryDate, setEntryDate] = useState(today())
  const [headId, setHeadId] = useState('')
  const [bankId, setBankId] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')

  const { data: rows = [], isLoading } = useQuery({
    queryKey: [cfg.table],
    queryFn: async () => {
      const { data, error } = await supabase.from(cfg.table).select('*').order(cfg.dateField, { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as unknown as EntryRow[]
    },
  })

  const { data: heads = [] } = useQuery({
    queryKey: ['accounts', cfg.accountType],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .eq('type', cfg.accountType)
        .eq('is_active', true)
        .order('code')
      if (error) throw new Error(error.message)
      return (data ?? []) as Account[]
    },
  })

  const { data: banks = [] } = useQuery({
    queryKey: ['bank-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('bank_balances').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as BankBalance[]
    },
  })

  const headMap = useMemo(() => new Map(heads.map((head) => [head.id, head])), [heads])
  const bankMap = useMemo(() => new Map(banks.map((bank) => [bank.bank_account_id, bank])), [banks])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return rows.filter((row) => {
      const head = headMap.get(row.account_id)
      const bank = row.bank_account_id ? bankMap.get(row.bank_account_id) : null
      return (
        !term ||
        (row[cfg.numberField] ?? '').toLowerCase().includes(term) ||
        (row.reference ?? '').toLowerCase().includes(term) ||
        (row.note ?? '').toLowerCase().includes(term) ||
        (head?.name ?? '').toLowerCase().includes(term) ||
        (bank?.name ?? '').toLowerCase().includes(term)
      )
    })
  }, [rows, search, headMap, bankMap, cfg.numberField])

  const monthPrefix = today().slice(0, 7)
  const total = rows.reduce((sum, row) => sum + Number(row.amount), 0)
  const thisMonth = rows
    .filter((row) => (row[cfg.dateField] ?? '').startsWith(monthPrefix))
    .reduce((sum, row) => sum + Number(row.amount), 0)

  const stats = [
    { label: cfg.statTotal, value: currency(total, { compact: true }), hint: `${rows.length} ${cfg.statCount.toLowerCase()}`, icon: cfg.icon },
    { label: cfg.statMonth, value: currency(thisMonth, { compact: true }), hint: 'Current calendar month', icon: CalendarDays },
    { label: cfg.statCount, value: rows.length, hint: 'All time', icon: Wallet },
    {
      label: cfg.statAvg,
      value: currency(rows.length ? total / rows.length : 0, { compact: true }),
      hint: 'Across every entry',
      icon: Coins,
    },
  ]

  const reset = () => {
    setEntryDate(today())
    setHeadId('')
    setBankId(banks[0]?.bank_account_id ?? '')
    setAmount('')
    setMethod('cash')
    setReference('')
    setNote('')
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!headId) throw new Error(`Choose an ${mode === 'expense' ? 'expense' : 'income'} head`)
      if (!bankId) throw new Error('Choose the account money moves through')
      if (toNumber(amount) <= 0) throw new Error('Enter an amount greater than zero')
      const shared = {
        p_account_id: headId,
        p_bank_account_id: bankId,
        p_amount: toNumber(amount),
        p_method: method,
        p_reference: reference.trim() || null,
        p_note: note.trim() || null,
      }
      const args = mode === 'expense' ? { ...shared, p_expense_date: entryDate } : { ...shared, p_income_date: entryDate }
      const { data, error } = await supabase.rpc(cfg.rpc, args)
      if (error) throw new Error(error.message)
      await logActivity(`${mode}.recorded`, mode, (data as string) ?? null, { amount: toNumber(amount), method })
    },
    onSuccess: async () => {
      toast.success(mode === 'expense' ? 'Expense recorded' : 'Income recorded')
      setModalOpen(false)
      reset()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [cfg.table] }),
        queryClient.invalidateQueries({ queryKey: ['bank-balances'] }),
        queryClient.invalidateQueries({ queryKey: ['bank-ledger'] }),
        queryClient.invalidateQueries({ queryKey: ['journal-entries'] }),
        queryClient.invalidateQueries({ queryKey: ['journal-lines'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div>
      <PageHeader
        title={cfg.title}
        description={cfg.description}
        actions={
          canManage ? (
            <Button
              onClick={() => {
                reset()
                setModalOpen(true)
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {cfg.submitLabel}
            </Button>
          ) : (
            <Badge tone="slate">Read-only</Badge>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <p className="mt-1 text-[23px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">{stat.hint}</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search voucher, head, reference or account"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="sm:max-w-sm"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">{filtered.length} entries</span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading entries…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={cfg.icon}
            title={rows.length === 0 ? `No ${cfg.title.toLowerCase()} yet` : 'Nothing matches'}
            description={
              rows.length === 0
                ? `Record your first ${mode} and it will post straight to the ledger.`
                : 'Try another search term.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">{cfg.numberLabel}</th>
                  <th className="px-4 py-2.5">{cfg.headLabel}</th>
                  <th className="px-4 py-2.5">{cfg.sourceLabel}</th>
                  <th className="px-4 py-2.5">Method</th>
                  <th className="px-4 py-2.5">Reference</th>
                  <th className="px-4 py-2.5">Note</th>
                  <th className="px-4 py-2.5 text-right">{cfg.amountLabel}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const head = headMap.get(row.account_id)
                  const bank = row.bank_account_id ? bankMap.get(row.bank_account_id) : null
                  return (
                    <tr key={row.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-mono text-[12px] font-semibold text-slate-800">
                          {row[cfg.numberField] ?? '—'}
                        </p>
                        <p className="text-[11px] text-slate-400">{formatDate(row[cfg.dateField])}</p>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-700">
                        {head ? `${head.code} · ${head.name}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-700">{bank?.name ?? '—'}</td>
                      <td className="px-4 py-3">
                        <Badge tone={row.method === 'cash' ? 'brand' : row.method === 'bank' ? 'indigo' : 'slate'}>
                          {row.method}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-slate-500">{row.reference ?? '—'}</td>
                      <td className="px-4 py-3 text-[12px] text-slate-500">{row.note ?? '—'}</td>
                      <td className="px-4 py-3 text-right text-[13px] font-semibold text-slate-900">
                        {currency(row.amount)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">
          Entries are posted to the ledger immediately and cannot be edited — reverse them with a journal voucher.
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={cfg.submitLabel}
        description={`Choose the ${mode} head and the cash or bank account it moves through.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              {cfg.submitLabel}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={cfg.dateLabel} type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} />
          <Input
            label={cfg.amountLabel}
            type="number"
            min={0}
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0.00"
          />
          <Select
            label={cfg.headLabel}
            value={headId}
            onChange={(event) => setHeadId(event.target.value)}
            placeholder="Choose head"
            options={heads.map((head) => ({ value: head.id, label: `${head.code} · ${head.name}` }))}
            containerClassName="sm:col-span-2"
          />
          <Select
            label={cfg.sourceLabel}
            value={bankId}
            onChange={(event) => setBankId(event.target.value)}
            placeholder="Choose account"
            options={banks.map((bank) => ({
              value: bank.bank_account_id,
              label: `${bank.name} · ${currency(bank.balance, { decimals: false })}`,
            }))}
          />
          <Select
            label="Method"
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'bank', label: 'Bank transfer' },
              { value: 'mobile', label: 'Mobile wallet' },
              { value: 'cheque', label: 'Cheque' },
              { value: 'card', label: 'Card' },
            ]}
          />
          <Input
            label="Reference"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Bill / cheque no."
            containerClassName="sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Optional memo"
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
