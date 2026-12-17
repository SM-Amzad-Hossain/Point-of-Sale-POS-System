import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Plus, RotateCcw, Undo2 } from 'lucide-react'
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
import type { Product, PurchaseOrder, PurchaseReturn, PurchaseReturnItem, Supplier } from '../lib/types'
import { formatDate, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

export function PurchaseReturns() {
  const { role } = useAuth()
  const { branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'purchases')

  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<PurchaseReturn | null>(null)
  const [supplierId, setSupplierId] = useState('')
  const [branchId, setBranchId] = useState(currentBranch?.id ?? '')
  const [orderId, setOrderId] = useState('')
  const [returnDate, setReturnDate] = useState(today())
  const [reason, setReason] = useState('')
  const [lines, setLines] = useState<LineRow[]>([newLine()])

  const { data: returns = [], isLoading } = useQuery({
    queryKey: ['purchase-returns'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_returns').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseReturn[]
    },
  })

  const { data: items = [] } = useQuery({
    queryKey: ['purchase-return-items'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_return_items').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseReturnItem[]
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

  const { data: orders = [] } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_orders').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrder[]
    },
  })

  const supplierMap = useMemo(() => new Map(suppliers.map((supplier) => [supplier.id, supplier])), [suppliers])
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const orderMap = useMemo(() => new Map(orders.map((order) => [order.id, order])), [orders])
  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])

  const openCreate = () => {
    setSupplierId('')
    setBranchId(currentBranch?.id ?? branches[0]?.id ?? '')
    setOrderId('')
    setReturnDate(today())
    setReason('')
    setLines([newLine()])
    setCreateOpen(true)
  }

  const create = useMutation({
    mutationFn: async () => {
      if (!supplierId) throw new Error('Choose a supplier')
      if (!branchId) throw new Error('Choose a branch')
      const payload = lines
        .filter((line) => line.product_id && toNumber(line.quantity) > 0)
        .map((line) => ({ product_id: line.product_id, quantity: toNumber(line.quantity), unit_cost: toNumber(line.unit_cost) }))
      if (payload.length === 0) throw new Error('Add at least one product')
      const { error } = await supabase.rpc('create_purchase_return', {
        p_supplier_id: supplierId,
        p_branch_id: branchId,
        p_purchase_order_id: orderId || null,
        p_return_date: returnDate,
        p_reason: reason.trim() || null,
        p_items: payload,
      })
      if (error) throw new Error(error.message)
      await logActivity('purchase.return', 'supplier', supplierId, { lines: payload.length })
    },
    onSuccess: async () => {
      toast.success('Purchase return posted')
      setCreateOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['purchase-returns'] }),
        queryClient.invalidateQueries({ queryKey: ['purchase-return-items'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-on-hand'] }),
        queryClient.invalidateQueries({ queryKey: ['supplier-balances'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const totalValue = returns.reduce((sum, entry) => sum + Number(entry.total), 0)
  const supplierOrders = orders.filter((order) => order.supplier_id === supplierId)

  return (
    <div>
      <PageHeader
        title="Purchase returns"
        description="Send stock back to a supplier. Returns reduce quantity on hand and credit the supplier ledger."
        actions={
          canManage ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              New return
            </Button>
          ) : (
            <Badge tone="slate">Read-only</Badge>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Returns', value: String(returns.length), hint: 'All time', icon: RotateCcw },
          { label: 'Units returned', value: items.reduce((sum, item) => sum + Number(item.quantity), 0).toFixed(0), hint: 'Across returns', icon: Undo2 },
          { label: 'Credited value', value: currency(totalValue, { compact: true }), hint: 'Reduces supplier dues', icon: RotateCcw },
        ].map((stat) => (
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
        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading returns…</CardContent>
        ) : returns.length === 0 ? (
          <EmptyState
            icon={RotateCcw}
            title="No purchase returns"
            description="Return damaged or excess goods to a supplier and keep your ledger clean."
            action={canManage ? <Button onClick={openCreate}>New return</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Return</th>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5">Branch</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                  <th className="px-4 py-2.5 text-right">View</th>
                </tr>
              </thead>
              <tbody>
                {returns.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-mono text-[12px] font-semibold text-slate-800">{entry.return_no}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(entry.return_date)}</p>
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-slate-700">{supplierMap.get(entry.supplier_id)?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-[12.5px] text-slate-500">{branchMap.get(entry.branch_id)?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-[12px] text-slate-500">{entry.reason ?? '—'}</td>
                    <td className="px-4 py-3 text-right text-[12.5px] font-semibold text-slate-900">{currency(entry.total)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDetail(entry)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        size="lg"
        title="New purchase return"
        description="Costs default to the product's purchase cost — adjust them if the supplier agreed a different credit."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button loading={create.isPending} onClick={() => create.mutate()}>
              Post return
            </Button>
          </>
        }
      >
        <div className="space-y-4">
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
              label="Credit branch"
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
            />
            <Select
              label="Against voucher"
              value={orderId}
              onChange={(event) => setOrderId(event.target.value)}
              placeholder="Unlinked return"
              options={supplierOrders.map((order) => ({ value: order.id, label: `${order.order_no} · ${currency(order.total, { decimals: false })}` }))}
            />
            <Input label="Return date" type="date" value={returnDate} onChange={(event) => setReturnDate(event.target.value)} />
          </div>

          <LineItems rows={lines} onChange={setLines} products={products} currency={currency} emptyHint="Add products to return" />

          <Textarea
            label="Reason"
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Damaged on arrival, short expiry, wrong item…"
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Return ${detail.return_no}` : 'Purchase return'}
        description={
          detail
            ? `${supplierMap.get(detail.supplier_id)?.name ?? ''} · ${formatDate(detail.return_date)}`
            : undefined
        }
        footer={
          <Button variant="secondary" onClick={() => setDetail(null)}>
            Close
          </Button>
        }
      >
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-left text-[12.5px]">
            <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Cost</th>
                <th className="px-3 py-2 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {items
                .filter((item) => item.return_id === detail?.id)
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
        <p className="mt-3 text-right text-[13px] font-semibold text-slate-900">Total {detail ? currency(detail.total) : '—'}</p>
        {detail?.reason ? <p className="mt-1 text-[12px] text-slate-500">Reason: {detail.reason}</p> : null}
        {detail?.purchase_order_id ? (
          <p className="mt-1 text-[12px] text-slate-500">Against {orderMap.get(detail.purchase_order_id)?.order_no ?? 'voucher'}</p>
        ) : null}
      </Modal>
    </div>
  )
}
