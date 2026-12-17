import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft, Eye, Plus, Send, Truck } from 'lucide-react'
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
import type { Product, StockOnHand, StockTransfer, StockTransferItem } from '../lib/types'
import { formatDate, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

export function StockTransfers() {
  const { role } = useAuth()
  const { branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'inventory')

  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<StockTransfer | null>(null)
  const [fromBranch, setFromBranch] = useState(currentBranch?.id ?? '')
  const [toBranch, setToBranch] = useState('')
  const [transferDate, setTransferDate] = useState(today())
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<LineRow[]>([newLine()])

  const { data: transfers = [], isLoading } = useQuery({
    queryKey: ['stock-transfers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_transfers').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as StockTransfer[]
    },
  })

  const { data: items = [] } = useQuery({
    queryKey: ['stock-transfer-items'],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_transfer_items').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as StockTransferItem[]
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

  const { data: sourceStock = [] } = useQuery({
    queryKey: ['stock-on-hand', fromBranch],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_on_hand').select('*').eq('branch_id', fromBranch)
      if (error) throw new Error(error.message)
      return (data ?? []) as StockOnHand[]
    },
    enabled: Boolean(fromBranch),
  })

  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const stockByProduct = useMemo(() => new Map(sourceStock.map((row) => [row.product_id, Number(row.quantity)])), [sourceStock])

  const openCreate = () => {
    const start = currentBranch?.id ?? branches[0]?.id ?? ''
    setFromBranch(start)
    setToBranch(branches.find((branch) => branch.id !== start)?.id ?? '')
    setTransferDate(today())
    setNote('')
    setLines([newLine()])
    setCreateOpen(true)
  }

  const create = useMutation({
    mutationFn: async () => {
      if (!fromBranch || !toBranch) throw new Error('Choose both branches')
      if (fromBranch === toBranch) throw new Error('Source and destination must differ')
      const payload = lines
        .filter((line) => line.product_id && toNumber(line.quantity) > 0)
        .map((line) => ({ product_id: line.product_id, quantity: toNumber(line.quantity) }))
      if (payload.length === 0) throw new Error('Add at least one product')
      const { error } = await supabase.rpc('create_stock_transfer', {
        p_from_branch_id: fromBranch,
        p_to_branch_id: toBranch,
        p_transfer_date: transferDate,
        p_note: note.trim() || null,
        p_items: payload,
      })
      if (error) throw new Error(error.message)
      await logActivity('stock.transfer', 'stock_transfer', fromBranch, { to: toBranch, lines: payload.length })
    },
    onSuccess: async () => {
      toast.success('Transfer posted')
      setCreateOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['stock-transfers'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-transfer-items'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-on-hand'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const totalValue = transfers.reduce((sum, transfer) => sum + Number(transfer.total_value), 0)
  const totalUnits = items.reduce((sum, item) => sum + Number(item.quantity), 0)

  return (
    <div>
      <PageHeader
        title="Stock transfers"
        description="Move stock between branches. Transfers post immediately: out of the source, into the destination, at the source's average cost."
        actions={
          canManage ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              New transfer
            </Button>
          ) : (
            <Badge tone="slate">Read-only</Badge>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Transfers', value: String(transfers.length), hint: 'All branches', icon: ArrowRightLeft },
          { label: 'Units moved', value: totalUnits.toFixed(0), hint: 'Across all transfers', icon: Send },
          { label: 'Value moved', value: currency(totalValue, { compact: true }), hint: 'At average cost', icon: Truck },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <p className="mt-1 text-[23px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">{stat.hint}</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading transfers…</CardContent>
        ) : transfers.length === 0 ? (
          <EmptyState
            icon={ArrowRightLeft}
            title="No stock transfers yet"
            description="Move stock from the warehouse to a shop, or between outlets."
            action={canManage ? <Button onClick={openCreate}>New transfer</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Transfer</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5 text-center">Lines</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">View</th>
                </tr>
              </thead>
              <tbody>
                {transfers.map((transfer) => {
                  const count = items.filter((item) => item.transfer_id === transfer.id).length
                  return (
                    <tr key={transfer.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-mono text-[12px] font-semibold text-slate-800">{transfer.transfer_no}</p>
                        <p className="text-[11px] text-slate-400">{formatDate(transfer.transfer_date)}</p>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-700">
                        {branchMap.get(transfer.from_branch_id)?.name ?? '—'}
                        <span className="mx-1.5 text-slate-400">→</span>
                        {branchMap.get(transfer.to_branch_id)?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-center text-[12.5px] text-slate-600">{count}</td>
                      <td className="px-4 py-3 text-right text-[12.5px] font-semibold text-slate-900">
                        {currency(transfer.total_value)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone="brand">{transfer.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDetail(transfer)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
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
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        size="lg"
        title="New stock transfer"
        description="Only products already stocked at the source branch can be moved."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button loading={create.isPending} onClick={() => create.mutate()}>
              Post transfer
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              label="From branch"
              value={fromBranch}
              onChange={(event) => {
                setFromBranch(event.target.value)
                if (event.target.value === toBranch) setToBranch('')
              }}
              options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
            />
            <Select
              label="To branch"
              value={toBranch}
              onChange={(event) => setToBranch(event.target.value)}
              placeholder="Choose destination"
              options={branches.filter((branch) => branch.id !== fromBranch).map((branch) => ({ value: branch.id, label: branch.name }))}
            />
            <Input label="Date" type="date" value={transferDate} onChange={(event) => setTransferDate(event.target.value)} />
          </div>

          <LineItems
            rows={lines}
            onChange={setLines}
            products={products}
            showCost={false}
            stockByProduct={stockByProduct}
            currency={currency}
            emptyHint="Add products to move"
          />

          <Textarea label="Note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Replenishment, branch request…" />
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Transfer ${detail.transfer_no}` : 'Transfer'}
        description={
          detail
            ? `${branchMap.get(detail.from_branch_id)?.name} → ${branchMap.get(detail.to_branch_id)?.name} · ${formatDate(detail.transfer_date)}`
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
                <th className="px-3 py-2 text-right">Unit cost</th>
                <th className="px-3 py-2 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {items
                .filter((item) => item.transfer_id === detail?.id)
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
        <p className="mt-3 text-right text-[13px] font-semibold text-slate-900">
          Total value {detail ? currency(detail.total_value) : '—'}
        </p>
        {detail?.note ? <p className="mt-1 text-[12px] text-slate-500">Note: {detail.note}</p> : null}
      </Modal>
    </div>
  )
}
