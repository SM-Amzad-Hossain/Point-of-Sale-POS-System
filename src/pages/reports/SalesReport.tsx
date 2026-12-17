import { useQuery } from '@tanstack/react-query'
import { BadgeDollarSign, Coins, Percent, Receipt, RotateCcw, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Card, CardContent } from '../../components/ui/Card'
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
import { apiRange, sumBy, today, startOfMonth, withinRange } from '../../lib/reports'
import { formatDate, formatNumber } from '../../lib/utils'

interface DailySales {
  sale_date: string
  invoices: number
  items_qty: number
  subtotal: number
  discount: number
  vat: number
  total: number
  paid: number
  due: number
}

interface SaleRow {
  id: string
  sold_at: string
  status: string
  cashier_id: string | null
  total: number
}

interface PaymentRow {
  sale_id: string
  method: string
  amount: number
}

interface ItemRow {
  product_id: string
  quantity: number
  unit_cost: number
  line_total: number
}

interface ReturnRow {
  id: string
  return_no: string
  return_date: string
  return_type: string
  total: number
  applied_to_due: number
  refund_amount: number
  sales: { vat_percent: number | null } | null
}

const methodTone = (method: string) =>
  method === 'cash' ? 'brand' : method === 'bank' ? 'indigo' : method === 'mobile' ? 'amber' : 'slate'

