import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Plus, RotateCcw, Search, Undo2, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { ProductSelect } from '../components/inventory/ProductSelect'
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
  Customer,
  Product,
  SaleBalance,
  SaleItem,
  SalesReturn,
  SalesReturnItem,
} from '../lib/types'
import { cn, formatDate, toNumber } from '../lib/utils'

const uid = () => Math.random().toString(36).slice(2, 10)
const today = () => new Date().toISOString().slice(0, 10)

interface ManualRow {
  key: string
  product_id: string
  quantity: string
}

export function SalesReturns() {
  const { role } = useAuth()
  const { branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canReturn = canWrite(role, 'sales')

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<SalesReturn | null>(null)
  const [mode, setMode] = useState<'invoice' | 'manual'>('invoice')
  const [saleId, setSaleId] = useState('')
  const [returnType, setReturnType] = useState('refund')
  const [restock, setRestock] = useState(true)
  const [refundMethod, setRefundMethod] = useState('cash')
  const [note, setNote] = useState('')
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [manualRows, setManualRows] = useState<ManualRow[]>([{ key: uid(), product_id: '', quantity: '1' }])
  const [manualBranch, setManualBranch] = useState(currentBranch?.id ?? branches[0]?.id ?? '')

  const { data: returns = [], isLoading } = useQuery({
    queryKey: ['sales-returns'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sales_returns').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as SalesReturn[]
    },
  })

  const { data: returnItems = [] } = useQuery({
    queryKey: ['sales-return-items'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sales_return_items').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as SalesReturnItem[]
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

  const { data: saleItems = [] } = useQuery({
    queryKey: ['sale-items'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sale_items').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as SaleItem[]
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

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('customers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Customer[]
    },
  })

  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const customerMap = useMemo(() => new Map(customers.map((customer) => [customer.id, customer])), [customers])
  const saleMap = useMemo(() => new Map(sales.map((sale) => [sale.id, sale])), [sales])
  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])

  const selectedSale = saleId ? saleMap.get(saleId) ?? null : null
  const invoiceLines = selectedSale ? saleItems.filter((item) => item.sale_id === selectedSale.id) : []

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return returns.filter((entry) => {
      const sale = entry.sale_id ? saleMap.get(entry.sale_id) : null
      const customer = entry.customer_id ? customerMap.get(entry.customer_id) : null
      const matchesTerm =
        !needle ||
        entry.return_no.toLowerCase().includes(needle) ||
        (sale?.invoice_no ?? '').toLowerCase().includes(needle) ||
        (customer?.name ?? '').toLowerCase().includes(needle)
      return matchesTerm && (!typeFilter || entry.return_type === typeFilter)
    })
  }, [returns, search, typeFilter, saleMap, customerMap])

  const invoiceTotal = invoiceLines.reduce(
    (sum, item) => sum + toNumber(quantities[item.id]) * Number(item.unit_price),
    0,
  )
  const manualTotal = manualRows.reduce((sum, row) => {
    const product = productMap.get(row.product_id)
    return sum + toNumber(row.quantity) * Number(product?.selling_price ?? 0)
  }, 0)
  const basketTotal = mode === 'invoice' ? invoiceTotal : manualTotal
  const invoiceDue = selectedSale && selectedSale.status === 'completed' ? Math.max(selectedSale.due, 0) : 0
  const appliedToDue = mode === 'invoice' ? Math.min(basketTotal, invoiceDue) : 0
  const refund = Math.max(basketTotal - appliedToDue, 0)

  const openCreate = () => {
    setMode('invoice')
    setSaleId('')
    setReturnType('refund')
    setRestock(true)
    setRefundMethod('cash')
    setNote('')
    setQuantities({})
    setManualRows([{ key: uid(), product_id: '', quantity: '1' }])
    setCreateOpen(true)
  }

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sales-returns'] }),
      queryClient.invalidateQueries({ queryKey: ['sales-return-items'] }),
      queryClient.invalidateQueries({ queryKey: ['sales'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-on-hand'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-balances'] }),
    ])
  }

  const create = useMutation({
    mutationFn: async () => {
      if (mode === 'invoice' && !selectedSale) throw new Error('Choose an invoice')
      const payload =
        mode === 'invoice'
          ? invoiceLines
              .filter((item) => toNumber(quantities[item.id]) > 0)
              .map((item) => ({
                product_id: item.product_id,
                quantity: toNumber(quantities[item.id]),
                unit_price: Number(item.unit_price),
              }))
          : manualRows
              .filter((row) => row.product_id && toNumber(row.quantity) > 0)
              .map((row) => ({
                product_id: row.product_id,
                quantity: toNumber(row.quantity),
                unit_price: Number(productMap.get(row.product_id)?.selling_price ?? 0),
              }))
      if (payload.length === 0) throw new Error('Add at least one line to return')

      const { error } = await supabase.rpc('create_sale_return', {
        p_sale_id: mode === 'invoice' ? selectedSale?.id ?? null : null,
        p_branch_id: mode === 'invoice' ? selectedSale?.branch_id ?? '' : manualBranch,
        p_customer_id: selectedSale?.customer_id ?? null,
        p_return_type: returnType,
        p_restock: restock,
        p_refund_method: refundMethod,
        p_note: note.trim() || null,
        p_items: payload,
      })
      if (error) throw new Error(error.message)
      await logActivity('sale.return', 'sales_return', selectedSale?.id ?? '', { total: basketTotal, type: returnType })
    },
    onSuccess: async () => {
      toast.success('Return posted')
      setCreateOpen(false)
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div>
      <PageHeader
        title="Returns & exchanges"
        description="Return against the original invoice. Restocked goods go back to the shelf; wastage never does."
        actions={
          canReturn ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              New return
            </Button>
          ) : (
            <Badge tone="slate">Read-only</Badge>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Returns', value: String(returns.length), hint: 'All time', icon: RotateCcw },
          {
            label: 'Value returned',
            value: currency(returns.reduce((sum, entry) => sum + Number(entry.total), 0), { compact: true }),
            hint: 'Goods value',
            icon: Undo2,
          },
          {
            label: 'Refunded',
            value: currency(returns.reduce((sum, entry) => sum + Number(entry.refund_amount), 0), { compact: true }),
            hint: 'Paid back to customers',
            icon: Wallet,
          },
          {
            label: 'Credited to dues',
            value: currency(returns.reduce((sum, entry) => sum + Number(entry.applied_to_due), 0), { compact: true }),
            hint: 'Adjusted against invoices',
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
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search return, invoice or customer"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="sm:max-w-xs"
          />
          <Select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            options={[
              { value: '', label: 'All types' },
              { value: 'refund', label: 'Refund' },
              { value: 'exchange', label: 'Exchange' },
              { value: 'wastage', label: 'Wastage' },
            ]}
            containerClassName="sm:w-40"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">{filtered.length} returns</span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading returns…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={RotateCcw}
            title={returns.length === 0 ? 'No returns yet' : 'No returns match'}
            description="Returns keep stock and customer dues honest when a sale comes back."
            action={canReturn && returns.length === 0 ? <Button onClick={openCreate}>New return</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Return</th>
                  <th className="px-4 py-2.5">Invoice</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                  <th className="px-4 py-2.5 text-right">Refund</th>
                  <th className="px-4 py-2.5 text-right">View</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-mono text-[12px] font-semibold text-slate-800">{entry.return_no}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(entry.return_date)}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11.5px] text-slate-500">
                      {entry.sale_id ? saleMap.get(entry.sale_id)?.invoice_no ?? '—' : 'Unlinked'}
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-slate-700">
                      {entry.customer_id ? customerMap.get(entry.customer_id)?.name ?? '—' : 'Walk-in'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={entry.return_type === 'wastage' ? 'rose' : entry.return_type === 'exchange' ? 'amber' : 'slate'}>
                        {entry.return_type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right text-[12.5px] font-semibold text-slate-900">{currency(entry.total)}</td>
                    <td className="px-4 py-3 text-right text-[12.5px] text-slate-600">{currency(entry.refund_amount)}</td>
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
        title="New sales return"
        description="Pick the invoice and quantities. The refund is offset against any outstanding due first."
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
          <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
            {[
              { value: 'invoice', label: 'Against invoice' },
              { value: 'manual', label: 'Unlinked return' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setMode(option.value as 'invoice' | 'manual')}
                className={cn(
                  'flex-1 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition',
                  mode === option.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          {mode === 'invoice' ? (
            <>
              <Select
                label="Invoice"
                value={saleId}
                onChange={(event) => {
                  setSaleId(event.target.value)
                  setQuantities({})
                }}
                placeholder="Choose an invoice"
                options={sales
                  .filter((sale) => sale.status === 'completed')
                  .slice(0, 100)
                  .map((sale) => ({
                    value: sale.id,
                    label: `${sale.invoice_no} · ${sale.customer_id ? customerMap.get(sale.customer_id)?.name ?? 'Customer' : 'Walk-in'} · ${currency(sale.total, { decimals: false })}`,
                  }))}
              />

              {selectedSale ? (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-[12.5px]">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Product</th>
                        <th className="px-3 py-2 text-right">Sold</th>
                        <th className="px-3 py-2 text-right">Price</th>
                        <th className="w-24 px-3 py-2">Return</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoiceLines.map((item) => (
                        <tr key={item.id} className="border-t border-slate-100">
                          <td className="px-3 py-1.5 text-slate-700">{productMap.get(item.product_id)?.name ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right text-slate-500">{Number(item.quantity)}</td>
                          <td className="px-3 py-1.5 text-right text-slate-500">{currency(item.unit_price)}</td>
                          <td className="px-3 py-1.5">
                            <input
                              type="number"
                              min={0}
                              max={Number(item.quantity)}
                              step="0.001"
                              value={quantities[item.id] ?? ''}
                              onChange={(event) =>
                                setQuantities((current) => ({ ...current, [item.id]: event.target.value }))
                              }
                              placeholder="0"
                              className="h-8 w-full rounded-lg border border-slate-200 px-2 text-[12px] focus:border-brand-500 focus:outline-none"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </>
          ) : (
            <div className="space-y-2">
              <Select
                label="Branch"
                value={manualBranch}
                onChange={(event) => setManualBranch(event.target.value)}
                options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
              />
              {manualRows.map((row) => (
                <div key={row.key} className="flex items-center gap-2">
                  <ProductSelect
                    products={products}
                    value={row.product_id}
                    onChange={(productId) =>
                      setManualRows((current) =>
                        current.map((entry) => (entry.key === row.key ? { ...entry, product_id: productId } : entry)),
                      )
                    }
                    className="flex-1"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.001"
                    value={row.quantity}
                    onChange={(event) =>
                      setManualRows((current) =>
                        current.map((entry) => (entry.key === row.key ? { ...entry, quantity: event.target.value } : entry)),
                      )
                    }
                    className="h-9 w-20 rounded-lg border border-slate-200 px-2 text-[12px] focus:border-brand-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setManualRows((current) => current.filter((entry) => entry.key !== row.key))}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    ×
                  </button>
                </div>
              ))}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setManualRows((current) => [...current, { key: uid(), product_id: '', quantity: '1' }])}
              >
                <Plus className="h-3.5 w-3.5" /> Add product
              </Button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Return type"
              value={returnType}
              onChange={(event) => {
                setReturnType(event.target.value)
                if (event.target.value === 'wastage') setRestock(false)
              }}
              options={[
                { value: 'refund', label: 'Refund — money back' },
                { value: 'exchange', label: 'Exchange — swap goods' },
                { value: 'wastage', label: 'Wastage — do not restock' },
              ]}
            />
            <Select
              label="Refund method"
              value={refundMethod}
              onChange={(event) => setRefundMethod(event.target.value)}
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'card', label: 'Card reversal' },
                { value: 'mobile', label: 'Mobile wallet' },
                { value: 'bank', label: 'Bank' },
              ]}
            />
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-[12.5px] text-slate-700">
            <input
              type="checkbox"
              checked={restock}
              disabled={returnType === 'wastage'}
              onChange={(event) => setRestock(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Put goods back into sellable stock
            {returnType === 'wastage' ? <span className="text-slate-400">(wastage never restocks)</span> : null}
          </label>

          <div className="space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-[12.5px]">
            <div className="flex justify-between text-slate-500">
              <span>Return value</span>
              <span>{currency(basketTotal)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Applied against due</span>
              <span>{currency(appliedToDue)}</span>
            </div>
            <div className="flex justify-between font-semibold text-slate-900">
              <span>Refund to customer</span>
              <span>{currency(refund)}</span>
            </div>
          </div>

          <Textarea
            label="Note"
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Reason, exchange details…"
          />
          <p className="text-[11px] text-slate-400">
            Return date: {formatDate(today())} · branch{' '}
            {mode === 'invoice'
              ? selectedSale
                ? branchMap.get(selectedSale.branch_id)?.name ?? '—'
                : '—'
              : branchMap.get(manualBranch)?.name ?? '—'}
          </p>
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Return ${detail.return_no}` : 'Return'}
        description={
          detail
            ? `${formatDate(detail.return_date)} · ${detail.return_type}${detail.sale_id ? ` · ${saleMap.get(detail.sale_id)?.invoice_no ?? ''}` : ''}`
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
                <th className="px-3 py-2 text-right">Price</th>
                <th className="px-3 py-2 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {returnItems
                .filter((item) => item.return_id === detail?.id)
                .map((item) => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-slate-700">{productMap.get(item.product_id)?.name ?? '—'}</td>
                    <td className="px-3 py-2 text-right text-slate-600">{Number(item.quantity)}</td>
                    <td className="px-3 py-2 text-right text-slate-600">{currency(item.unit_price)}</td>
                    <td className="px-3 py-2 text-right font-medium text-slate-900">{currency(item.line_total)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-[12.5px]">
          <div className="flex justify-between">
            <span className="text-slate-500">Value</span>
            <span className="font-semibold text-slate-900">{detail ? currency(detail.total) : '—'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Applied to due</span>
            <span>{detail ? currency(detail.applied_to_due) : '—'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Refunded</span>
            <span>
              {detail ? currency(detail.refund_amount) : '—'}
              {detail?.refund_method ? ` · ${detail.refund_method}` : ''}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Restocked</span>
            <span>{detail?.restock ? 'Yes' : 'No'}</span>
          </div>
        </div>
        {detail?.note ? <p className="mt-2 text-[12px] text-slate-500">Note: {detail.note}</p> : null}
      </Modal>
    </div>
  )
}
