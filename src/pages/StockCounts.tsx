import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck, Eye, Plus, Search, Scale } from 'lucide-react'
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
import type { Product, StockCount, StockCountItem, StockOnHand } from '../lib/types'
import { cn, formatDate, formatNumber, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)

export function StockCounts() {
  const { role } = useAuth()
  const { branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'inventory')

  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<StockCount | null>(null)
  const [branchId, setBranchId] = useState(currentBranch?.id ?? '')
  const [countDate, setCountDate] = useState(today())
  const [note, setNote] = useState('')
  const [term, setTerm] = useState('')
  const [counted, setCounted] = useState<Record<string, string>>({})

  const { data: counts = [], isLoading } = useQuery({
    queryKey: ['stock-counts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_counts').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as StockCount[]
    },
  })

  const { data: items = [] } = useQuery({
    queryKey: ['stock-count-items'],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_count_items').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as StockCountItem[]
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

  const { data: stock = [] } = useQuery({
    queryKey: ['stock-on-hand', branchId],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_on_hand').select('*').eq('branch_id', branchId)
      if (error) throw new Error(error.message)
      return (data ?? []) as StockOnHand[]
    },
    enabled: Boolean(branchId),
  })

  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const stockMap = useMemo(() => new Map(stock.map((row) => [row.product_id, row])), [stock])

  const sheet = useMemo(() => {
    const needle = term.trim().toLowerCase()
    return products
      .filter(
        (product) =>
          !needle ||
          product.name.toLowerCase().includes(needle) ||
          (product.sku ?? '').toLowerCase().includes(needle) ||
          (product.barcode ?? '').includes(needle),
      )
      .map((product) => {
        const entry = stockMap.get(product.id)
        return {
          product,
          systemQty: Number(entry?.quantity ?? 0),
          unitCost: Number(entry?.avg_cost ?? product.cost_price),
        }
      })
  }, [products, stockMap, term])

  const entered = useMemo(
    () => sheet.filter((row) => (counted[row.product.id] ?? '').trim() !== ''),
    [sheet, counted],
  )
  const varianceValue = entered.reduce(
    (sum, row) => sum + (toNumber(counted[row.product.id]) - row.systemQty) * row.unitCost,
    0,
  )

  const openCreate = () => {
    setBranchId(currentBranch?.id ?? branches[0]?.id ?? '')
    setCountDate(today())
    setNote('')
    setTerm('')
    setCounted({})
    setCreateOpen(true)
  }

  const create = useMutation({
    mutationFn: async () => {
      if (!branchId) throw new Error('Choose a branch')
      const payload = entered.map((row) => ({ product_id: row.product.id, counted_qty: toNumber(counted[row.product.id]) }))
      if (payload.length === 0) throw new Error('Enter at least one counted quantity')
      const { error } = await supabase.rpc('create_stock_count', {
        p_branch_id: branchId,
        p_count_date: countDate,
        p_note: note.trim() || null,
        p_items: payload,
      })
      if (error) throw new Error(error.message)
      await logActivity('stock.count', 'stock_count', branchId, { lines: payload.length })
    },
    onSuccess: async () => {
      toast.success('Stock count posted — variances applied')
      setCreateOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['stock-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-count-items'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-on-hand'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div>
      <PageHeader
        title="Stock counts"
        description="Physically verify stock. Counted quantities post an adjustment for every variance, valued at average cost."
        actions={
          canManage ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              New count
            </Button>
          ) : (
            <Badge tone="slate">Read-only</Badge>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Counts posted', value: String(counts.length), hint: 'All branches', icon: ClipboardCheck },
          { label: 'Lines counted', value: String(items.length), hint: 'Across all counts', icon: Scale },
          {
            label: 'Net variance',
            value: currency(counts.reduce((sum, count) => sum + Number(count.total_variance_value), 0), { compact: true }),
            hint: 'Value impact of counts',
            icon: Scale,
          },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <p className="mt-1 text-[23px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">{stat.hint}</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 ring-1 ring-inset ring-teal-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading stock counts…</CardContent>
        ) : counts.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No stock counts yet"
            description="Run a count to reconcile the ledger with the shelf."
            action={canManage ? <Button onClick={openCreate}>New count</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Count</th>
                  <th className="px-4 py-2.5">Branch</th>
                  <th className="px-4 py-2.5 text-center">Lines</th>
                  <th className="px-4 py-2.5 text-right">Variance value</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">View</th>
                </tr>
              </thead>
              <tbody>
                {counts.map((count) => (
                  <tr key={count.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-mono text-[12px] font-semibold text-slate-800">{count.count_no}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(count.count_date)}</p>
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-slate-700">{branchMap.get(count.branch_id)?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-center text-[12.5px] text-slate-600">
                      {items.filter((item) => item.count_id === count.id).length}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right text-[12.5px] font-semibold',
                        Number(count.total_variance_value) < 0 ? 'text-rose-600' : 'text-brand-700',
                      )}
                    >
                      {currency(count.total_variance_value)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="brand">{count.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDetail(count)}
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
        size="xl"
        title="New stock count"
        description="Type the counted quantity for the products you checked. Blank rows are skipped."
        footer={
          <>
            <span className="mr-auto text-[12px] text-slate-500">
              {entered.length} lines · variance{' '}
              <span className={cn('font-semibold', varianceValue < 0 ? 'text-rose-600' : 'text-brand-700')}>
                {currency(varianceValue)}
              </span>
            </span>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button loading={create.isPending} onClick={() => create.mutate()}>
              Post count
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              label="Branch"
              value={branchId}
              onChange={(event) => {
                setBranchId(event.target.value)
                setCounted({})
              }}
              options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
            />
            <Input label="Count date" type="date" value={countDate} onChange={(event) => setCountDate(event.target.value)} />
            <Input
              label="Search products"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
              placeholder="Name, SKU, barcode"
            />
          </div>

          <div className="max-h-[46vh] overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-[12.5px]">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2 text-right">System</th>
                  <th className="w-28 px-3 py-2">Counted</th>
                  <th className="px-3 py-2 text-right">Variance</th>
                </tr>
              </thead>
              <tbody>
                {sheet.map((row) => {
                  const value = counted[row.product.id] ?? ''
                  const diff = value.trim() === '' ? null : toNumber(value) - row.systemQty
                  return (
                    <tr key={row.product.id} className="border-t border-slate-100">
                      <td className="px-3 py-1.5">
                        <p className="text-[12.5px] text-slate-700">{row.product.name}</p>
                        <p className="font-mono text-[10px] text-slate-400">{row.product.sku ?? '—'}</p>
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-500">{formatNumber(row.systemQty, 2)}</td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.001"
                          value={value}
                          onChange={(event) => setCounted((current) => ({ ...current, [row.product.id]: event.target.value }))}
                          className="h-8 w-full rounded-lg border border-slate-200 px-2 text-[12.5px] focus:border-brand-500 focus:outline-none"
                          placeholder="—"
                        />
                      </td>
                      <td
                        className={cn(
                          'px-3 py-1.5 text-right font-medium',
                          diff === null ? 'text-slate-300' : diff < 0 ? 'text-rose-600' : diff > 0 ? 'text-brand-700' : 'text-slate-400',
                        )}
                      >
                        {diff === null ? '—' : `${diff > 0 ? '+' : ''}${formatNumber(diff, 2)}`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <Textarea label="Note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Month-end count, spot check…" />
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        size="lg"
        title={detail ? `Count ${detail.count_no}` : 'Stock count'}
        description={detail ? `${formatDate(detail.count_date)} · variance ${currency(detail.total_variance_value)}` : undefined}
        footer={
          <Button variant="secondary" onClick={() => setDetail(null)}>
            Close
          </Button>
        }
      >
        <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-[12.5px]">
            <thead className="sticky top-0 bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2 text-right">System</th>
                <th className="px-3 py-2 text-right">Counted</th>
                <th className="px-3 py-2 text-right">Variance</th>
                <th className="px-3 py-2 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {items
                .filter((item) => item.count_id === detail?.id)
                .map((item) => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-slate-700">{productMap.get(item.product_id)?.name ?? '—'}</td>
                    <td className="px-3 py-2 text-right text-slate-500">{formatNumber(Number(item.system_qty), 2)}</td>
                    <td className="px-3 py-2 text-right text-slate-700">{formatNumber(Number(item.counted_qty), 2)}</td>
                    <td className={cn('px-3 py-2 text-right font-medium', Number(item.variance) < 0 ? 'text-rose-600' : 'text-brand-700')}>
                      {Number(item.variance) > 0 ? '+' : ''}
                      {formatNumber(Number(item.variance), 2)}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-700">{currency(item.variance_value)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  )
}
