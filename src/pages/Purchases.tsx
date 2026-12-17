import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  Banknote,
  ClipboardList,
  Eye,
  PackageCheck,
  Plus,
  Search,
  Truck,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { LineItems, newLine, type LineRow } from '../components/inventory/LineItems'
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
import type { Product, PurchaseOrder, PurchaseOrderBalance, PurchaseOrderItem, Supplier, SupplierBalance } from '../lib/types'
import { cn, formatDate, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

const statusTone = (status: string) =>
  status === 'received' ? ('brand' as const) : status === 'draft' ? ('amber' as const) : ('slate' as const)

export function Purchases() {
  const { role } = useAuth()
  const { settings, branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'purchases')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<PurchaseOrder | null>(null)
  const [confirmAction, setConfirmAction] = useState<{ type: 'receive' | 'cancel'; order: PurchaseOrder } | null>(null)
  const [payOrder, setPayOrder] = useState<PurchaseOrder | null>(null)

  const [supplierId, setSupplierId] = useState('')
  const [branchId, setBranchId] = useState(currentBranch?.id ?? '')
  const [orderDate, setOrderDate] = useState(today())
  const [discount, setDiscount] = useState('0')
  const [vatPercent, setVatPercent] = useState(String(settings?.vat_percent ?? 0))
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<LineRow[]>([newLine()])

  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('cash')
  const [payReference, setPayReference] = useState('')
  const [payDate, setPayDate] = useState(today())

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_orders').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrder[]
    },
  })

  const { data: balances = [] } = useQuery({
    queryKey: ['purchase-order-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_order_balances').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrderBalance[]
    },
  })

  const { data: supplierBalances = [] } = useQuery({
    queryKey: ['supplier-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_balances').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as SupplierBalance[]
    },
  })

  const { data: items = [] } = useQuery({
    queryKey: ['purchase-order-items'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_order_items').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrderItem[]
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

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Product[]
    },
  })

  const supplierMap = useMemo(() => new Map(suppliers.map((supplier) => [supplier.id, supplier])), [suppliers])
  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const balanceMap = useMemo(() => new Map(balances.map((balance) => [balance.id, balance])), [balances])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return orders.filter((order) => {
      const supplier = supplierMap.get(order.supplier_id)
      const matchesTerm =
        !term ||
        order.order_no.toLowerCase().includes(term) ||
        (supplier?.name ?? '').toLowerCase().includes(term)
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter
      const matchesSupplier = !supplierFilter || order.supplier_id === supplierFilter
      return matchesTerm && matchesStatus && matchesSupplier
    })
  }, [orders, search, statusFilter, supplierFilter, supplierMap])

  const totalPayable = supplierBalances.reduce((sum, entry) => sum + Math.max(0, Number(entry.balance)), 0)
  const drafts = orders.filter((order) => order.status === 'draft')
  const received = orders.filter((order) => order.status === 'received')

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['purchase-order-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['purchase-order-items'] }),
      queryClient.invalidateQueries({ queryKey: ['supplier-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-on-hand'] }),
      queryClient.invalidateQueries({ queryKey: ['supplier-payments'] }),
    ])
  }

  const openCreate = () => {
    setSupplierId('')
    setBranchId(currentBranch?.id ?? branches[0]?.id ?? '')
    setOrderDate(today())
    setDiscount('0')
    setVatPercent(String(settings?.vat_percent ?? 0))
    setNotes('')
    setLines([newLine()])
    setCreateOpen(true)
  }

  const createOrder = useMutation({
    mutationFn: async () => {
      if (!supplierId) throw new Error('Choose a supplier')
      if (!branchId) throw new Error('Choose a branch')
      const payload = lines
        .filter((line) => line.product_id && toNumber(line.quantity) > 0)
        .map((line) => ({
          product_id: line.product_id,
          quantity: toNumber(line.quantity),
          unit_cost: toNumber(line.unit_cost),
        }))
      if (payload.length === 0) throw new Error('Add at least one product')

      const { data, error } = await supabase.rpc('create_purchase_order', {
        p_supplier_id: supplierId,
        p_branch_id: branchId,
        p_order_date: orderDate,
        p_discount: toNumber(discount),
        p_vat_percent: toNumber(vatPercent),
        p_notes: notes.trim() || null,
        p_items: payload,
      })
      if (error) throw new Error(error.message)
      await logActivity('purchase.created', 'purchase_order', String(data), { supplier_id: supplierId })
    },
    onSuccess: async () => {
      toast.success('Purchase voucher created')
      setCreateOpen(false)
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const receiveOrder = useMutation({
    mutationFn: async (order: PurchaseOrder) => {
      const { error } = await supabase.rpc('receive_purchase_order', { p_order_id: order.id })
      if (error) throw new Error(error.message)
      await logActivity('purchase.received', 'purchase_order', order.id, { order_no: order.order_no })
    },
    onSuccess: async () => {
      toast.success('Goods received — stock updated')
      setConfirmAction(null)
      setDetail(null)
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const cancelOrder = useMutation({
    mutationFn: async (order: PurchaseOrder) => {
      const { error } = await supabase.rpc('cancel_purchase_order', { p_order_id: order.id })
      if (error) throw new Error(error.message)
      await logActivity('purchase.cancelled', 'purchase_order', order.id, { order_no: order.order_no })
    },
    onSuccess: async () => {
      toast.success('Voucher cancelled')
      setConfirmAction(null)
      setDetail(null)
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const recordPayment = useMutation({
    mutationFn: async () => {
      if (!payOrder) throw new Error('No voucher selected')
      const amount = toNumber(payAmount)
      if (amount <= 0) throw new Error('Enter a payment amount')
      const { error } = await supabase.rpc('record_supplier_payment', {
        p_supplier_id: payOrder.supplier_id,
        p_branch_id: payOrder.branch_id,
        p_amount: amount,
        p_method: payMethod,
        p_reference: payReference.trim() || null,
        p_paid_at: payDate,
        p_note: null,
        p_purchase_order_id: payOrder.id,
      })
      if (error) throw new Error(error.message)
      await logActivity('supplier.payment', 'purchase_order', payOrder.id, { amount, method: payMethod })
    },
    onSuccess: async () => {
      toast.success('Payment recorded')
      setPayOrder(null)
      setPayAmount('')
      setPayReference('')
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const stats = [
    { label: 'Open drafts', value: String(drafts.length), hint: 'Awaiting goods', icon: ClipboardList },
    { label: 'Received vouchers', value: String(received.length), hint: 'Stock posted', icon: PackageCheck },
    { label: 'Payable to suppliers', value: currency(totalPayable, { compact: true }), hint: 'Across all suppliers', icon: Banknote },
    {
      label: 'Voucher value received',
      value: currency(received.reduce((sum, order) => sum + Number(order.total), 0), { compact: true }),
      hint: 'Lifetime purchases',
      icon: Truck,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Purchase vouchers"
        description="Supplier-wise purchasing. Draft → receive posts stock into the branch ledger; payments settle supplier dues."
        actions={
          canManage ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              New purchase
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
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 lg:flex-row lg:items-center">
          <Input
            placeholder="Search voucher or supplier"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="lg:max-w-xs"
          />
          <Select
            value={supplierFilter}
            onChange={(event) => setSupplierFilter(event.target.value)}
            options={[{ value: '', label: 'All suppliers' }, ...suppliers.map((s) => ({ value: s.id, label: s.name }))]}
            containerClassName="lg:w-52"
          />
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'draft', label: 'Draft' },
              { value: 'received', label: 'Received' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            containerClassName="lg:w-40"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">{filtered.length} vouchers</span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading purchase vouchers…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={orders.length === 0 ? 'No purchase vouchers yet' : 'No vouchers match'}
            description={
              orders.length === 0
                ? 'Record your first supplier purchase to bring stock into a branch.'
                : 'Try a different search, supplier or status.'
            }
            action={canManage && orders.length === 0 ? <Button onClick={openCreate}>New purchase</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Voucher</th>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5">Branch</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Due</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => {
                  const balance = balanceMap.get(order.id)
                  const due = balance ? Number(balance.due) : Number(order.total)
                  return (
                    <tr key={order.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-mono text-[12px] font-semibold text-slate-800">{order.order_no}</p>
                        <p className="text-[11px] text-slate-400">{formatDate(order.order_date)}</p>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-700">
                        {supplierMap.get(order.supplier_id)?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-500">
                        {branchMap.get(order.branch_id)?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-[12.5px] font-semibold text-slate-900">
                        {currency(order.total)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className={cn('text-[12.5px] font-medium', due > 0 ? 'text-rose-600' : 'text-slate-400')}>
                          {currency(due)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(order.status)}>{order.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetail(order)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="View voucher"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canManage && order.status === 'draft' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'receive', order })}
                                className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                                title="Receive goods"
                              >
                                <PackageCheck className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'cancel', order })}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Cancel voucher"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            </>
                          ) : null}
                          {canManage && order.status === 'received' && due > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayOrder(order)
                                setPayAmount(String(due))
                                setPayDate(today())
                                setPayMethod('cash')
                              }}
                              className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50"
                              title="Record payment"
                            >
                              <Banknote className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create voucher */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        size="lg"
        title="New purchase voucher"
        description="Costs are stored per line. Receiving the voucher posts stock into the chosen branch."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button loading={createOrder.isPending} onClick={() => createOrder.mutate()}>
              Save draft voucher
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Supplier"
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
              placeholder="Choose supplier"
              options={suppliers.filter((s) => s.is_active).map((s) => ({ value: s.id, label: s.name }))}
            />
            <Select
              label="Receive into branch"
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              placeholder="Choose branch"
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
            <Input label="Voucher date" type="date" value={orderDate} onChange={(event) => setOrderDate(event.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Discount"
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
              />
              <Input
                label="VAT %"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={vatPercent}
                onChange={(event) => setVatPercent(event.target.value)}
              />
            </div>
          </div>

          <LineItems rows={lines} onChange={setLines} products={products} currency={currency} />

          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px]">
            <span className="text-slate-500">Estimated total (VAT applied to subtotal − discount)</span>
            <span className="font-semibold text-slate-900">
              {currency(
                Math.max(
                  lines.reduce((sum, line) => sum + toNumber(line.quantity) * toNumber(line.unit_cost), 0) -
                    toNumber(discount),
                  0,
                ) *
                  (1 + toNumber(vatPercent) / 100),
              )}
            </span>
          </div>

          <Textarea
            label="Notes"
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Invoice number, delivery note, terms…"
          />
        </div>
      </Modal>

      {/* Detail */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        size="lg"
        title={detail ? `Voucher ${detail.order_no}` : 'Voucher'}
        description={detail ? `${formatDate(detail.order_date)} · ${detail.status}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDetail(null)}>
              Close
            </Button>
            {canManage && detail?.status === 'draft' ? (
              <Button onClick={() => setConfirmAction({ type: 'receive', order: detail })} leftIcon={<PackageCheck className="h-4 w-4" />}>
                Receive goods
              </Button>
            ) : null}
          </>
        }
      >
        {detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Supplier', value: supplierMap.get(detail.supplier_id)?.name ?? '—' },
                { label: 'Branch', value: branchMap.get(detail.branch_id)?.name ?? '—' },
                { label: 'Subtotal', value: currency(detail.subtotal) },
                { label: 'Total', value: currency(detail.total) },
              ].map((row) => (
                <div key={row.label} className="rounded-lg border border-slate-100 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{row.label}</p>
                  <p className="mt-0.5 truncate text-[12.5px] font-medium text-slate-800">{row.value}</p>
                </div>
              ))}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Cost</th>
                    <th className="px-3 py-2 text-right">Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {items
                    .filter((item) => item.order_id === detail.id)
                    .map((item) => (
                      <tr key={item.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-slate-700">{productMap.get(item.product_id)?.name ?? '—'}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{Number(item.quantity)}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{currency(item.unit_cost)}</td>
                        <td className="px-3 py-2 text-right font-medium text-slate-900">{currency(item.line_total)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-[12.5px]">
              {[
                { label: 'Subtotal', value: currency(detail.subtotal) },
                { label: `Discount`, value: `− ${currency(detail.discount)}` },
                { label: `VAT (${Number(detail.vat_percent)}%)`, value: currency(detail.vat_amount) },
                { label: 'Total', value: currency(detail.total), strong: true },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between">
                  <span className="text-slate-500">{row.label}</span>
                  <span className={cn('text-slate-700', row.strong && 'font-semibold text-slate-900')}>{row.value}</span>
                </div>
              ))}
            </div>

            {detail.notes ? <p className="text-[12px] text-slate-500">Notes: {detail.notes}</p> : null}
          </div>
        ) : null}
      </Modal>

      {/* Confirm receive / cancel */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        size="sm"
        title={confirmAction?.type === 'receive' ? 'Receive goods' : 'Cancel voucher'}
        description={
          confirmAction?.type === 'receive'
            ? 'Stock will be posted into the branch and the voucher locked.'
            : 'Cancelling keeps the voucher for audit but removes it from payables.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmAction(null)}>
              Keep as is
            </Button>
            <Button
              variant={confirmAction?.type === 'cancel' ? 'danger' : 'primary'}
              loading={receiveOrder.isPending || cancelOrder.isPending}
              onClick={() => {
                if (!confirmAction) return
                if (confirmAction.type === 'receive') receiveOrder.mutate(confirmAction.order)
                else cancelOrder.mutate(confirmAction.order)
              }}
            >
              {confirmAction?.type === 'receive' ? 'Receive & post stock' : 'Cancel voucher'}
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600">
          {confirmAction?.order.order_no} · {supplierMap.get(confirmAction?.order.supplier_id ?? '')?.name}
        </p>
      </Modal>

      {/* Payment */}
      <Modal
        open={Boolean(payOrder)}
        onClose={() => setPayOrder(null)}
        title="Record supplier payment"
        description={payOrder ? `${payOrder.order_no} · due ${currency(balanceMap.get(payOrder.id)?.due ?? payOrder.total)}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayOrder(null)}>
              Cancel
            </Button>
            <Button loading={recordPayment.isPending} onClick={() => recordPayment.mutate()}>
              Save payment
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
              { value: 'bank', label: 'Bank transfer' },
              { value: 'mobile', label: 'Mobile wallet' },
              { value: 'cheque', label: 'Cheque' },
            ]}
          />
          <Input label="Paid on" type="date" value={payDate} onChange={(event) => setPayDate(event.target.value)} />
          <Input
            label="Reference"
            value={payReference}
            onChange={(event) => setPayReference(event.target.value)}
            placeholder="Txn / cheque no."
          />
        </div>
      </Modal>
    </div>
  )
}