export function SalesReport() {
  const { currency } = useSettings()
  const [from, setFrom] = useState(startOfMonth())
  const [to, setTo] = useState(today())

  const range = apiRange(from, to)

  const { data: daily = [] } = useQuery({
    queryKey: ['report-daily-sales'],
    queryFn: async () => {
      const { data, error } = await supabase.from('report_daily_sales').select('*').order('sale_date')
      if (error) throw new Error(error.message)
      return (data ?? []) as DailySales[]
    },
  })

  const { data: sales = [] } = useQuery({
    queryKey: ['report-sales-min'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales')
        .select('id, sold_at, status, cashier_id, total')
        .eq('status', 'completed')
      if (error) throw new Error(error.message)
      return (data ?? []) as SaleRow[]
    },
  })

  const { data: payments = [] } = useQuery({
    queryKey: ['report-sale-payments'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sale_payments').select('sale_id, method, amount')
      if (error) throw new Error(error.message)
      return (data ?? []) as PaymentRow[]
    },
  })

  const { data: items = [] } = useQuery({
    queryKey: ['report-sale-items', from, to],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sale_items')
        .select('product_id, quantity, unit_cost, line_total, sales!inner(sold_at, status)')
        .eq('sales.status', 'completed')
        .gte('sales.sold_at', range.start)
        .lte('sales.sold_at', range.end)
      if (error) throw new Error(error.message)
      return (data ?? []) as unknown as ItemRow[]
    },
  })

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('id, sku, name').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as { id: string; sku: string; name: string }[]
    },
  })

  const { data: team = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, full_name')
      if (error) throw new Error(error.message)
      return (data ?? []) as { id: string; full_name: string }[]
    },
  })

  const { data: returns = [] } = useQuery({
    queryKey: ['report-returns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales_returns')
        .select('id, return_no, return_date, return_type, total, applied_to_due, refund_amount, sales(vat_percent)')
        .order('return_date', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as unknown as ReturnRow[]
    },
  })

  const rows = useMemo(() => daily.filter((row) => withinRange(row.sale_date, from, to)), [daily, from, to])
  const rangeSales = useMemo(() => sales.filter((sale) => withinRange(sale.sold_at, from, to)), [sales, from, to])
  const rangeReturns = useMemo(
    () => returns.filter((row) => withinRange(row.return_date, from, to)),
    [returns, from, to],
  )

  const saleIds = useMemo(() => new Set(rangeSales.map((sale) => sale.id)), [rangeSales])
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const teamMap = useMemo(() => new Map(team.map((member) => [member.id, member.full_name])), [team])

  const totals = useMemo(
    () => ({
      invoices: rows.reduce((sum, row) => sum + Number(row.invoices), 0),
      items: rows.reduce((sum, row) => sum + Number(row.items_qty), 0),
      gross: sumBy(rows, (row) => row.subtotal),
      discount: sumBy(rows, (row) => row.discount),
      vat: sumBy(rows, (row) => row.vat),
      total: sumBy(rows, (row) => row.total),
      paid: sumBy(rows, (row) => row.paid),
      due: sumBy(rows, (row) => row.due),
      returns: sumBy(rangeReturns, (row) => row.total),
    }),
    [rows, rangeReturns],
  )

  const byMethod = useMemo(() => {
    const map = new Map<string, { count: number; amount: number }>()
    for (const payment of payments) {
      if (!saleIds.has(payment.sale_id)) continue
      const entry = map.get(payment.method) ?? { count: 0, amount: 0 }
      entry.count += 1
      entry.amount = round2(entry.amount + Number(payment.amount))
      map.set(payment.method, entry)
    }
    return Array.from(map.entries()).sort((a, b) => b[1].amount - a[1].amount)
  }, [payments, saleIds])

  const collectedByMethod = byMethod.reduce((sum, [, entry]) => sum + entry.amount, 0)

  const byCashier = useMemo(() => {
    const map = new Map<string, { invoices: number; amount: number }>()
    for (const sale of rangeSales) {
      const key = sale.cashier_id ?? 'unknown'
      const entry = map.get(key) ?? { invoices: 0, amount: 0 }
      entry.invoices += 1
      entry.amount = round2(entry.amount + Number(sale.total))
      map.set(key, entry)
    }
    return Array.from(map.entries()).sort((a, b) => b[1].amount - a[1].amount)
  }, [rangeSales])

  const topProducts = useMemo(() => {
    const map = new Map<string, { qty: number; revenue: number; cost: number }>()
    for (const item of items) {
      const entry = map.get(item.product_id) ?? { qty: 0, revenue: 0, cost: 0 }
      entry.qty = round2(entry.qty + Number(item.quantity))
      entry.revenue = round2(entry.revenue + Number(item.line_total))
      entry.cost = round2(entry.cost + Number(item.quantity) * Number(item.unit_cost))
      map.set(item.product_id, entry)
    }
    return Array.from(map.entries())
      .map(([productId, entry]) => ({ productId, ...entry }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)
  }, [items])

  const returnsVat = useMemo(
    () =>
      rangeReturns.reduce((sum, row) => {
        const percent = Number(row.sales?.vat_percent ?? 0)
        const vat = percent > 0 ? (Number(row.total) * percent) / (100 + percent) : 0
        return sum + vat
      }, 0),
    [rangeReturns],
  )

  const stats = [
    { label: 'Net sales', value: currency(totals.total, { compact: true }), hint: `${totals.invoices} invoices`, icon: BadgeDollarSign },
    { label: 'Collected', value: currency(totals.paid, { compact: true }), hint: `${currency(totals.due, { compact: true })} still due`, icon: Wallet },
    { label: 'Output VAT', value: currency(totals.vat - returnsVat, { compact: true }), hint: 'Sales VAT less returns', icon: Percent },
    { label: 'Returns', value: currency(totals.returns, { compact: true }), hint: `${rangeReturns.length} returns in range`, icon: RotateCcw },
  ]

  const csvColumns = [
    { label: 'Date', value: (row: DailySales) => row.sale_date },
    { label: 'Invoices', value: (row: DailySales) => Number(row.invoices) },
    { label: 'Items', value: (row: DailySales) => Number(row.items_qty) },
    { label: 'Gross', value: (row: DailySales) => Number(row.subtotal) },
    { label: 'Discount', value: (row: DailySales) => Number(row.discount) },
    { label: 'VAT', value: (row: DailySales) => Number(row.vat) },
    { label: 'Net', value: (row: DailySales) => Number(row.total) },
    { label: 'Collected', value: (row: DailySales) => Number(row.paid) },
    { label: 'Due', value: (row: DailySales) => Number(row.due) },
  ]

  return (
    <div>
      <PageHeader
        title="Sales report"
        description="Daily takings, payment mix, cashier performance, product movement and the VAT position for any period."
        actions={
          <>
            <RangeBadge from={from} to={to} />
            <ReportActions filename="sales-report" from={from} to={to} rows={rows} columns={csvColumns} />
          </>
        }
      />

      <ReportTabs />
      <div className="mb-4">
        <RangePicker from={from} to={to} onFrom={setFrom} onTo={setTo} />
      </div>

      <StatGrid stats={stats} />

      <Card className="print-area mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-slate-900">Day by day</p>
            <p className="text-[11.5px] text-slate-500">Invoices, discounts, VAT, collections and outstanding per trading day</p>
          </div>
          <Badge tone="slate">{rows.length} days</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead>
              <tr className={headRowClass}>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5 text-right">Invoices</th>
                <th className="px-4 py-2.5 text-right">Items</th>
                <th className="px-4 py-2.5 text-right">Gross</th>
                <th className="px-4 py-2.5 text-right">Discount</th>
                <th className="px-4 py-2.5 text-right">VAT</th>
                <th className="px-4 py-2.5 text-right">Net</th>
                <th className="px-4 py-2.5 text-right">Collected</th>
                <th className="px-4 py-2.5 text-right">Due</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.sale_date} className={rowClass}>
                  <td className="px-4 py-2.5 text-[12.5px] font-medium text-slate-800">{formatDate(row.sale_date)}</td>
                  <td className="px-4 py-2.5 text-right text-[12px] text-slate-600">{row.invoices}</td>
                  <td className="px-4 py-2.5 text-right text-[12px] text-slate-600">{formatNumber(row.items_qty)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-700">{currency(row.subtotal)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-500">{currency(row.discount)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-600">{currency(row.vat)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12.5px] font-semibold text-slate-900">{currency(row.total)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-brand-700">{currency(row.paid)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-rose-600">{currency(row.due)}</td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <ReportEmpty colSpan={9} message="No sales in this period." />
              ) : (
                <tr className="bg-slate-50/80">
                  <td className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">Totals</td>
                  <td className="px-4 py-3 text-right text-[12px] font-semibold text-slate-700">{totals.invoices}</td>
                  <td className="px-4 py-3 text-right text-[12px] font-semibold text-slate-700">{formatNumber(totals.items)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[12px] font-semibold text-slate-800">{currency(totals.gross)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[12px] font-semibold text-slate-800">{currency(totals.discount)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[12px] font-semibold text-slate-800">{currency(totals.vat)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[13px] font-bold text-slate-900">{currency(totals.total)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[13px] font-bold text-brand-700">{currency(totals.paid)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[13px] font-bold text-rose-600">{currency(totals.due)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card className="print-area">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">Payment mix</p>
            <p className="text-[11.5px] text-slate-500">How customers settled in this period</p>
          </div>
          <CardContent className="space-y-1 pt-3">
            {byMethod.map(([method, entry]) => (
              <div key={method} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
                <Badge tone={methodTone(method)}>{method}</Badge>
                <span className="text-[11.5px] text-slate-400">{entry.count} tenders</span>
                <span className="ml-auto font-mono text-[12.5px] font-semibold text-slate-800">{currency(entry.amount)}</span>
                <span className="w-10 text-right text-[11px] text-slate-400">
                  {collectedByMethod ? `${Math.round((entry.amount / collectedByMethod) * 100)}%` : '—'}
                </span>
              </div>
            ))}
            {byMethod.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-slate-400">No tenders in this period.</p>
            ) : null}
          </CardContent>
        </Card>

        <Card className="print-area">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">Cashier performance</p>
            <p className="text-[11.5px] text-slate-500">Invoices rung and value sold</p>
          </div>
          <CardContent className="space-y-1 pt-3">
            {byCashier.map(([cashierId, entry]) => (
              <div key={cashierId} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-bold text-slate-500">
                  {(teamMap.get(cashierId) ?? 'NA').slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-slate-800">
                  {teamMap.get(cashierId) ?? 'Unknown user'}
                </span>
                <span className="text-[11.5px] text-slate-400">{entry.invoices} inv</span>
                <span className="font-mono text-[12.5px] font-semibold text-slate-800">{currency(entry.amount)}</span>
              </div>
            ))}
            {byCashier.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-slate-400">No invoices in this period.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="print-area mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-slate-900">Top products</p>
            <p className="text-[11.5px] text-slate-500">Best sellers by revenue in this period</p>
          </div>
          <Badge tone="slate">{items.length} line items</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead>
              <tr className={headRowClass}>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5 text-right">Qty sold</th>
                <th className="px-4 py-2.5 text-right">Revenue</th>
                <th className="px-4 py-2.5 text-right">Cost</th>
                <th className="px-4 py-2.5 text-right">Gross profit</th>
                <th className="px-4 py-2.5 text-right">Margin</th>
              </tr>
            </thead>
            <tbody>
              {topProducts.map((entry) => {
                const product = productMap.get(entry.productId)
                const margin = entry.revenue ? (entry.revenue - entry.cost) / entry.revenue : 0
                return (
                  <tr key={entry.productId} className={rowClass}>
                    <td className="px-4 py-2.5 text-[12.5px] text-slate-800">
                      {product?.name ?? 'Unknown product'}
                      <span className="ml-2 font-mono text-[10.5px] text-slate-400">{product?.sku}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-[12px] text-slate-600">{formatNumber(entry.qty, 0)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">{currency(entry.revenue)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-500">{currency(entry.cost)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] font-semibold text-slate-900">
                      {currency(entry.revenue - entry.cost)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Badge tone={margin >= 0.25 ? 'brand' : margin >= 0.1 ? 'amber' : 'rose'}>
                        {Math.round(margin * 100)}%
                      </Badge>
                    </td>
                  </tr>
                )
              })}
              {topProducts.length === 0 ? <ReportEmpty colSpan={6} message="Nothing sold in this period." /> : null}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="print-area lg:col-span-2">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">Returns in period</p>
            <p className="text-[11.5px] text-slate-500">Refunds, exchanges and wastage returns</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left">
              <thead>
                <tr className={headRowClass}>
                  <th className="px-4 py-2.5">Return</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                  <th className="px-4 py-2.5 text-right">Offset due</th>
                  <th className="px-4 py-2.5 text-right">Refunded</th>
                </tr>
              </thead>
              <tbody>
                {rangeReturns.map((row) => (
                  <tr key={row.id} className={rowClass}>
                    <td className="px-4 py-2.5">
                      <p className="font-mono text-[11.5px] font-semibold text-slate-800">{row.return_no}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(row.return_date)}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={row.return_type === 'refund' ? 'slate' : 'amber'}>{row.return_type}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">{currency(row.total)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-600">{currency(row.applied_to_due)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-rose-600">{currency(row.refund_amount)}</td>
                  </tr>
                ))}
                {rangeReturns.length === 0 ? <ReportEmpty colSpan={5} message="No returns in this period." /> : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="print-area">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">VAT position</p>
            <p className="text-[11.5px] text-slate-500">Output tax for the period</p>
          </div>
          <CardContent className="space-y-3 pt-4">
            {[
              { label: 'VAT on sales', value: totals.vat },
              { label: 'VAT reversed on returns', value: -round2(returnsVat) },
              { label: 'Net output VAT', value: round2(totals.vat - returnsVat) },
            ].map((row, index) => (
              <div
                key={row.label}
                className={
                  index === 2
                    ? 'flex items-center justify-between border-t border-slate-100 pt-3'
                    : 'flex items-center justify-between'
                }
              >
                <span className={index === 2 ? 'text-[12.5px] font-semibold text-slate-800' : 'text-[12.5px] text-slate-600'}>
                  {row.label}
                </span>
                <span className={index === 2 ? 'font-mono text-[14px] font-bold text-slate-900' : 'font-mono text-[12.5px] text-slate-700'}>
                  {currency(row.value)}
                </span>
              </div>
            ))}
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
              Input VAT on purchases is tracked in the purchase report. Net VAT payable = input VAT minus net output VAT.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-5 flex items-center gap-2 text-[11.5px] text-slate-400">
        <Receipt className="h-3.5 w-3.5" />
        Sales figures come from completed invoices; voided invoices are excluded everywhere.
        <Coins className="ml-3 h-3.5 w-3.5" />
        Totals tie to the finance ledger.
      </div>
    </div>
  )
}
