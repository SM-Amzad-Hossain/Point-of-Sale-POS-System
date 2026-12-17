import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeftRight, Boxes, PackageSearch, Warehouse } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Card, CardContent } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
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
import {
  movementLabels,
  movementTone,
  startOfMonth,
  sumBy,
  today,
  withinRange,
} from '../../lib/reports'
import { formatDate, formatNumber } from '../../lib/utils'

interface ValuationRow {
  branch_id: string
  branch_name: string
  product_id: string
  sku: string
  product_name: string
  category_name: string | null
  reorder_level: number | null
  quantity: number
  avg_cost: number
  stock_value: number
  stock_state: 'ok' | 'low' | 'out'
  is_active: boolean
}

interface MovementRow {
  id: number
  branch_id: string
  product_id: string
  quantity: number
  unit_cost: number
  movement_type: string
  created_at: string
}

interface PerformanceRow {
  product_id: string
  sku: string
  product_name: string
  qty_sold: number
  last_sold: string | null
  stock_value: number
}

const daysSince = (value: string | null) => {
  if (!value) return Number.POSITIVE_INFINITY
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000)
}

export function StockReport() {
  const { currency, branches } = useSettings()
  const [from, setFrom] = useState(startOfMonth())
  const [to, setTo] = useState(today())
  const [branchId, setBranchId] = useState('')
  const [search, setSearch] = useState('')

  const { data: valuation = [] } = useQuery({
    queryKey: ['report-stock-valuation'],
    queryFn: async () => {
      const { data, error } = await supabase.from('report_stock_valuation').select('*').order('product_name')
      if (error) throw new Error(error.message)
      return (data ?? []) as ValuationRow[]
    },
  })

  const { data: movements = [] } = useQuery({
    queryKey: ['stock-movements'],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_movements').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as MovementRow[]
    },
  })

  const { data: performance = [] } = useQuery({
    queryKey: ['report-product-performance'],
    queryFn: async () => {
      const { data, error } = await supabase.from('report_product_performance').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as PerformanceRow[]
    },
  })

  const scoped = useMemo(
    () => valuation.filter((row) => !branchId || row.branch_id === branchId),
    [valuation, branchId],
  )

  const byProduct = useMemo(() => {
    const map = new Map<string, ValuationRow & { branches: number }>()
    for (const row of scoped) {
      const existing = map.get(row.product_id)
      if (!existing) {
        map.set(row.product_id, { ...row, branches: 1 })
        continue
      }
      existing.quantity = round2(Number(existing.quantity) + Number(row.quantity))
      existing.stock_value = round2(Number(existing.stock_value) + Number(row.stock_value))
      existing.avg_cost = existing.quantity ? round2(existing.stock_value / existing.quantity) : 0
      existing.branches += 1
    }
    return Array.from(map.values())
      .map((row) => ({
        ...row,
        stock_state:
          Number(row.quantity) <= 0 ? ('out' as const) : Number(row.quantity) <= Number(row.reorder_level ?? 0) ? ('low' as const) : ('ok' as const),
      }))
      .sort((a, b) => Number(b.stock_value) - Number(a.stock_value))
  }, [scoped])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return byProduct
    return byProduct.filter(
      (row) =>
        row.product_name.toLowerCase().includes(term) ||
        row.sku.toLowerCase().includes(term) ||
        (row.category_name ?? '').toLowerCase().includes(term),
    )
  }, [byProduct, search])

  const lowStock = useMemo(
    () => byProduct.filter((row) => row.stock_state !== 'ok').sort((a, b) => Number(a.quantity) - Number(b.quantity)),
    [byProduct],
  )

  const rangeMovements = useMemo(
    () => movements.filter((row) => withinRange(row.created_at, from, to) && (!branchId || row.branch_id === branchId)),
    [movements, from, to, branchId],
  )

  const movementSummary = useMemo(() => {
    const map = new Map<string, { rows: number; inQty: number; outQty: number; value: number }>()
    for (const row of rangeMovements) {
      const entry = map.get(row.movement_type) ?? { rows: 0, inQty: 0, outQty: 0, value: 0 }
      const qty = Number(row.quantity)
      entry.rows += 1
      if (qty >= 0) entry.inQty = round2(entry.inQty + qty)
      else entry.outQty = round2(entry.outQty + Math.abs(qty))
      entry.value = round2(entry.value + qty * Number(row.unit_cost))
      map.set(row.movement_type, entry)
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [rangeMovements])

  const movers = useMemo(() => {
    const map = new Map<string, { inQty: number; outQty: number }>()
    for (const row of rangeMovements) {
      const entry = map.get(row.product_id) ?? { inQty: 0, outQty: 0 }
      const qty = Number(row.quantity)
      if (qty >= 0) entry.inQty = round2(entry.inQty + qty)
      else entry.outQty = round2(entry.outQty + Math.abs(qty))
      map.set(row.product_id, entry)
    }
    const names = new Map(valuation.map((row) => [row.product_id, row]))
    return Array.from(map.entries())
      .map(([productId, entry]) => ({
        productId,
        name: names.get(productId)?.product_name ?? 'Unknown product',
        sku: names.get(productId)?.sku ?? '',
        ...entry,
        net: round2(entry.inQty - entry.outQty),
      }))
      .sort((a, b) => b.inQty + b.outQty - (a.inQty + a.outQty))
      .slice(0, 12)
  }, [rangeMovements, valuation])

  const deadStock = useMemo(
    () =>
      performance
        .filter((row) => Number(row.stock_value) > 0 && daysSince(row.last_sold) > 60)
        .sort((a, b) => Number(b.stock_value) - Number(a.stock_value))
        .slice(0, 10),
    [performance],
  )

  const totalQty = sumBy(byProduct, (row) => row.quantity)
  const totalValue = sumBy(byProduct, (row) => row.stock_value)
  const lowCount = byProduct.filter((row) => row.stock_state === 'low').length
  const outCount = byProduct.filter((row) => row.stock_state === 'out').length

  const stats = [
    { label: 'Units on hand', value: formatNumber(totalQty), hint: `${byProduct.length} products`, icon: Boxes },
    { label: 'Stock value', value: currency(totalValue, { compact: true }), hint: 'At weighted average cost', icon: Warehouse },
    { label: 'Low stock', value: String(lowCount), hint: 'At or below reorder level', icon: AlertTriangle },
    { label: 'Out of stock', value: String(outCount), hint: 'Needs replenishment', icon: PackageSearch },
  ]

  const csvColumns = [
    { label: 'SKU', value: (row: ValuationRow) => row.sku },
    { label: 'Product', value: (row: ValuationRow) => row.product_name },
    { label: 'Category', value: (row: ValuationRow) => row.category_name ?? '' },
    { label: 'Quantity', value: (row: ValuationRow) => Number(row.quantity) },
    { label: 'Avg cost', value: (row: ValuationRow) => Number(row.avg_cost) },
    { label: 'Value', value: (row: ValuationRow) => Number(row.stock_value) },
    { label: 'Reorder level', value: (row: ValuationRow) => Number(row.reorder_level ?? 0) },
    { label: 'State', value: (row: ValuationRow) => row.stock_state },
  ]

  return (
    <div>
      <PageHeader
        title="Stock report"
        description="Valuation by product and branch, low-stock alerts, movement by type and products that have stopped selling."
        actions={
          <>
            <RangeBadge from={from} to={to} />
            <ReportActions filename="stock-report" from={from} to={to} rows={byProduct} columns={csvColumns} />
          </>
        }
      />

      <ReportTabs />
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <RangePicker from={from} to={to} onFrom={setFrom} onTo={setTo} />
        <Select
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
          options={[{ value: '', label: 'All branches' }, ...branches.map((branch) => ({ value: branch.id, label: branch.name }))]}
          containerClassName="w-44"
          aria-label="Branch"
        />
      </div>

      <StatGrid stats={stats} />

      <Card className="print-area mb-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-[13px] font-semibold text-slate-900">Valuation</p>
            <p className="text-[11.5px] text-slate-500">
              {branchId ? 'Selected branch' : 'All branches combined'} · weighted average cost
            </p>
          </div>
          <Input
            placeholder="Search product, SKU or category"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            containerClassName="sm:ml-auto sm:max-w-xs no-print"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className={headRowClass}>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Avg cost</th>
                <th className="px-4 py-2.5 text-right">Value</th>
                <th className="px-4 py-2.5 text-right">Reorder</th>
                <th className="px-4 py-2.5">State</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.product_id} className={rowClass}>
                  <td className="px-4 py-2.5">
                    <p className="text-[12.5px] font-medium text-slate-800">{row.product_name}</p>
                    <p className="font-mono text-[10.5px] text-slate-400">{row.sku}</p>
                  </td>
                  <td className="px-4 py-2.5 text-[12px] text-slate-500">{row.category_name ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right text-[12px] text-slate-700">{formatNumber(row.quantity)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-500">{currency(row.avg_cost)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12.5px] font-semibold text-slate-900">
                    {currency(row.stock_value)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[12px] text-slate-500">{formatNumber(row.reorder_level ?? 0)}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone={row.stock_state === 'out' ? 'rose' : row.stock_state === 'low' ? 'amber' : 'brand'}>
                      {row.stock_state === 'out' ? 'Out' : row.stock_state === 'low' ? 'Low' : 'OK'}
                    </Badge>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 ? <ReportEmpty colSpan={7} message="No stock matches this filter." /> : null}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card className="print-area">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Low stock</p>
              <p className="text-[11.5px] text-slate-500">At or below the reorder level</p>
            </div>
            <Badge tone={lowStock.length ? 'amber' : 'brand'}>{lowStock.length} items</Badge>
          </div>
          <CardContent className="space-y-1 pt-3">
            {lowStock.map((row) => (
              <div key={row.product_id} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-slate-800">{row.product_name}</p>
                  <p className="text-[10.5px] text-slate-400">
                    {row.sku} · reorder at {formatNumber(row.reorder_level ?? 0)}
                  </p>
                </div>
                <Badge tone={row.stock_state === 'out' ? 'rose' : 'amber'}>{formatNumber(row.quantity)} left</Badge>
              </div>
            ))}
            {lowStock.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-slate-400">Every product is above its reorder level.</p>
            ) : null}
          </CardContent>
        </Card>

        <Card className="print-area">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">Movement by type</p>
            <p className="text-[11.5px] text-slate-500">{from ? `${formatDate(from)} → ${formatDate(to)}` : `Up to ${formatDate(to)}`}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className={headRowClass}>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">In</th>
                  <th className="px-4 py-2.5 text-right">Out</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {movementSummary.map(([type, entry]) => (
                  <tr key={type} className={rowClass}>
                    <td className="px-4 py-2.5">
                      <Badge tone={movementTone[type] ?? 'slate'}>{movementLabels[type] ?? type}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right text-[12px] text-brand-700">{entry.inQty ? formatNumber(entry.inQty) : '—'}</td>
                    <td className="px-4 py-2.5 text-right text-[12px] text-rose-600">{entry.outQty ? formatNumber(entry.outQty) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">{currency(entry.value)}</td>
                  </tr>
                ))}
                {movementSummary.length === 0 ? <ReportEmpty colSpan={4} message="No stock movements in this period." /> : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="print-area">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">Busiest products</p>
            <p className="text-[11.5px] text-slate-500">Highest in/out movement in the period</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className={headRowClass}>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5 text-right">In</th>
                  <th className="px-4 py-2.5 text-right">Out</th>
                  <th className="px-4 py-2.5 text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {movers.map((row) => (
                  <tr key={row.productId} className={rowClass}>
                    <td className="px-4 py-2.5">
                      <p className="text-[12.5px] text-slate-800">{row.name}</p>
                      <p className="font-mono text-[10.5px] text-slate-400">{row.sku}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right text-[12px] text-brand-700">{formatNumber(row.inQty)}</td>
                    <td className="px-4 py-2.5 text-right text-[12px] text-rose-600">{formatNumber(row.outQty)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">{formatNumber(row.net)}</td>
                  </tr>
                ))}
                {movers.length === 0 ? <ReportEmpty colSpan={4} message="No movements in this period." /> : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="print-area">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Slow movers</p>
              <p className="text-[11.5px] text-slate-500">In stock but unsold for 60+ days</p>
            </div>
            <Badge tone={deadStock.length ? 'amber' : 'brand'}>{deadStock.length}</Badge>
          </div>
          {deadStock.length === 0 ? (
            <EmptyState icon={ArrowLeftRight} title="Everything is moving" description="No stock has gone 60 days without a sale." />
          ) : (
            <CardContent className="space-y-1 pt-3">
              {deadStock.map((row) => (
                <div key={row.product_id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-slate-800">{row.product_name}</p>
                    <p className="text-[10.5px] text-slate-400">
                      {row.sku} · {row.last_sold ? `last sold ${formatDate(row.last_sold)}` : 'never sold'}
                    </p>
                  </div>
                  <span className="font-mono text-[12px] text-slate-700">{currency(row.stock_value)}</span>
                </div>
              ))}
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  )
}
