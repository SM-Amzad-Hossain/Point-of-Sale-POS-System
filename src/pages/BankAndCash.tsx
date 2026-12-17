import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, Banknote, Landmark, Plus, Search, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Select } from '../components/ui/Select'
import { Textarea } from '../components/ui/Textarea'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { logActivity, supabase } from '../lib/supabase'
import { sourceTypeLabels, type Account, type BankBalance, type BankLedgerRow } from '../lib/finance'
import { canWrite } from '../lib/permissions'
import { formatDate, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

export function BankAndCash() {
  const { role } = useAuth()
  const { currency, branches } = useSettings()
  const queryClient = useQueryClient()
  const canTransfer = canWrite(role, 'finance')
  const canManage = canWrite(role, 'settings')

  const [search, setSearch] = useState('')
  const [accountFilter, setAccountFilter] = useState('')
  const [transferOpen, setTransferOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [amount, setAmount] = useState('')
  const [entryDate, setEntryDate] = useState(today())
  const [note, setNote] = useState('')
  const [accountForm, setAccountForm] = useState({
    name: '',
    kind: 'bank',
    bank_name: '',
    account_no: '',
    branch_id: '',
    account_id: '',
  })

  const { data: banks = [], isLoading } = useQuery({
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
      const { data, error } = await supabase
        .from('bank_ledger')
        .select('*')
        .order('entry_date', { ascending: false })
        .limit(300)
      if (error) throw new Error(error.message)
      return (data ?? []) as BankLedgerRow[]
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

  const bankMap = useMemo(() => new Map(banks.map((bank) => [bank.bank_account_id, bank])), [banks])
  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])

  const cashTotal = banks.filter((bank) => bank.kind === 'cash').reduce((sum, bank) => sum + Number(bank.balance), 0)
  const bankTotal = banks.filter((bank) => bank.kind === 'bank').reduce((sum, bank) => sum + Number(bank.balance), 0)

  const filteredLedger = useMemo(() => {
    const term = search.trim().toLowerCase()
    return ledger.filter((row) => {
      const bank = bankMap.get(row.bank_account_id)
      const matchesTerm =
        !term ||
        row.entry_no.toLowerCase().includes(term) ||
        (row.narration ?? '').toLowerCase().includes(term) ||
        (bank?.name ?? '').toLowerCase().includes(term)
      const matchesAccount = !accountFilter || row.bank_account_id === accountFilter
      return matchesTerm && matchesAccount
    })
  }, [ledger, search, accountFilter, bankMap])

  const assetAccounts = useMemo(
    () =>
      accounts
        .filter((account) => account.type === 'asset' && account.system_key !== 'receivable')
        .map((account) => ({ value: account.id, label: `${account.code} · ${account.name}` })),
    [accounts],
  )

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['bank-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['bank-ledger'] }),
      queryClient.invalidateQueries({ queryKey: ['journal-entries'] }),
      queryClient.invalidateQueries({ queryKey: ['journal-lines'] }),
      queryClient.invalidateQueries({ queryKey: ['accounts'] }),
    ])
  }

  const transfer = useMutation({
    mutationFn: async () => {
      if (!fromId || !toId) throw new Error('Choose both accounts')
      if (fromId === toId) throw new Error('Source and destination must differ')
      if (toNumber(amount) <= 0) throw new Error('Enter an amount greater than zero')
      const { data, error } = await supabase.rpc('transfer_funds', {
        p_from_bank_id: fromId,
        p_to_bank_id: toId,
        p_amount: toNumber(amount),
        p_entry_date: entryDate,
        p_note: note.trim() || null,
      })
      if (error) throw new Error(error.message)
      await logActivity('funds.transferred', 'bank_account', fromId, {
        to: toId,
        amount: toNumber(amount),
        entry: data,
      })
    },
    onSuccess: async () => {
      toast.success('Transfer posted')
      setTransferOpen(false)
      setAmount('')
      setNote('')
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const createAccount = useMutation({
    mutationFn: async () => {
      if (!accountForm.name.trim()) throw new Error('Enter an account name')
      if (!accountForm.account_id) throw new Error('Choose the ledger account it posts to')
      const { data, error } = await supabase
        .from('bank_accounts')
        .insert({
          name: accountForm.name.trim(),
          kind: accountForm.kind,
          bank_name: accountForm.bank_name.trim() || null,
          account_no: accountForm.account_no.trim() || null,
          branch_id: accountForm.branch_id || null,
          account_id: accountForm.account_id,
        })
        .select('id')
        .single()
      if (error) throw new Error(error.message)
      await logActivity('bank_account.created', 'bank_account', data?.id ?? null, { name: accountForm.name })
    },
    onSuccess: async () => {
      toast.success('Account added')
      setAccountOpen(false)
      setAccountForm({ name: '', kind: 'bank', bank_name: '', account_no: '', branch_id: '', account_id: '' })
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const stats = [
    { label: 'Cash in hand', value: currency(cashTotal), hint: 'Drawers and counter cash', icon: Wallet },
    { label: 'Bank balance', value: currency(bankTotal), hint: 'Across all bank accounts', icon: Landmark },
    { label: 'Total liquidity', value: currency(cashTotal + bankTotal), hint: 'Cash plus bank', icon: Banknote },
    {
      label: 'Movements',
      value: ledger.length,
      hint: 'Latest ledger postings',
      icon: ArrowLeftRight,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Bank & cash"
        description="Every cash drawer and bank account with its running balance. Sales receipts, supplier payments, expenses and transfers all move through here."
        actions={
          <>
            {canManage ? (
              <Button variant="secondary" onClick={() => setAccountOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
                Add account
              </Button>
            ) : null}
            {canTransfer ? (
              <Button
                onClick={() => {
                  setFromId(banks[0]?.bank_account_id ?? '')
                  setToId(banks[1]?.bank_account_id ?? '')
                  setEntryDate(today())
                  setTransferOpen(true)
                }}
                leftIcon={<ArrowLeftRight className="h-4 w-4" />}
              >
                Transfer funds
              </Button>
            ) : (
              <Badge tone="slate">Read-only</Badge>
            )}
          </>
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
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {isLoading ? (
          <Card>
            <CardContent className="text-sm text-slate-500">Loading accounts…</CardContent>
          </Card>
        ) : (
          banks.map((bank) => (
            <Card key={bank.bank_account_id}>
              <CardContent>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-semibold text-slate-900">{bank.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {bank.kind === 'cash' ? 'Cash drawer' : bank.bank_name ?? 'Bank account'}
                      {bank.account_no ? ` · ${bank.account_no}` : ''}
                    </p>
                  </div>
                  <Badge tone={bank.kind === 'cash' ? 'brand' : 'indigo'}>{bank.kind}</Badge>
                </div>
                <p className="mt-3 text-[20px] font-bold tracking-tight text-slate-900">{currency(bank.balance)}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {branchMap.get(bank.branch_id ?? '')?.name ?? 'All branches'} · GL {bank.account_code}
                </p>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search voucher, narration or account"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="sm:max-w-sm"
          />
          <Select
            value={accountFilter}
            onChange={(event) => setAccountFilter(event.target.value)}
            options={[
              { value: '', label: 'All accounts' },
              ...banks.map((bank) => ({ value: bank.bank_account_id, label: bank.name })),
            ]}
            containerClassName="sm:w-52"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">{filteredLedger.length} movements</span>
        </div>

        {filteredLedger.length === 0 ? (
          <EmptyState
            icon={Banknote}
            title="No movements yet"
            description="Take a cash sale, pay a supplier or transfer funds and the ledger will fill up."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Voucher</th>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Narration</th>
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-4 py-2.5 text-right">In</th>
                  <th className="px-4 py-2.5 text-right">Out</th>
                </tr>
              </thead>
              <tbody>
                {filteredLedger.map((row) => {
                  const bank = bankMap.get(row.bank_account_id)
                  return (
                    <tr
                      key={`${row.entry_id}-${row.bank_account_id}`}
                      className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60"
                    >
                      <td className="px-4 py-3">
                        <p className="font-mono text-[12px] font-semibold text-slate-800">{row.entry_no}</p>
                        <p className="text-[11px] text-slate-400">{formatDate(row.entry_date)}</p>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-700">{bank?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-[12px] text-slate-500">{row.narration ?? '—'}</td>
                      <td className="px-4 py-3">
                        <Badge tone="slate">{sourceTypeLabels[row.source_type] ?? row.source_type}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right text-[12.5px] font-semibold text-brand-700">
                        {Number(row.debit) ? currency(row.debit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-[12.5px] font-semibold text-rose-600">
                        {Number(row.credit) ? currency(row.credit) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transfer funds"
        description="Move money between drawers and bank accounts. Both legs post in one balanced voucher."
        footer={
          <>
            <Button variant="secondary" onClick={() => setTransferOpen(false)}>
              Cancel
            </Button>
            <Button loading={transfer.isPending} onClick={() => transfer.mutate()}>
              Post transfer
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="From"
            value={fromId}
            onChange={(event) => setFromId(event.target.value)}
            placeholder="Choose account"
            options={banks.map((bank) => ({
              value: bank.bank_account_id,
              label: `${bank.name} · ${currency(bank.balance, { decimals: false })}`,
            }))}
          />
          <Select
            label="To"
            value={toId}
            onChange={(event) => setToId(event.target.value)}
            placeholder="Choose account"
            options={banks.map((bank) => ({
              value: bank.bank_account_id,
              label: `${bank.name} · ${currency(bank.balance, { decimals: false })}`,
            }))}
          />
          <Input
            label="Amount"
            type="number"
            min={0}
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0.00"
          />
          <Input label="Date" type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} />
          <div className="sm:col-span-2">
            <Textarea
              label="Note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Bank deposit slip no. or reason"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title="Add bank or cash account"
        description="Link the account to its ledger head so every movement lands in the right place."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAccountOpen(false)}>
              Cancel
            </Button>
            <Button loading={createAccount.isPending} onClick={() => createAccount.mutate()}>
              Add account
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Name"
            value={accountForm.name}
            onChange={(event) => setAccountForm((prev) => ({ ...prev, name: event.target.value }))}
            placeholder="e.g. BRAC Bank — Main"
          />
          <Select
            label="Kind"
            value={accountForm.kind}
            onChange={(event) => setAccountForm((prev) => ({ ...prev, kind: event.target.value }))}
            options={[
              { value: 'bank', label: 'Bank' },
              { value: 'cash', label: 'Cash' },
            ]}
          />
          <Input
            label="Bank name"
            value={accountForm.bank_name}
            onChange={(event) => setAccountForm((prev) => ({ ...prev, bank_name: event.target.value }))}
            placeholder="City Bank"
          />
          <Input
            label="Account number"
            value={accountForm.account_no}
            onChange={(event) => setAccountForm((prev) => ({ ...prev, account_no: event.target.value }))}
            placeholder="0123 4567 8901"
          />
          <Select
            label="Branch"
            value={accountForm.branch_id}
            onChange={(event) => setAccountForm((prev) => ({ ...prev, branch_id: event.target.value }))}
            placeholder="All branches"
            options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
          />
          <Select
            label="Ledger head"
            value={accountForm.account_id}
            onChange={(event) => setAccountForm((prev) => ({ ...prev, account_id: event.target.value }))}
            placeholder="Choose asset account"
            options={assetAccounts}
            hint="Asset accounts only"
          />
        </div>
      </Modal>
    </div>
  )
}
