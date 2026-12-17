import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, HandCoins, Plus, ReceiptText, Search, TrendingDown, Wallet } from 'lucide-react'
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
import { canWrite } from '../lib/permissions'
import { logActivity, supabase } from '../lib/supabase'
import type { CustomerBalance, CustomerPayment, SaleBalance } from '../lib/types'
import { cn, formatDate, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

export function CustomerCollections() {
  const { role } = useAuth()
  const { branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canCollect = canWrite(role, 'sales')

  const [search, setSearch] = useState('')
  const [receiptSearch, setReceiptSearch] = useState('')
  const [target, setTarget] = useState<CustomerBalance | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [reference, setReference] = useState('')
  const [receivedAt, setReceivedAt] = useState(today())
  const [note, setNote] = useState('')
  const [saleId, setSaleId] = useState('')

  const { data: balances = [], isLoading } = useQuery({
    queryKey: ['customer-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('customer_balances').select('*').order('balance', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as CustomerBalance[]
    },
  })

  const { data: payments = [] } = useQuery({
    queryKey: ['customer-payments'],
    queryFn: async () => {
      const { data, error } = await supabase.from('customer_payments').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as CustomerPayment[]
    },
  })

  const { data: sales = [] } = useQuery({
    queryKey: ['sales'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sale_balances').select('*').order('sold_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as SaleBalance[]
    },
  })

  const customerMap = useMemo(() => new Map(balances.map((entry) => [entry.customer_id, entry])), [balances])
  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return balances.filter(
      (entry) =>
        !needle || entry.name.toLowerCase().includes(needle) || (entry.phone ?? '').toLowerCase().includes(needle),
    )
  }, [balances, search])

  const filteredReceipts = useMemo(() => {
    const needle = receiptSearch.trim().toLowerCase()
    return payments.filter((payment) => {
      const customer = customerMap.get(payment.customer_id)
      return (
        !needle ||
        payment.receipt_no.toLowerCase().includes(needle) ||
        (customer?.name ?? '').toLowerCase().includes(needle) ||
        (payment.reference ?? '').toLowerCase().includes(needle)
      )
    })
  }, [payments, receiptSearch, customerMap])

  const receivable = balances.reduce((sum, entry) => sum + Math.max(0, Number(entry.balance)), 0)
  const advances = balances.reduce((sum, entry) => sum + Math.max(0, -Number(entry.balance)), 0)
  const withDues = balances.filter((entry) => Number(entry.balance) > 0).length
  const thisMonth = payments
    .filter((payment) => payment.received_at.slice(0, 7) === today().slice(0, 7))
    .reduce((sum, payment) => sum + Number(payment.amount), 0)

  const targetInvoices = useMemo(
    () =>
      target
        ? sales.filter((sale) => sale.customer_id === target.customer_id && sale.status === 'completed' && sale.due > 0.004)
        : [],
    [sales, target],
  )

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['customer-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['sales'] }),
      queryClient.invalidateQueries({ queryKey: ['open-shift'] }),
    ])
  }

  const receive = useMutation({
    mutationFn: async () => {
      if (!target) throw new Error('No customer selected')
      const value = toNumber(amount)
      if (value <= 0) throw new Error('Enter an amount')
      const { error } = await supabase.rpc('record_customer_payment', {
        p_customer_id: target.customer_id,
        p_branch_id: currentBranch?.id ?? branches[0]?.id ?? null,
        p_amount: value,
        p_method: method,
        p_reference: reference.trim() || null,
        p_received_at: receivedAt,
        p_note: note.trim() || null,
        p_sale_id: saleId || null,
      })
      if (error) throw new Error(error.message)
      await logActivity('customer.payment', 'customer', target.customer_id, { amount: value, method })
    },
    onSuccess: async () => {
      toast.success('Receipt recorded')
      setTarget(null)
      setAmount('')
      setReference('')
      setNote('')
      setSaleId('')
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div>
      <PageHeader
        title="Due collection"
        description="Receive customer payments, chase balances and keep advance deposits on the ledger."
        actions={
          canCollect ? (
            <Button
              onClick={() => {
                setTarget(null)
                setAmount('')
                setMethod('cash')
                setReference('')
                setReceivedAt(today())
                setNote('')
                setSaleId('')
              }}
              leftIcon={<Plus className="h-4 w-4" />}
              disabled
              title="Pick a customer from the list"
            >
              Receive payment
            </Button>
          ) : (
            <Badge tone="slate">Read-only</Badge>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Receivable', value: currency(receivable, { compact: true }), hint: `${withDues} customers with dues`, icon: HandCoins },
          { label: 'Advances held', value: currency(advances, { compact: true }), hint: 'Customer credit balances', icon: TrendingDown },
          { label: 'Collected this month', value: currency(thisMonth, { compact: true }), hint: 'Receipts recorded', icon: Wallet },
          { label: 'Receipts', value: String(payments.length), hint: 'All time', icon: ReceiptText },
        ].map((stat) => (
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

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
            <Input
              placeholder="Search customer or phone"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
              containerClassName="sm:max-w-xs"
            />
            <span className="ml-auto text-[12px] font-medium text-slate-400">{filtered.length} customers</span>
          </div>

          {isLoading ? (
            <CardContent className="py-16 text-center text-sm text-slate-500">Loading balances…</CardContent>
          ) : filtered.length === 0 ? (
            <EmptyState icon={HandCoins} title="No customers match" description="Try a different name or phone." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5 text-right">Sales</th>
                    <th className="px-4 py-2.5 text-right">Paid</th>
                    <th className="px-4 py-2.5 text-right">Balance</th>
                    <th className="px-4 py-2.5">Credit</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry) => (
                    <tr key={entry.customer_id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="text-[12.5px] font-semibold text-slate-800">{entry.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {entry.code ?? '—'} · {entry.phone ?? 'no phone'} · {entry.customer_type}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right text-[12px] text-slate-600">
                        {currency(entry.sales_total, { decimals: false })}
                      </td>
                      <td className="px-4 py-3 text-right text-[12px] text-slate-600">
                        {currency(entry.payments, { decimals: false })}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={cn(
                            'text-[12.5px] font-semibold',
                            Number(entry.balance) > 0
                              ? 'text-rose-600'
                              : Number(entry.balance) < 0
                                ? 'text-brand-700'
                                : 'text-slate-400',
                          )}
                        >
                          {currency(entry.balance)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-slate-500">
                        {Number(entry.credit_limit) > 0 ? currency(entry.credit_limit, { decimals: false }) : 'Unlimited'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canCollect ? (
                          <button
                            type="button"
                            onClick={() => {
                              setTarget(entry)
                              setAmount(String(Number(entry.balance) > 0 ? Number(entry.balance.toFixed(2)) : 0))
                              setMethod('cash')
                              setReference('')
                              setReceivedAt(today())
                              setNote('')
                              setSaleId('')
                            }}
                            className="rounded-lg px-2 py-1 text-[11.5px] font-semibold text-brand-700 transition hover:bg-brand-50"
                          >
                            Receive
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="space-y-2 border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Recent receipts</p>
              <p className="text-[11.5px] text-slate-500">Money received from customers</p>
            </div>
            <Input
              placeholder="Search receipt or customer"
              value={receiptSearch}
              onChange={(event) => setReceiptSearch(event.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
              className="h-9"
            />
          </div>
          {filteredReceipts.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-slate-400">No receipts recorded yet.</p>
          ) : (
            <ul className="max-h-[520px] divide-y divide-slate-50 overflow-y-auto">
              {filteredReceipts.map((payment) => (
                <li key={payment.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[11.5px] font-semibold text-slate-700">{payment.receipt_no}</p>
                    <span className="text-[12px] font-semibold text-slate-900">{currency(payment.amount)}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {customerMap.get(payment.customer_id)?.name ?? 'Customer'} · {formatDate(payment.received_at)} ·{' '}
                    {payment.method}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Receive customer payment"
        description={target ? `${target.name} · balance ${currency(target.balance)}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button loading={receive.isPending} onClick={() => receive.mutate()} leftIcon={<BadgeCheck className="h-4 w-4" />}>
              Save receipt
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Amount"
            type="number"
            min={0}
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
          <Select
            label="Method"
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'card', label: 'Card' },
              { value: 'mobile', label: 'Mobile wallet' },
              { value: 'bank', label: 'Bank' },
            ]}
          />
          <Input label="Received on" type="date" value={receivedAt} onChange={(event) => setReceivedAt(event.target.value)} />
          <Input
            label="Reference"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Txn id (optional)"
          />
          <Select
            label="Apply to invoice"
            value={saleId}
            onChange={(event) => setSaleId(event.target.value)}
            placeholder="Unallocated receipt"
            options={targetInvoices.map((sale) => ({
              value: sale.id,
              label: `${sale.invoice_no} · due ${currency(sale.due, { decimals: false })}`,
            }))}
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
