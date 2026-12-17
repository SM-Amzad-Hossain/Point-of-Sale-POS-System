import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  Banknote,
  CalendarDays,
  Eye,
  HandCoins,
  Receipt as ReceiptIcon,
  RotateCcw,
  Search,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { ReceiptModal, type ReceiptData } from '../components/sales/Receipt'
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
import type {
  CashShiftSummary,
  Customer,
  Product,
  Profile,
  SaleBalance,
  SaleItem,
  SalePayment,
  SalesReturn,
} from '../lib/types'
import { cn, formatDate, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)
const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)

export function Sales() {
  const { role, profile } = useAuth()
  const { settings, branches, currency } = useSettings()
  const queryClient = useQueryClient()
  const canSell = canWrite(role, 'sales')
  const canVoid = role === 'admin' || role === 'manager'

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromDate, setFromDate] = useState(daysAgo(30))
  const [toDate, setToDate] = useState(today())
  const [detail, setDetail] = useState<SaleBalance | null>(null)
  const [voidTarget, setVoidTarget] = useState<SaleBalance | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [payTarget, setPayTarget] = useState<SaleBalance | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('cash')
  const [payReference, setPayReference] = useState('')

  const { data: sales = [], isLoading } = useQuery({
    queryKey: ['sales'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sale_balances').select('*').order('sold_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as SaleBalance[]
    },
  })

  const { data: items = [] } = useQuery({
    queryKey: ['sale-items'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sale_items').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as SaleItem[]
    },
  })

  const { data: payments = [] } = useQuery({
    queryKey: ['sale-payments'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sale_payments').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as SalePayment[]
    },
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('customers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Customer[]
    },
  })

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Product[]
    },
  })

  const { data: team = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as Profile[]
    },
  })

  const { data: returns = [] } = useQuery({
    queryKey: ['sales-returns'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sales_returns').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as SalesReturn[]
    },
  })

  const { data: shifts = [] } = useQuery({
    queryKey: ['cash-shifts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_shift_summary')
        .select('*')
        .order('opened_at', { ascending: false })
        .limit(8)
      if (error) throw new Error(error.message)
      return (data ?? []) as CashShiftSummary[]
    },
  })

  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const customerMap = useMemo(() => new Map(customers.map((customer) => [customer.id, customer])), [customers])
  const teamMap = useMemo(() => new Map(team.map((member) => [member.id, member])), [team])
  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return sales.filter((sale) => {
      const customerName = sale.customer_id ? customerMap.get(sale.customer_id)?.name ?? '' : ''
      const matchesTerm =
        !needle || sale.invoice_no.toLowerCase().includes(needle) || customerName.toLowerCase().includes(needle)
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'due' ? sale.due > 0.004 && sale.status === 'completed' : sale.status === statusFilter)
      const day = sale.sold_at.slice(0, 10)
      return matchesTerm && matchesStatus && day >= fromDate && day <= toDate
    })
  }, [sales, search, statusFilter, fromDate, toDate, customerMap])

  const todaySales = sales.filter((sale) => sale.status === 'completed' && sale.sold_at.slice(0, 10) === today())
  const todayCash = payments
    .filter((payment) => payment.method === 'cash' && payment.paid_at.slice(0, 10) === today())
    .reduce((sum, payment) => sum + Number(payment.amount), 0)
  const outstanding = sales
    .filter((sale) => sale.status === 'completed')
    .reduce((sum, sale) => sum + Math.max(0, Number(sale.due)), 0)
  const returnsToday = returns.filter((entry) => entry.return_date.slice(0, 10) === today())

  const buildReceipt = (sale: SaleBalance): ReceiptData => ({
    sale,
    items: items.filter((item) => item.sale_id === sale.id),
    payments: payments.filter((payment) => payment.sale_id === sale.id),
    products: productMap,
    customerName: sale.customer_id ? customerMap.get(sale.customer_id)?.name ?? null : null,
    cashierName: sale.cashier_id ? teamMap.get(sale.cashier_id)?.full_name ?? null : null,
    branchName: branchMap.get(sale.branch_id)?.name ?? null,
    settings,
    currencySymbol: settings?.currency_symbol ?? '৳',
  })

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sales'] }),
      queryClient.invalidateQueries({ queryKey: ['sale-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-on-hand'] }),
      queryClient.invalidateQueries({ queryKey: ['open-shift'] }),
    ])
  }

  const voidSale = useMutation({
    mutationFn: async () => {
      if (!voidTarget) throw new Error('No invoice selected')
      const { error } = await supabase.rpc('void_sale', {
        p_sale_id: voidTarget.id,
        p_reason: voidReason.trim() || null,
      })
      if (error) throw new Error(error.message)
      await logActivity('sale.voided', 'sale', voidTarget.id, { invoice: voidTarget.invoice_no })
    },
    onSuccess: async () => {
      toast.success('Invoice voided and stock restored')
      setVoidTarget(null)
      setVoidReason('')
      setDetail(null)
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const collectDue = useMutation({
    mutationFn: async () => {
      if (!payTarget) throw new Error('No invoice selected')
      if (!payTarget.customer_id) throw new Error('This invoice has no customer')
      const amount = toNumber(payAmount)
      if (amount <= 0) throw new Error('Enter an amount')
      const { error } = await supabase.rpc('record_customer_payment', {
        p_customer_id: payTarget.customer_id,
        p_branch_id: payTarget.branch_id,
        p_amount: amount,
        p_method: payMethod,
        p_reference: payReference.trim() || null,
        p_received_at: today(),
        p_note: `Against ${payTarget.invoice_no}`,
        p_sale_id: payTarget.id,
      })
      if (error) throw new Error(error.message)
      await logActivity('customer.payment', 'sale', payTarget.id, { amount })
    },
    onSuccess: async () => {
      toast.success('Payment received')
      setPayTarget(null)
      setPayAmount('')
      setPayReference('')
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div>
      <PageHeader
        title="Sales & invoices"
        description="Every invoice, its payments, dues and returns. Void mistakes with a reason — stock comes back automatically."
        actions={
          <Badge tone={canSell ? 'brand' : 'slate'}>
            {canSell ? `${profile?.full_name ?? 'You'} on the counter` : 'Read-only'}
          </Badge>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Today's sales",
            value: currency(todaySales.reduce((sum, sale) => sum + Number(sale.total), 0), { compact: true }),
            hint: `${todaySales.length} invoices`,
            icon: ReceiptIcon,
          },
          { label: 'Cash collected today', value: currency(todayCash, { compact: true }), hint: 'Cash tenders only', icon: Wallet },
          { label: 'Outstanding due', value: currency(outstanding, { compact: true }), hint: 'Across all invoices', icon: HandCoins },
          {
            label: 'Returns today',
            value: currency(returnsToday.reduce((sum, entry) => sum + Number(entry.total), 0), { compact: true }),
            hint: `${returnsToday.length} returns`,
            icon: RotateCcw,
          },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <p className="mt-1 text-[23px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">{stat.hint}</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 lg:flex-row lg:items-center">
            <Input
              placeholder="Search invoice or customer"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
              containerClassName="lg:max-w-[15rem]"
            />
            <Input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
              leftIcon={<CalendarDays className="h-4 w-4" />}
              containerClassName="lg:w-40"
            />
            <Input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} containerClassName="lg:w-40" />
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: 'all', label: 'All' },
                { value: 'completed', label: 'Completed' },
                { value: 'due', label: 'With due' },
                { value: 'voided', label: 'Voided' },
              ]}
              containerClassName="lg:w-36"
            />
          </div>

          {isLoading ? (
            <CardContent className="py-16 text-center text-sm text-slate-500">Loading invoices…</CardContent>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={ReceiptIcon}
              title={sales.length === 0 ? 'No invoices yet' : 'No invoices match'}
              description={
                sales.length === 0 ? 'Ring up the first sale on the POS terminal.' : 'Widen the date range or clear filters.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                    <th className="px-4 py-2.5">Invoice</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Cashier</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                    <th className="px-4 py-2.5 text-right">Due</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 200).map((sale) => (
                    <tr key={sale.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-mono text-[12px] font-semibold text-slate-800">{sale.invoice_no}</p>
                        <p className="text-[11px] text-slate-400">{formatDate(sale.sold_at, 'dd MMM, HH:mm')}</p>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-700">
                        {sale.customer_id ? customerMap.get(sale.customer_id)?.name ?? '—' : 'Walk-in'}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-slate-500">
                        {sale.cashier_id ? teamMap.get(sale.cashier_id)?.full_name ?? '—' : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-[12.5px] font-semibold text-slate-900">
                        {currency(sale.total)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className={cn('text-[12.5px]', sale.due > 0.004 ? 'font-semibold text-rose-600' : 'text-slate-400')}>
                          {currency(sale.due)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={sale.status === 'voided' ? 'rose' : sale.due > 0.004 ? 'amber' : 'brand'}>
                          {sale.status === 'voided' ? 'voided' : sale.due > 0.004 ? 'due' : 'paid'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetail(sale)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="View"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canSell && sale.status === 'completed' && sale.due > 0.004 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget(sale)
                                setPayAmount(String(Number(sale.due.toFixed(2))))
                                setPayMethod('cash')
                                setPayReference('')
                              }}
                              className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50"
                              title="Collect due"
                            >
                              <Banknote className="h-4 w-4" />
                            </button>
                          ) : null}
                          {canVoid && sale.status === 'completed' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(sale)
                                setVoidReason('')
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Void invoice"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="h-fit">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">Cash shifts</p>
            <p className="text-[11.5px] text-slate-500">Expected drawer vs counted cash</p>
          </div>
          {shifts.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-slate-400">No shifts yet — open one from the POS terminal.</p>
          ) : (
            <ul className="divide-y divide-slate-50">
              {shifts.map((shift) => (
                <li key={shift.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[11.5px] font-semibold text-slate-700">{shift.shift_no}</p>
                    <Badge tone={shift.status === 'open' ? 'brand' : shift.difference && Number(shift.difference) !== 0 ? 'amber' : 'slate'}>
                      {shift.status === 'open' ? 'open' : 'closed'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {formatDate(shift.opened_at, 'dd MMM HH:mm')} · {branchMap.get(shift.branch_id)?.name ?? ''}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11.5px]">
                    <span className="text-slate-500">
                      Float {currency(shift.opening_float, { decimals: false })} · cash {currency(shift.cash_sales, { decimals: false })}
                    </span>
                    <span className={cn('font-semibold', shift.difference && Number(shift.difference) < 0 ? 'text-rose-600' : 'text-slate-700')}>
                      {shift.status === 'open' ? currency(shift.expected_cash) : currency(shift.difference ?? 0)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-slate-100 px-4 py-2 text-[10.5px] text-slate-400">
            Closed shifts show the difference between counted and expected cash.
          </p>
        </Card>
      </div>

      <ReceiptModal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        data={detail ? buildReceipt(detail) : null}
      />

      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title="Void invoice"
        description={voidTarget ? `${voidTarget.invoice_no} · ${currency(voidTarget.total)}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setVoidTarget(null)}>
              Keep invoice
            </Button>
            <Button variant="danger" loading={voidSale.isPending} onClick={() => voidSale.mutate()}>
              Void & restore stock
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
            Voiding marks the invoice as voided, returns its quantities to stock and removes it from customer dues.
            Payments already taken must be refunded outside the system.
          </p>
          <Textarea
            label="Reason"
            rows={2}
            value={voidReason}
            onChange={(event) => setVoidReason(event.target.value)}
            placeholder="Wrong item, duplicate, customer changed mind…"
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Collect due"
        description={payTarget ? `${payTarget.invoice_no} · due ${currency(payTarget.due)}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayTarget(null)}>
              Cancel
            </Button>
            <Button loading={collectDue.isPending} onClick={() => collectDue.mutate()}>
              Receive payment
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
            value={payAmount}
            onChange={(event) => setPayAmount(event.target.value)}
          />
          <Select
            label="Method"
            value={payMethod}
            onChange={(event) => setPayMethod(event.target.value)}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'card', label: 'Card' },
              { value: 'mobile', label: 'Mobile wallet' },
              { value: 'bank', label: 'Bank' },
            ]}
          />
          <Input
            label="Reference"
            value={payReference}
            onChange={(event) => setPayReference(event.target.value)}
            placeholder="Txn id (optional)"
            containerClassName="sm:col-span-2"
          />
        </div>
      </Modal>
    </div>
  )
}
