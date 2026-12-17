import { useQuery } from '@tanstack/react-query'
import { ClipboardList, CreditCard, Percent, RotateCcw, Truck, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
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
import { apiRange, startOfMonth, sumBy, today, withinRange } from '../../lib/reports'
import { formatDate, formatNumber } from '../../lib/utils'

interface DailyPurchase {
  order_date: string
  orders: number
  subtotal: number
  discount: number
  vat: number
  total: number
  paid: number
  due: number
}

interface PurchaseOrder {
  id: string
  order_no: string
  order_date: string
  supplier_id: string
  status: string
  subtotal: number
  discount: number
  vat_amount: number
  total: number
}

interface ItemRow {
  product_id: string
  quantity: number
  unit_cost: number
  line_total: number
}

interface PurchaseReturn {
  id: string
  return_no: string
  return_date: string
  supplier_id: string
  total: number
  status: string
}

interface SupplierPayment {
  id: string
  payment_no: string
  supplier_id: string
  amount: number
  method: string
  paid_at: string
}

export function PurchaseReport() {
  const { currency } = useSettings()
  const [from, setFrom] = useState(startOfMonth())
  const [to, setTo] = useState(today())
  const range = apiRange(from, to)

  const { data: daily = [] } = useQuery({
    queryKey: ['report-daily-purchases'],
    queryFn: async () => {
      const { data, error } = await supabase.from('report_daily_purchases').select('*').order('order_date')
      if (error) throw new Error(error.message)
      return (data ?? []) as DailyPurchase[]
    },
  })

  const { data: orders = [] } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_orders').select('*').order('order_date')
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseOrder[]
    },
  })

  const { data: balances = [] } = useQuery({
    queryKey: ['purchase-order-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_order_balances').select('id, paid, due')
      if (error) throw new Error(error.message)
      return (data ?? []) as { id: string; paid: number; due: number }[]
    },
  })

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('suppliers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as { id: string; name: string }[]
    },
  })

  const { data: items = [] } = useQuery({
    queryKey: ['report-purchase-items', from, to],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('purchase_order_items')
        .select('product_id, quantity, unit_cost, line_total, purchase_orders!inner(order_date, status)')
        .eq('purchase_orders.status', 'received')
        .gte('purchase_orders.order_date', from || '1970-01-01')
        .lte('purchase_orders.order_date', to)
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

  const { data: returns = [] } = useQuery({
    queryKey: ['purchase-returns'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_returns').select('*').order('return_date', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as PurchaseReturn[]
    },
  })

  const { data: payments = [] } = useQuery({
    queryKey: ['supplier-payments'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_payments').select('*').order('paid_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as SupplierPayment[]
    },
  })

  const rows = useMemo(() => daily.filter((row) => withinRange(row.order_date, from, to)), [daily, from, to])
  const rangeOrders = useMemo(
    () => orders.filter((order) => order.status === 'received' && withinRange(order.order_date, from, to)),
    [orders, from, to],
  )
  const rangeReturns = useMemo(
    () => returns.filter((row) => withinRange(row.return_date, from, to)),
    [returns, from, to],
  )
  const rangePayments = useMemo(
    () => payments.filter((row) => withinRange(row.paid_at, from, to)),
    [payments, from, to],
  )

  const supplierMap = useMemo(() => new Map(suppliers.map((supplier) => [supplier.id, supplier.name])), [suppliers])
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const balanceMap = useMemo(() => new Map(balances.map((row) => [row.id, row])), [balances])

  const totals = useMemo(
    () => ({
      orders: rangeOrders.length,
      subtotal: sumBy(rangeOrders, (order) => order.subtotal),
      discount: sumBy(rangeOrders, (order) => order.discount),
      vat: sumBy(rangeOrders, (order) => order.vat_amount),
      total: sumBy(rangeOrders, (order) => order.total),
      paid: sumBy(
        rangeOrders.map((order) => balanceMap.get(order.id)).filter(Boolean) as { paid: number; due: number }[],
        (row) => row.paid,
      ),
      due: sumBy(
        rangeOrders.map((order) => balanceMap.get(order.id)).filter(Boolean) as { paid: number; due: number }[],
        (row) => row.due,
      ),
      returns: sumBy(rangeReturns, (row) => row.total),
      payments: sumBy(rangePayments, (row) => row.amount),
    }),
    [rangeOrders, balanceMap, rangeReturns, rangePayments],
  )

  const bySupplier = useMemo(() => {
    const map = new Map<string, { orders: number; total: number; due: number }>()
    for (const order of rangeOrders) {
      const entry = map.get(order.supplier_id) ?? { orders: 0, total: 0, due: 0 }
      entry.orders += 1
      entry.total = round2(entry.total + Number(order.total))
      entry.due = round2(entry.due + Number(balanceMap.get(order.id)?.due ?? 0))
      map.set(order.supplier_id, entry)
    }
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total)
  }, [rangeOrders, balanceMap])

  const topProducts = useMemo(() => {
    const map = new Map<string, { qty: number; value: number }>()
    for (const item of items) {
      const entry = map.get(item.product_id) ?? { qty: 0, value: 0 }
      entry.qty = round2(entry.qty + Number(item.quantity))
      entry.value = round2(entry.value + Number(item.line_total))
      map.set(item.product_id, entry)
    }
    return Array.from(map.entries())
      .map(([productId, entry]) => ({ productId, ...entry }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
  }, [items])

  const stats = [
    { label: 'Purchases', value: currency(totals.total, { compact: true }), hint: `${totals.orders} received vouchers`, icon: ClipboardList },
    { label: 'Paid to suppliers', value: currency(totals.payments, { compact: true }), hint: `${rangePayments.length} payments`, icon: CreditCard },
    { label: 'Still payable', value: currency(totals.due, { compact: true }), hint: 'On vouchers in this period', icon: Wallet },
    { label: 'Input VAT', value: currency(totals.vat, { compact: true }), hint: 'Recoverable on purchases', icon: Percent },
  ]

  const csvColumns = [
    { label: 'Date', value: (row: DailyPurchase) => row.order_date },
    { label: 'Orders', value: (row: DailyPurchase) => Number(row.orders) },
    { label: 'Gross', value: (row: DailyPurchase) => Number(row.subtotal) },
    { label: 'Discount', value: (row: DailyPurchase) => Number(row.discount) },
    { label: 'VAT', value: (row: DailyPurchase) => Number(row.vat) },
    { label: 'Total', value: (row: DailyPurchase) => Number(row.total) },
    { label: 'Paid', value: (row: DailyPurchase) => Number(row.paid) },
    { label: 'Due', value: (row: DailyPurchase) => Number(row.due) },
  ]

  return (
    <div>
      <PageHeader
        title="Purchase report"
        description="What was bought, from whom, what it cost and what is still owed — with input VAT for the same period."
        actions={
          <>
            <RangeBadge from={from} to={to} />
            <ReportActions filename="purchase-report" from={from} to={to} rows={rows} columns={csvColumns} />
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
            <p className="text-[11.5px] text-slate-500">Received vouchers only — drafts and cancelled orders are excluded</p>
          </div>
          <Badge tone="slate">{rows.length} days</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className={headRowClass}>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5 text-right">Vouchers</th>
                <th className="px-4 py-2.5 text-right">Gross</th>
                <th className="px-4 py-2.5 text-right">Discount</th>
                <th className="px-4 py-2.5 text-right">VAT</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-right">Paid</th>
                <th className="px-4 py-2.5 text-right">Due</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.order_date} className={rowClass}>
                  <td className="px-4 py-2.5 text-[12.5px] font-medium text-slate-800">{formatDate(row.order_date)}</td>
                  <td className="px-4 py-2.5 text-right text-[12px] text-slate-600">{row.orders}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-700">{currency(row.subtotal)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-500">{currency(row.discount)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-600">{currency(row.vat)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12.5px] font-semibold text-slate-900">{currency(row.total)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-brand-700">{currency(row.paid)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[12px] text-rose-600">{currency(row.due)}</td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <ReportEmpty colSpan={8} message="No purchases received in this period." />
              ) : (
                <tr className="bg-slate-50/80">
                  <td className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">Totals</td>
                  <td className="px-4 py-3 text-right text-[12px] font-semibold text-slate-700">{totals.orders}</td>
                  <td className="px-4 py-3 text-right font-mono text-[12px] font-semibold text-slate-800">{currency(totals.subtotal)}</td>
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
            <p className="text-[13px] font-semibold text-slate-900">By supplier</p>
            <p className="text-[11.5px] text-slate-500">Vouchers received and outstanding in this period</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className={headRowClass}>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5 text-right">Vouchers</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                  <th className="px-4 py-2.5 text-right">Due</th>
                </tr>
              </thead>
              <tbody>
                {bySupplier.map(([supplierId, entry]) => (
                  <tr key={supplierId} className={rowClass}>
                    <td className="px-4 py-2.5 text-[12.5px] text-slate-800">{supplierMap.get(supplierId) ?? 'Unknown supplier'}</td>
                    <td className="px-4 py-2.5 text-right text-[12px] text-slate-600">{entry.orders}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">{currency(entry.total)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-rose-600">{currency(entry.due)}</td>
                  </tr>
                ))}
                {bySupplier.length === 0 ? <ReportEmpty colSpan={4} message="No supplier activity in this period." /> : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="print-area">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-900">Top purchased products</p>
            <p className="text-[11.5px] text-slate-500">By value received in this period</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className={headRowClass}>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.map((entry) => (
                  <tr key={entry.productId} className={rowClass}>
                    <td className="px-4 py-2.5 text-[12.5px] text-slate-800">
                      {productMap.get(entry.productId)?.name ?? 'Unknown product'}
                      <span className="ml-2 font-mono text-[10.5px] text-slate-400">{productMap.get(entry.productId)?.sku}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-[12px] text-slate-600">{formatNumber(entry.qty)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">{currency(entry.value)}</td>
                  </tr>
                ))}
                {topProducts.length === 0 ? <ReportEmpty colSpan={3} message="No items received in this period." /> : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="print-area">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Purchase returns</p>
              <p className="text-[11.5px] text-slate-500">Goods sent back to suppliers</p>
            </div>
            <Badge tone="rose">{currency(totals.returns)}</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className={headRowClass}>
                  <th className="px-4 py-2.5">Return</th>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {rangeReturns.map((row) => (
                  <tr key={row.id} className={rowClass}>
                    <td className="px-4 py-2.5">
                      <p className="font-mono text-[11.5px] font-semibold text-slate-800">{row.return_no}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(row.return_date)}</p>
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-slate-700">{supplierMap.get(row.supplier_id) ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-rose-600">{currency(row.total)}</td>
                  </tr>
                ))}
                {rangeReturns.length === 0 ? <ReportEmpty colSpan={3} message="No returns in this period." /> : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="print-area">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Supplier payments</p>
              <p className="text-[11.5px] text-slate-500">Money paid in this period</p>
            </div>
            <Badge tone="brand">{currency(totals.payments)}</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className={headRowClass}>
                  <th className="px-4 py-2.5">Payment</th>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5">Method</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rangePayments.slice(0, 12).map((row) => (
                  <tr key={row.id} className={rowClass}>
                    <td className="px-4 py-2.5">
                      <p className="font-mono text-[11.5px] font-semibold text-slate-800">{row.payment_no}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(row.paid_at)}</p>
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-slate-700">{supplierMap.get(row.supplier_id) ?? '—'}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={row.method === 'cash' ? 'brand' : 'indigo'}>{row.method}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[12px] text-slate-800">{currency(row.amount)}</td>
                  </tr>
                ))}
                {rangePayments.length === 0 ? <ReportEmpty colSpan={4} message="No payments in this period." /> : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="mt-5 flex items-center gap-2 text-[11.5px] text-slate-400">
        <Truck className="h-3.5 w-3.5" />
        Purchases are valued at cost as received. Purchase discounts post to their own income head.
        <RotateCcw className="ml-3 h-3.5 w-3.5" />
        Returns reduce the supplier payable.
      </div>
    </div>
  )
}
