import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, ChevronDown, ChevronRight, FileSpreadsheet, Plus, Search, Trash2 } from 'lucide-react'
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
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { logActivity, supabase } from '../lib/supabase'
import {
  accountTypeMeta,
  round2,
  sourceTypeLabels,
  type Account,
  type JournalEntry,
  type JournalLine,
} from '../lib/finance'
import { canWrite } from '../lib/permissions'
import { cn, formatDate, toNumber, uid } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

interface DraftLine {
  key: string
  accountId: string
  debit: string
  credit: string
  memo: string
}

const newLine = (): DraftLine => ({ key: uid('line'), accountId: '', debit: '', credit: '', memo: '' })

const toneFor = (sourceType: string) => {
  if (sourceType === 'manual') return 'indigo' as const
  if (sourceType === 'opening') return 'amber' as const
  if (sourceType === 'reversal') return 'rose' as const
  return 'slate' as const
}

export function JournalVouchers() {
  const { role } = useAuth()
  const { currency } = useSettings()
  const queryClient = useQueryClient()
  const canPost = canWrite(role, 'finance')
  const canReverse = canWrite(role, 'finance_admin')

  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [entryDate, setEntryDate] = useState(today())
  const [narration, setNarration] = useState('')
  const [draft, setDraft] = useState<DraftLine[]>([newLine(), newLine()])
  const [voiding, setVoiding] = useState<JournalEntry | null>(null)

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['journal-entries'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('journal_entries')
        .select('*')
        .order('entry_date', { ascending: false })
        .order('entry_no', { ascending: false })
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

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('*').order('code')
      if (error) throw new Error(error.message)
      return (data ?? []) as Account[]
    },
  })

  const accountMap = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts])
  const linesByEntry = useMemo(() => {
    const map = new Map<string, JournalLine[]>()
    for (const line of lines) {
      const list = map.get(line.entry_id) ?? []
      list.push(line)
      map.set(line.entry_id, list)
    }
    return map
  }, [lines])

  const activeAccounts = useMemo(() => accounts.filter((account) => account.is_active), [accounts])
  const accountOptions = useMemo(
    () =>
      activeAccounts.map((account) => ({
        value: account.id,
        label: `${account.code} · ${account.name}`,
      })),
    [activeAccounts],
  )

  const reversedIds = useMemo(
    () => new Set(entries.filter((entry) => entry.reversal_of).map((entry) => entry.reversal_of as string)),
    [entries],
  )

  const totals = useMemo(() => {
    return {
      entries: entries.length,
      posted: entries.length,
      manual: entries.filter((entry) => entry.source_type === 'manual' && !entry.reversal_of).length,
      voided: reversedIds.size,
    }
  }, [entries, reversedIds])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return entries.filter((entry) => {
      const entryLines = linesByEntry.get(entry.id) ?? []
      const matchesTerm =
        !term ||
        entry.entry_no.toLowerCase().includes(term) ||
        (entry.narration ?? '').toLowerCase().includes(term) ||
        entryLines.some((line) => (accountMap.get(line.account_id)?.name ?? '').toLowerCase().includes(term))
      const matchesSource = !sourceFilter || entry.source_type === sourceFilter
      return matchesTerm && matchesSource
    })
  }, [entries, search, sourceFilter, linesByEntry, accountMap])

  const sourceOptions = useMemo(() => {
    const seen = new Set(entries.map((entry) => entry.source_type))
    return Array.from(seen)
      .sort()
      .map((value) => ({ value, label: sourceTypeLabels[value] ?? value }))
  }, [entries])

  const draftTotals = useMemo(() => {
    const debit = round2(draft.reduce((sum, line) => sum + toNumber(line.debit), 0))
    const credit = round2(draft.reduce((sum, line) => sum + toNumber(line.credit), 0))
    return { debit, credit, difference: round2(debit - credit) }
  }, [draft])

  const resetDraft = () => {
    setEntryDate(today())
    setNarration('')
    setDraft([newLine(), newLine()])
  }

  const save = useMutation({
    mutationFn: async () => {
      const payload = draft
        .filter((line) => line.accountId && (toNumber(line.debit) > 0 || toNumber(line.credit) > 0))
        .map((line) => ({
          account_id: line.accountId,
          debit: round2(toNumber(line.debit)),
          credit: round2(toNumber(line.credit)),
          memo: line.memo.trim() || null,
        }))
      if (payload.length < 2) throw new Error('A voucher needs at least two lines')
      if (draftTotals.difference !== 0) throw new Error('Debits and credits must match before posting')
      if (draftTotals.debit <= 0) throw new Error('Enter an amount')
      const { data, error } = await supabase.rpc('create_journal_entry', {
        p_entry_date: entryDate,
        p_narration: narration.trim() || 'Manual journal',
        p_lines: payload,
      })
      if (error) throw new Error(error.message)
      await logActivity('journal.posted', 'journal_entry', (data as string) ?? null, {
        amount: draftTotals.debit,
      })
    },
    onSuccess: async () => {
      toast.success('Voucher posted')
      setModalOpen(false)
      resetDraft()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['journal-entries'] }),
        queryClient.invalidateQueries({ queryKey: ['journal-lines'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['bank-balances'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const voidEntry = useMutation({
    mutationFn: async (entry: JournalEntry) => {
      const { error } = await supabase.rpc('void_journal_entry', { p_entry_id: entry.id })
      if (error) throw new Error(error.message)
      await logActivity('journal.voided', 'journal_entry', entry.id, { entry_no: entry.entry_no })
    },
    onSuccess: async () => {
      toast.success('Voucher reversed')
      setVoiding(null)
      await Promise.all([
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
        title="Journal vouchers"
        description="The double-entry book of record. Sales, purchases, payments, returns, damages and stock counts post here automatically; use a manual voucher for adjustments, accruals and corrections."
        actions={
          canPost ? (
            <Button
              onClick={() => {
                resetDraft()
                setModalOpen(true)
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              New voucher
            </Button>
          ) : (
            <Badge tone="slate">Read-only</Badge>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Vouchers', value: totals.entries, hint: `${totals.posted} posted` },
          { label: 'Manual journals', value: totals.manual, hint: 'Adjustments and accruals' },
          { label: 'Reversed', value: totals.voided, hint: 'Voided with a mirror entry' },
          { label: 'Lines in ledger', value: lines.length, hint: 'Posted debit and credit legs' },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent>
              <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
              <p className="mt-1 text-[23px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
              <p className="mt-0.5 text-[12px] text-slate-500">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search voucher no, narration or account"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="sm:max-w-sm"
          />
          <Select
            value={sourceFilter}
            onChange={(event) => setSourceFilter(event.target.value)}
            options={[{ value: '', label: 'All sources' }, ...sourceOptions]}
            containerClassName="sm:w-48"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">{filtered.length} vouchers</span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading vouchers…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title={entries.length === 0 ? 'No vouchers yet' : 'No vouchers match'}
            description="Post a sale, receive goods or write a manual journal and it will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="w-8 px-4 py-2.5" />
                  <th className="px-4 py-2.5">Voucher</th>
                  <th className="px-4 py-2.5">Narration</th>
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const entryLines = linesByEntry.get(entry.id) ?? []
                  const amount = entryLines.reduce((sum, line) => sum + Number(line.debit), 0)
                  const open = expanded === entry.id
                  const isReversal = Boolean(entry.reversal_of)
                  const wasReversed = reversedIds.has(entry.id)
                  const canVoid =
                    canReverse && entry.source_type === 'manual' && !isReversal && !wasReversed && entry.status === 'posted'
                  return (
                    <Fragment key={entry.id}>
                      <tr
                        className="cursor-pointer border-b border-slate-50 hover:bg-slate-50/60"
                        onClick={() => setExpanded(open ? null : entry.id)}
                      >
                        <td className="px-4 py-3 text-slate-400">
                          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-mono text-[12px] font-semibold text-slate-800">{entry.entry_no}</p>
                          <p className="text-[11px] text-slate-400">{formatDate(entry.entry_date)}</p>
                        </td>
                        <td className="px-4 py-3 text-[12.5px] text-slate-700">{entry.narration ?? '—'}</td>
                        <td className="px-4 py-3">
                          <Badge tone={toneFor(entry.source_type)}>
                            {sourceTypeLabels[entry.source_type] ?? entry.source_type}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right text-[13px] font-semibold text-slate-900">
                          {currency(amount)}
                        </td>
                        <td className="px-4 py-3">
                          {isReversal ? (
                            <Badge tone="amber">Reversal</Badge>
                          ) : wasReversed ? (
                            <Badge tone="rose">Reversed</Badge>
                          ) : (
                            <Badge tone="brand">Posted</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canVoid ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(event) => {
                                event.stopPropagation()
                                setVoiding(entry)
                              }}
                              leftIcon={<Ban className="h-3.5 w-3.5" />}
                            >
                              Reverse
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                      {open ? (
                        <tr className="border-b border-slate-50 bg-slate-50/60">
                          <td />
                          <td colSpan={6} className="px-4 py-3">
                            <table className="w-full text-left">
                              <thead>
                                <tr className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                  <th className="py-1.5 pr-3">Account</th>
                                  <th className="py-1.5 pr-3">Memo</th>
                                  <th className="py-1.5 pr-3 text-right">Debit</th>
                                  <th className="py-1.5 text-right">Credit</th>
                                </tr>
                              </thead>
                              <tbody>
                                {entryLines.map((line) => {
                                  const account = accountMap.get(line.account_id)
                                  return (
                                    <tr key={line.id} className="border-t border-slate-200/60">
                                      <td className="py-1.5 pr-3 text-[12px] text-slate-700">
                                        <span className="font-mono text-[11px] text-slate-400">{account?.code}</span>{' '}
                                        {account?.name ?? 'Unknown account'}
                                        {account ? (
                                          <span className="ml-1.5 text-[10px] text-slate-400">
                                            {accountTypeMeta[account.type].label}
                                          </span>
                                        ) : null}
                                      </td>
                                      <td className="py-1.5 pr-3 text-[11.5px] text-slate-500">{line.memo ?? '—'}</td>
                                      <td className="py-1.5 pr-3 text-right font-mono text-[12px] text-slate-800">
                                        {Number(line.debit) ? currency(line.debit) : '—'}
                                      </td>
                                      <td className="py-1.5 text-right font-mono text-[12px] text-slate-800">
                                        {Number(line.credit) ? currency(line.credit) : '—'}
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">
          Every voucher balances by construction — the database rejects anything else.
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Manual journal voucher"
        description="Debit one or more heads and credit the same total. Use it for accruals, depreciation and corrections."
        size="xl"
        footer={
          <>
            <div className="mr-auto text-[12px] font-medium">
              <span className={cn(draftTotals.difference === 0 ? 'text-brand-700' : 'text-rose-600')}>
                Dr {currency(draftTotals.debit)} · Cr {currency(draftTotals.credit)}
              </span>
              {draftTotals.difference !== 0 ? (
                <span className="ml-2 text-rose-500">Out by {currency(Math.abs(draftTotals.difference))}</span>
              ) : null}
            </div>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              Post voucher
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Voucher date" type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} />
          <Input
            label="Narration"
            value={narration}
            onChange={(event) => setNarration(event.target.value)}
            placeholder="e.g. Depreciation for December"
            containerClassName="sm:col-span-2"
          />
        </div>

        <div className="mt-4 space-y-2">
          {draft.map((line, index) => (
            <div key={line.key} className="grid grid-cols-12 items-end gap-2">
              <Select
                label={index === 0 ? 'Account' : undefined}
                value={line.accountId}
                onChange={(event) =>
                  setDraft((prev) =>
                    prev.map((row) => (row.key === line.key ? { ...row, accountId: event.target.value } : row)),
                  )
                }
                placeholder="Choose account"
                options={accountOptions}
                containerClassName="col-span-6"
              />
              <Input
                label={index === 0 ? 'Debit' : undefined}
                type="number"
                min={0}
                step="0.01"
                value={line.debit}
                onChange={(event) =>
                  setDraft((prev) =>
                    prev.map((row) =>
                      row.key === line.key ? { ...row, debit: event.target.value, credit: '' } : row,
                    ),
                  )
                }
                placeholder="0.00"
                containerClassName="col-span-3"
              />
              <Input
                label={index === 0 ? 'Credit' : undefined}
                type="number"
                min={0}
                step="0.01"
                value={line.credit}
                onChange={(event) =>
                  setDraft((prev) =>
                    prev.map((row) =>
                      row.key === line.key ? { ...row, credit: event.target.value, debit: '' } : row,
                    ),
                  )
                }
                placeholder="0.00"
                containerClassName="col-span-3"
              />
              <div className="col-span-11">
                <Input
                  value={line.memo}
                  onChange={(event) =>
                    setDraft((prev) =>
                      prev.map((row) => (row.key === line.key ? { ...row, memo: event.target.value } : row)),
                    )
                  }
                  placeholder="Line memo (optional)"
                />
              </div>
              <div className="col-span-1 pb-1.5">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Remove line"
                  disabled={draft.length <= 2}
                  onClick={() => setDraft((prev) => prev.filter((row) => row.key !== line.key))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setDraft((prev) => [...prev, newLine()])}
          >
            Add line
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(voiding)}
        onClose={() => setVoiding(null)}
        title="Reverse voucher"
        description="A mirror entry is posted with today's date and the original is marked reversed. Nothing is deleted."
        footer={
          <>
            <Button variant="secondary" onClick={() => setVoiding(null)}>
              Keep voucher
            </Button>
            <Button
              variant="danger"
              loading={voidEntry.isPending}
              onClick={() => (voiding ? voidEntry.mutate(voiding) : undefined)}
            >
              Reverse voucher
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600">
          {voiding ? `${voiding.entry_no} · ${voiding.narration ?? 'Manual journal'}` : ''}
        </p>
      </Modal>
    </div>
  )
}
