import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, BookOpen, HandCoins, Scale } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { Select } from '../../components/ui/Select'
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
import { round2 } from '../../lib/finance'
import { startOfYear, today, withinRange } from '../../lib/reports'
import { cn, formatDate } from '../../lib/utils'

type PartyKind = 'customer' | 'supplier'

interface Party {
  id: string
  code: string | null
  name: string
  phone: string | null
  opening_balance: number
}

interface LedgerEntry {
  entry_date: string
  created_at: string
  kind: string
  doc_no: string
  description: string
  debit: number
  credit: number
}

const kindLabels: Record<string, string> = {
  invoice: 'Invoice',
  sale_return: 'Sales return',
  receipt: 'Receipt',
  purchase: 'Purchase',
  purchase_return: 'Purchase return',
  payment: 'Payment',
}

const kindTone: Record<string, 'brand' | 'rose' | 'amber' | 'indigo' | 'slate'> = {
  invoice: 'slate',
  sale_return: 'rose',
  receipt: 'brand',
  purchase: 'indigo',
  purchase_return: 'rose',
  payment: 'brand',
}

export function StatementsReport() {
  const { currency } = useSettings()
  const [kind, setKind] = useState<PartyKind>('customer')
  const [partyId, setPartyId] = useState('')
  const [from, setFrom] = useState(startOfYear())
  const [to, setTo] = useState(today())

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('customers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Party[]
    },
  })

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('suppliers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Party[]
    },
  })

  const { data: customerLedger = [] } = useQuery({
    queryKey: ['report-customer-ledger'],
    queryFn: async () => {
      const { data, error } = await supabase.from('report_customer_ledger').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as (LedgerEntry & { customer_id: string })[]
    },
  })

  const { data: supplierLedger = [] } = useQuery({
    queryKey: ['report-supplier-ledger'],
    queryFn: async () => {
      const { data, error } = await supabase.from('report_supplier_ledger').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as (LedgerEntry & { supplier_id: string })[]
    },
  })

  const parties = kind === 'customer' ? customers : suppliers

  useEffect(() => {
    if (!parties.length) {
      setPartyId('')
      return
    }
    if (!parties.some((party) => party.id === partyId)) setPartyId(parties[0].id)
  }, [kind, parties, partyId])

  const party = useMemo(() => parties.find((row) => row.id === partyId) ?? null, [parties, partyId])

  const entries = useMemo(() => {
    if (!party) return []
    const source = kind === 'customer' ? customerLedger : supplierLedger
    const filtered = source.filter((row) =>
      kind === 'customer'
        ? (row as LedgerEntry & { customer_id: string }).customer_id === party.id
        : (row as LedgerEntry & { supplier_id: string }).supplier_id === party.id,
    )
    return filtered.sort((a, b) => a.entry_date.localeCompare(b.entry_date) || a.created_at.localeCompare(b.created_at))
  }, [party, kind, customerLedger, supplierLedger])

  const before = useMemo(() => entries.filter((row) => from && row.entry_date < from), [entries, from])
  const inRange = useMemo(() => entries.filter((row) => withinRange(row.entry_date, from, to)), [entries, from, to])

  const opening = useMemo(() => {
    if (!party) return 0
    const base = Number(party.opening_balance ?? 0)
    const delta = before.reduce(
      (sum, row) => sum + (kind === 'customer' ? Number(row.debit) - Number(row.credit) : Number(row.credit) - Number(row.debit)),
      0,
    )
    return round2(base + delta)
  }, [party, before, kind])

  const totalDebit = round2(inRange.reduce((sum, row) => sum + Number(row.debit), 0))
  const totalCredit = round2(inRange.reduce((sum, row) => sum + Number(row.credit), 0))
  const closing = round2(
    opening + (kind === 'customer' ? totalDebit - totalCredit : totalCredit - totalDebit),
  )

  const withRunning = useMemo(() => {
    let running = opening
    return inRange.map((row) => {
      running = round2(
        running + (kind === 'customer' ? Number(row.debit) - Number(row.credit) : Number(row.credit) - Number(row.debit)),
      )
      return { ...row, balance: running }
    })
  }, [inRange, opening, kind])

  const stats = [
    { label: 'Opening balance', value: currency(opening), hint: from ? `Before ${formatDate(from)}` : 'No opening filter', icon: BookOpen },
    { label: kind === 'customer' ? 'Invoiced' : 'Purchased', value: currency(totalDebit), hint: `${inRange.length} documents`, icon: ArrowUpRight },
    {
      label: kind === 'customer' ? 'Settled' : 'Paid / returned',
      value: currency(totalCredit),
      hint: 'Receipts, returns and offsets',
      icon: ArrowDownLeft,
    },
    {
      label: kind === 'customer' ? 'Closing due' : 'Closing payable',
      value: currency(closing),
      hint: closing > 0 ? 'Outstanding at period end' : 'In credit',
      icon: kind === 'customer' ? HandCoins : Scale,
    },
  ]

  const csvColumns = [
    { label: 'Date', value: (row: LedgerEntry & { balance: number }) => row.entry_date },
    { label: 'Document', value: (row: LedgerEntry & { balance: number }) => row.doc_no },
    { label: 'Type', value: (row: LedgerEntry & { balance: number }) => kindLabels[row.kind] ?? row.kind },
    { label: 'Description', value: (row: LedgerEntry & { balance: number }) => row.description },
    { label: 'Debit', value: (row: LedgerEntry & { balance: number }) => Number(row.debit) },
    { label: 'Credit', value: (row: LedgerEntry & { balance: number }) => Number(row.credit) },
    { label: 'Balance', value: (row: LedgerEntry & { balance: number }) => Number(row.balance) },
    { label: 'Opening', value: () => opening },
    { label: 'Closing', value: () => closing },
  ]

  return (
    <div>
      <PageHeader
        title="Party statements"
        description="A running statement for any customer or supplier — every invoice, return, receipt and payment with a live balance."
        actions={
          <>
            <RangeBadge from={from} to={to} />
            <ReportActions
              filename={`${kind}-statement-${party?.code ?? party?.name ?? 'party'}`}
              from={from}
              to={to}
              rows={withRunning}
              columns={csvColumns}
            />
          </>
        }
      />

      <ReportTabs />

      <div className="no-print mb-4 flex flex-wrap items-end gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {(['customer', 'supplier'] as PartyKind[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setKind(value)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[12.5px] font-semibold capitalize transition',
                kind === value ? 'bg-ink-900 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              {value}
            </button>
          ))}
        </div>
        <Select
          value={partyId}
          onChange={(event) => setPartyId(event.target.value)}
          options={parties.map((row) => ({ value: row.id, label: row.name }))}
          containerClassName="w-56"
          aria-label="Party"
        />
        <RangePicker from={from} to={to} onFrom={setFrom} onTo={setTo} />
      </div>

      {party ? (
        <div className="print-area">
          <Card className="mb-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <p className="text-[15px] font-semibold text-slate-900">{party.name}</p>
                <p className="text-[11.5px] text-slate-500">
                  {party.code ?? '—'}
                  {party.phone ? ` · ${party.phone}` : ''} · {kind === 'customer' ? 'Customer statement' : 'Supplier statement'}
                </p>
              </div>
              <Badge tone={closing > 0 ? (kind === 'customer' ? 'amber' : 'rose') : 'brand'}>
                {closing > 0
                  ? `${currency(closing)} ${kind === 'customer' ? 'due' : 'payable'}`
                  : closing < 0
                    ? `${currency(Math.abs(closing))} advance`
                    : 'Settled'}
              </Badge>
            </div>
            <StatGrid stats={stats} />
          </Card>

          <Card className="print-area">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead>
                  <tr className={headRowClass}>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Document</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Particulars</th>
                    <th className="px-4 py-2.5 text-right">Debit</th>
                    <th className="px-4 py-2.5 text-right">Credit</th>
                    <th className="px-4 py-2.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-slate-50/80">
                    <td className="px-4 py-2.5 text-[11.5px] text-slate-500">{from ? formatDate(from) : 'Inception'}</td>
                    <td className="px-4 py-2.5 text-[12px] font-semibold text-slate-600" colSpan={5}>
                      Opening balance
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12.5px] font-semibold text-slate-800">
                      {currency(opening)}
                    </td>
                  </tr>
                  {withRunning.map((row, index) => (
                    <tr key={`${row.doc_no}-${row.entry_date}-${index}`} className={rowClass}>
                      <td className="px-4 py-2.5 text-[12px] text-slate-600">{formatDate(row.entry_date)}</td>
                      <td className="px-4 py-2.5 font-mono text-[11.5px] text-slate-700">{row.doc_no}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={kindTone[row.kind] ?? 'slate'}>{kindLabels[row.kind] ?? row.kind}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-[12px] text-slate-500">{row.description}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-700">
                        {Number(row.debit) ? currency(row.debit) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-700">
                        {Number(row.credit) ? currency(row.credit) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[12.5px] font-semibold text-slate-900">
                        {currency(row.balance)}
                      </td>
                    </tr>
                  ))}
                  {withRunning.length === 0 ? (
                    <ReportEmpty colSpan={7} message="No documents for this party in the selected period." />
                  ) : (
                    <tr className="bg-slate-50/80">
                      <td colSpan={4} className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        Closing balance
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[12.5px] font-semibold text-slate-800">
                        {currency(totalDebit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[12.5px] font-semibold text-slate-800">
                        {currency(totalCredit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[13px] font-bold text-slate-900">
                        {currency(closing)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">
              Customer statements show invoices as debits and receipts or returns as credits. Supplier statements mirror
              that: purchases are credits, payments and returns are debits.
            </div>
          </Card>
        </div>
      ) : (
        <Card>
          <p className="px-4 py-12 text-center text-[12.5px] text-slate-400">No {kind}s found.</p>
        </Card>
      )}
    </div>
  )
}
