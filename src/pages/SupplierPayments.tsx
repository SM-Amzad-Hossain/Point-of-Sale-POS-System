import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, HandCoins, Plus, Search, TrendingDown, Wallet } from 'lucide-react'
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
import type { PurchaseOrder, PurchaseOrderBalance, Supplier, SupplierBalance, SupplierPayment } from '../lib/types'
import { cn, formatDate, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

const methodTone = (method: string) =>
  method === 'cash' ? ('brand' as const) : method === 'bank' ? ('indigo' as const) : method === 'mobile' ? ('amber' as const) : ('slate' as const)

export function SupplierPayments() {
  const { role } = useAuth()
  const { branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'purchases')

  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [supplierId, setSupplierId] = useState('')
  const [branchId, setBranchId] = useState(currentBranch?.id ?? '')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [reference, setReference] = useState('')
  const [paidAt, setPaidAt] = useState(today())
  const [note, setNote] = useState('')
  const [orderId, setOrderId] = useState('')

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ['supplier-payments'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_payments').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as SupplierPayment[]
    },
  })

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('suppliers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Supplier[]
    },
  })

  const { data: balances = [] } = useQuery({
    queryKey: ['supplier-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_balances').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as SupplierBalance[]
    },
  })

  const { data: orders = [] } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_orders').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrder[]
    },
  })

  const { data: orderBalances = [] } = useQuery({
    queryKey: ['purchase-order-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_order_balances').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrderBalance[]
    },
  })

  const supplierMap = useMemo(() => new Map(suppliers.map((supplier) => [supplier.id, supplier])), [suppliers])
  const orderMap = useMemo(() => new Map(orders.map((order) => [order.id, order])), [orders])
  const dueByOrder = useMemo(() => new Map(orderBalances.map((entry) => [entry.id, Number(entry.due)])), [orderBalances])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return payments.filter((payment) => {
      const supplier = supplierMap.get(payment.supplier_id)
      const matchesTerm =
        !term ||
        payment.payment_no.toLowerCase().includes(term) ||
        (supplier?.name ?? '').toLowerCase().includes(term) ||
        (payment.reference ?? '').toLowerCase().includes(term)
      const matchesMethod = !methodFilter || payment.method === methodFilter
      return matchesTerm && matchesMethod
    })
  }, [payments, search, methodFilter, supplierMap])

  const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
  const outstanding = balances.reduce((sum, entry) => sum + Math.max(0, Number(entry.balance)), 0)
  const advances = balances.reduce((sum, entry) => sum + Math.max(0, -Number(entry.balance)), 0)
  const withDues = balances.filter((entry) => Number(entry.balance) > 0).length

  const supplierOrders = useMemo(() => {
    return orders.filter((order) => {
      if (order.supplier_id !== supplierId || order.status !== 'received') return false
      return (dueByOrder.get(order.id) ?? Number(order.total)) > 0
    })
  }, [orders, supplierId, dueByOrder])

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['supplier-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['supplier-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['purchase-order-balances'] }),
    ])
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!supplierId) throw new Error('Choose a supplier')
      if (!branchId) throw new Error('Choose a branch')
      if (toNumber(amount) <= 0) throw new Error('Enter a payment amount')
      const { error } = await supabase.rpc('record_supplier_payment', {
        p_supplier_id: supplierId,
        p_branch_id: branchId,
        p_amount: toNumber(amount),
        p_method: method,
        p_reference: reference.trim() || null,
        p_paid_at: paidAt,
        p_note: note.trim() || null,
        p_purchase_order_id: orderId || null,
      })
      if (error) throw new Error(error.message)
      await logActivity('supplier.payment', 'supplier', supplierId, { amount: toNumber(amount), method })
    },
    onSuccess: async () => {
      toast.success('Payment recorded')
      setModalOpen(false)
      setSupplierId('')
      setAmount('')
      setReference('')
      setNote('')
      setOrderId('')
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const stats = [
    { label: 'Total paid', value: currency(totalPaid, { compact: true }), hint: `${payments.length} payments`, icon: Wallet },
    { label: 'Outstanding payable', value: currency(outstanding, { compact: true }), hint: `${withDues} suppliers with dues`, icon: HandCoins },
    { label: 'Supplier advances', value: currency(advances, { compact: true }), hint: 'Prepaid balances', icon: TrendingDown },
    {
      label: 'Average payment',
      value: currency(payments.length ? totalPaid / payments.length : 0, { compact: true }),
      hint: 'Across all payments',
      icon: Banknote,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Supplier payments"
        description="Settle supplier dues or record advance payments. Balances update automatically from receiving and payments."
        actions={
          canManage ? (
            <Button
              onClick={() => {
                setBranchId(currentBranch?.id ?? branches[0]?.id ?? '')
                setPaidAt(today())
                setModalOpen(true)
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Record payment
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

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
            <Input
              placeholder="Search payment, supplier or reference"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
              containerClassName="sm:max-w-xs"
            />
            <Select
              value={methodFilter}
              onChange={(event) => setMethodFilter(event.target.value)}
              options={[
                { value: '', label: 'All methods' },
                { value: 'cash', label: 'Cash' },
                { value: 'bank', label: 'Bank' },
                { value: 'mobile', label: 'Mobile' },
                { value: 'cheque', label: 'Cheque' },
              ]}
              containerClassName="sm:w-40"
            />
            <span className="ml-auto text-[12px] font-medium text-slate-400">{filtered.length} payments</span>
          </div>

          {isLoading ? (
            <CardContent className="py-16 text-center text-sm text-slate-500">Loading payments…</CardContent>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={HandCoins}
              title={payments.length === 0 ? 'No payments recorded' : 'No payments match'}
              description={
                payments.length === 0
                  ? 'Record a payment against a received purchase voucher or as an advance.'
                  : 'Try another search term or method.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                    <th className="px-4 py-2.5">Payment</th>
                    <th className="px-4 py-2.5">Supplier</th>
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5">Voucher</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((payment) => (
                    <tr key={payment.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-mono text-[12px] font-semibold text-slate-800">{payment.payment_no}</p>
                        <p className="text-[11px] text-slate-400">{formatDate(payment.paid_at)}</p>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-700">
                        {supplierMap.get(payment.supplier_id)?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={methodTone(payment.method)}>{payment.method}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-slate-500">{payment.reference ?? '—'}</td>
                      <td className="px-4 py-3 font-mono text-[11.5px] text-slate-500">
                        {payment.purchase_order_id ? orderMap.get(payment.purchase_order_id)?.order_no ?? '—' : 'Advance'}
                      </td>
                      <td className="px-4 py-3 text-right text-[13px] font-semibold text-slate-900">
                        {currency(payment.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">Supplier ledger</p>
            <p className="text-[11.5px] text-slate-500">Opening + purchases − payments − returns</p>
          </div>
          <ul className="divide-y divide-slate-50">
            {balances.map((entry) => (
              <li key={entry.supplier_id} className="flex items-center gap-2 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-slate-800">{entry.name}</p>
                  <p className="text-[10.5px] text-slate-400">
                    Purchases {currency(entry.purchases, { compact: true, decimals: false })} · Paid{' '}
                    {currency(entry.payments, { compact: true, decimals: false })}
                  </p>
                </div>
                <span
                  className={cn(
                    'shrink-0 text-[12px] font-semibold',
                    Number(entry.balance) > 0
                      ? 'text-rose-600'
                      : Number(entry.balance) < 0
                        ? 'text-brand-700'
                        : 'text-slate-400',
                  )}
                >
                  {currency(entry.balance, { decimals: false })}
                </span>
              </li>
            ))}
            {balances.length === 0 ? (
              <li className="px-4 py-6 text-center text-[12.5px] text-slate-400">No suppliers yet.</li>
            ) : null}
          </ul>
          <div className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">
            Negative balances are advances held with the supplier.
          </div>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record supplier payment"
        description="Link the payment to a voucher to clear its due, or leave it unlinked to record an advance."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              Save payment
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Supplier"
            value={supplierId}
            onChange={(event) => {
              setSupplierId(event.target.value)
              setOrderId('')
            }}
            placeholder="Choose supplier"
            options={suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
          />
          <Select
            label="Branch"
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            placeholder="Choose branch"
            options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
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
          <Select
            label="Method"
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'bank', label: 'Bank transfer' },
              { value: 'mobile', label: 'Mobile wallet' },
              { value: 'cheque', label: 'Cheque' },
            ]}
          />
          <Input label="Paid on" type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} />
          <Input
            label="Reference"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Txn / cheque no."
          />
          <Select
            label="Apply to voucher"
            value={orderId}
            onChange={(event) => setOrderId(event.target.value)}
            placeholder="Advance (no voucher)"
            options={supplierOrders.map((order) => ({
              value: order.id,
              label: `${order.order_no} · due ${currency(dueByOrder.get(order.id) ?? order.total, { decimals: false })}`,
            }))}
            containerClassName="sm:col-span-2"
            hint={supplierId ? undefined : 'Choose a supplier first'}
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
