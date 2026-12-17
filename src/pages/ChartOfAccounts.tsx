import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Coins, Landmark, Layers, Pencil, Plus, Scale, Search } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Select } from '../components/ui/Select'
import { Switch } from '../components/ui/Switch'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { logActivity, supabase } from '../lib/supabase'
import {
  accountTypeMeta,
  accountTypes,
  naturalBalance,
  round2,
  type AccountBalance,
  type AccountType,
} from '../lib/finance'
import { canWrite } from '../lib/permissions'
import { cn, toNumber } from '../lib/utils'

const emptyForm = {
  code: '',
  name: '',
  type: 'expense' as AccountType,
  opening_balance: '0',
  is_active: true,
}

export function ChartOfAccounts() {
  const { role } = useAuth()
  const { currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'settings')

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'' | AccountType>('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AccountBalance | null>(null)
  const [form, setForm] = useState(emptyForm)

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('account_balances').select('*').order('code')
      if (error) throw new Error(error.message)
      return (data ?? []) as AccountBalance[]
    },
  })

  const totals = useMemo(() => {
    const byType = new Map<AccountType, number>()
    for (const account of accounts) {
      const balance = naturalBalance(account.type, Number(account.balance))
      byType.set(account.type, round2((byType.get(account.type) ?? 0) + balance))
    }
    const income = byType.get('income') ?? 0
    const expense = byType.get('expense') ?? 0
    return {
      assets: byType.get('asset') ?? 0,
      liabilities: byType.get('liability') ?? 0,
      equity: byType.get('equity') ?? 0,
      result: round2(income - expense),
    }
  }, [accounts])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return accounts.filter((account) => {
      const matchesTerm =
        !term ||
        account.code.toLowerCase().includes(term) ||
        account.name.toLowerCase().includes(term) ||
        (account.system_key ?? '').toLowerCase().includes(term)
      const matchesType = !typeFilter || account.type === typeFilter
      return matchesTerm && matchesType
    })
  }, [accounts, search, typeFilter])

  const grouped = useMemo(() => {
    return accountTypes
      .map((type) => ({ type, rows: filtered.filter((account) => account.type === type) }))
      .filter((group) => group.rows.length > 0)
  }, [filtered])

  const stats = [
    { label: 'Total assets', value: currency(totals.assets, { compact: true }), hint: 'Cash, bank, stock, receivables', icon: Landmark },
    { label: 'Liabilities', value: currency(totals.liabilities, { compact: true }), hint: 'Payables and VAT due', icon: Scale },
    { label: 'Equity', value: currency(totals.equity, { compact: true }), hint: 'Capital and retained earnings', icon: Layers },
    {
      label: 'Net result',
      value: currency(totals.result, { compact: true }),
      hint: 'Income less expenses to date',
      icon: Coins,
    },
  ]

  const openCreate = () => {
    setEditing(null)
    const highest = accounts.reduce((max, account) => {
      const value = Number(account.code)
      return Number.isFinite(value) ? Math.max(max, value) : max
    }, 0)
    setForm({ ...emptyForm, code: String(highest + 10) })
    setModalOpen(true)
  }

  const openEdit = (account: AccountBalance) => {
    setEditing(account)
    setForm({
      code: account.code,
      name: account.name,
      type: account.type,
      opening_balance: String(account.opening_balance ?? 0),
      is_active: account.is_active,
    })
    setModalOpen(true)
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!form.code.trim()) throw new Error('Enter an account code')
      if (!form.name.trim()) throw new Error('Enter an account name')
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        type: form.type,
        opening_balance: toNumber(form.opening_balance),
        is_active: form.is_active,
      }
      if (editing) {
        const { error } = await supabase.from('accounts').update(payload).eq('id', editing.id)
        if (error) throw new Error(error.message)
        await logActivity('account.updated', 'account', editing.id, { code: payload.code })
      } else {
        const { data, error } = await supabase.from('accounts').insert(payload).select('id').single()
        if (error) throw new Error(error.message)
        await logActivity('account.created', 'account', data?.id ?? null, { code: payload.code })
      }
    },
    onSuccess: async () => {
      toast.success(editing ? 'Account updated' : 'Account created')
      setModalOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['accounts'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div>
      <PageHeader
        title="Chart of accounts"
        description="Every head the ledger posts to — assets, liabilities, equity, income and expenses. System heads are wired to sales, purchases, payments and stock movements."
        actions={
          canManage ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              New account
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
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search code, name or system key"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="sm:max-w-sm"
          />
          <Select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value as '' | AccountType)}
            options={[
              { value: '', label: 'All types' },
              ...accountTypes.map((type) => ({ value: type, label: accountTypeMeta[type].plural })),
            ]}
            containerClassName="sm:w-44"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">{filtered.length} accounts</span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading chart of accounts…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Coins}
            title="No accounts match"
            description="Try a different search term, or seed a fresh head with a code and type."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">System key</th>
                  <th className="px-4 py-2.5 text-right">Debits</th>
                  <th className="px-4 py-2.5 text-right">Credits</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {grouped.map((group) => (
                  <Fragment key={group.type}>
                    <tr key={group.type} className="bg-slate-50/80">
                      <td colSpan={8} className="px-4 py-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          {accountTypeMeta[group.type].plural}
                        </span>
                        <span className="ml-2 text-[11px] text-slate-400">{accountTypeMeta[group.type].blurb}</span>
                      </td>
                    </tr>
                    {group.rows.map((account) => (
                      <tr key={account.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-mono text-[12px] font-semibold text-slate-800">{account.code}</td>
                        <td className="px-4 py-3">
                          <p className={cn('text-[13px] font-medium text-slate-800', !account.is_active && 'text-slate-400 line-through')}>
                            {account.name}
                          </p>
                          {!account.is_active ? <p className="text-[10.5px] text-slate-400">Inactive</p> : null}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={accountTypeMeta[account.type].tone}>{accountTypeMeta[account.type].label}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          {account.system_key ? (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-600">
                              {account.system_key}
                            </span>
                          ) : (
                            <span className="text-[11.5px] text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-[12px] text-slate-500">
                          {Number(account.total_debit) ? currency(account.total_debit) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-[12px] text-slate-500">
                          {Number(account.total_credit) ? currency(account.total_credit) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-[13px] font-semibold text-slate-900">
                          {currency(naturalBalance(account.type, Number(account.balance)))}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canManage && !account.system_key ? (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEdit(account)}
                              aria-label={`Edit ${account.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">
          Balances come straight from posted journal entries. System heads cannot be renamed or removed.
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit account' : 'New account'}
        description="Codes decide the order heads appear in the ledger and statements."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              {editing ? 'Save account' : 'Create account'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Code"
            value={form.code}
            onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            placeholder="6100"
          />
          <Select
            label="Type"
            value={form.type}
            onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value as AccountType }))}
            options={accountTypes.map((type) => ({ value: type, label: accountTypeMeta[type].label }))}
          />
          <Input
            label="Account name"
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            placeholder="Marketing"
            containerClassName="sm:col-span-2"
          />
          <Input
            label="Opening balance"
            type="number"
            step="0.01"
            value={form.opening_balance}
            onChange={(event) => setForm((prev) => ({ ...prev, opening_balance: event.target.value }))}
            hint="Natural side of the account"
            containerClassName="sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <Switch
              checked={form.is_active}
              onChange={(value) => setForm((prev) => ({ ...prev, is_active: value }))}
              label="Active"
              description="Inactive heads stay in history but cannot be picked on new vouchers."
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
