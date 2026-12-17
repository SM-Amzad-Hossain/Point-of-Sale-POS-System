import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Boxes, PackageX, Scale, Search, SlidersHorizontal, Warehouse } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { ProductAvatar } from '../components/catalog/ProductAvatar'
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
import type { Product, ProductCategory, StockOnHand, Unit } from '../lib/types'
import { cn, formatNumber, toNumber } from '../lib/utils'

export function StockOverview() {
  const { role } = useAuth()
  const { branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'inventory')

  const [branchId, setBranchId] = useState(currentBranch?.id ?? branches[0]?.id ?? '')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null)
  const [adjustKind, setAdjustKind] = useState('adjustment')
  const [adjustQty, setAdjustQty] = useState('')
  const [adjustNote, setAdjustNote] = useState('')

  const effectiveBranch = branchId || currentBranch?.id || branches[0]?.id || ''

  const { data: stock = [] } = useQuery({
    queryKey: ['stock-on-hand', effectiveBranch],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_on_hand').select('*').eq('branch_id', effectiveBranch)
      if (error) throw new Error(error.message)
      return (data ?? []) as StockOnHand[]
    },
    enabled: Boolean(effectiveBranch),
  })

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Product[]
    },
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['product-categories'],
    queryFn: async () => {
      const { data, error } = await supabase.from('product_categories').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as ProductCategory[]
    },
  })

  const { data: units = [] } = useQuery({
    queryKey: ['units'],
    queryFn: async () => {
      const { data, error } = await supabase.from('units').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as Unit[]
    },
  })

  const stockMap = useMemo(() => new Map(stock.map((row) => [row.product_id, row])), [stock])
  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories])
  const unitMap = useMemo(() => new Map(units.map((unit) => [unit.id, unit])), [units])

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products
      .map((product) => {
        const entry = stockMap.get(product.id)
        const quantity = Number(entry?.quantity ?? 0)
        const avgCost = Number(entry?.avg_cost ?? product.cost_price)
        const value = Number(entry?.stock_value ?? 0)
        const reorder = Number(product.reorder_level ?? 0)
        const status = quantity <= 0 ? 'out' : reorder > 0 && quantity <= reorder ? 'low' : 'ok'
        return { product, quantity, avgCost, value, reorder, status }
      })
      .filter((row) => {
        const matchesTerm =
          !term ||
          row.product.name.toLowerCase().includes(term) ||
          (row.product.sku ?? '').toLowerCase().includes(term) ||
          (row.product.barcode ?? '').includes(term)
        const matchesCategory = !categoryFilter || row.product.category_id === categoryFilter
        const matchesStatus =
          statusFilter === 'all' ||
          (statusFilter === 'out' && row.status === 'out') ||
          (statusFilter === 'low' && row.status === 'low') ||
          (statusFilter === 'ok' && row.status === 'ok')
        return matchesTerm && matchesCategory && matchesStatus
      })
      .sort((a, b) => b.value - a.value)
  }, [products, stockMap, search, categoryFilter, statusFilter])

  const totalValue = stock.reduce((sum, row) => sum + Number(row.stock_value), 0)
  const stocked = stock.filter((row) => Number(row.quantity) > 0).length
  const lowStock = rows.filter((row) => row.status === 'low').length
  const outOfStock = rows.filter((row) => row.status === 'out').length

  const adjust = useMutation({
    mutationFn: async () => {
      if (!adjustProduct) throw new Error('Choose a product')
      const quantity = toNumber(adjustQty)
      if (quantity === 0) throw new Error('Enter a quantity change')
      if (!adjustNote.trim()) throw new Error('A reason is required')
      const { error } = await supabase.rpc('record_stock_adjustment', {
        p_branch_id: effectiveBranch,
        p_product_id: adjustProduct.id,
        p_quantity: quantity,
        p_note: adjustNote.trim(),
        p_kind: adjustKind,
      })
      if (error) throw new Error(error.message)
      await logActivity('stock.adjusted', 'product', adjustProduct.id, { quantity, kind: adjustKind })
    },
    onSuccess: async () => {
      toast.success('Stock adjusted')
      setAdjustProduct(null)
      setAdjustQty('')
      setAdjustNote('')
      await queryClient.invalidateQueries({ queryKey: ['stock-on-hand', effectiveBranch] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const stats = [
    { label: 'Stock value', value: currency(totalValue, { compact: true }), hint: 'At weighted average cost', icon: Boxes },
    { label: 'Products in stock', value: String(stocked), hint: `${products.length} in catalogue`, icon: Warehouse },
    { label: 'Low stock', value: String(lowStock), hint: 'At or below reorder level', icon: AlertTriangle },
    { label: 'Out of stock', value: String(outOfStock), hint: 'Zero on hand', icon: PackageX },
  ]

  return (
    <div>
      <PageHeader
        title="Stock overview"
        description="Branch-wise stock on hand from the movement ledger. Every quantity traces back to a purchase, transfer, damage or count."
        actions={
          <div className="flex items-center gap-2">
            <Select
              value={effectiveBranch}
              onChange={(event) => setBranchId(event.target.value)}
              options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
              containerClassName="w-52"
            />
            {canManage ? (
              <Button
                onClick={() => {
                  setAdjustProduct(null)
                  setAdjustKind('adjustment')
                  setAdjustQty('')
                  setAdjustNote('')
                }}
                leftIcon={<SlidersHorizontal className="h-4 w-4" />}
              >
                Adjust stock
              </Button>
            ) : null}
          </div>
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
            placeholder="Search product, SKU or barcode"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="lg:max-w-sm"
          />
          <Select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            options={[
              { value: '', label: 'All categories' },
              ...categories.map((category) => ({ value: category.id, label: category.name })),
            ]}
            containerClassName="lg:w-48"
          />
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={[
              { value: 'all', label: 'All stock levels' },
              { value: 'low', label: 'Low stock' },
              { value: 'out', label: 'Out of stock' },
              { value: 'ok', label: 'Healthy' },
            ]}
            containerClassName="lg:w-44"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">{rows.length} products</span>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={Boxes} title="No stock matches" description="Try another search, category or stock level." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5 text-right">On hand</th>
                  <th className="px-4 py-2.5 text-right">Avg cost</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                  <th className="px-4 py-2.5 text-center">Reorder</th>
                  <th className="px-4 py-2.5">Status</th>
                  {canManage ? <th className="px-4 py-2.5" /> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const unit = row.product.unit_id ? unitMap.get(row.product.unit_id)?.short_name : ''
                  return (
                    <tr key={row.product.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <ProductAvatar name={row.product.name} src={row.product.image_url} />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-slate-800">{row.product.name}</p>
                            <p className="font-mono text-[10.5px] text-slate-400">{row.product.sku ?? '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-600">
                        {row.product.category_id ? categoryMap.get(row.product.category_id)?.name ?? '—' : 'Uncategorised'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-[13px] font-semibold text-slate-900">{formatNumber(row.quantity, 2)}</span>
                        {unit ? <span className="ml-1 text-[10.5px] text-slate-400">{unit}</span> : null}
                      </td>
                      <td className="px-4 py-3 text-right text-[12px] text-slate-600">{currency(row.avgCost)}</td>
                      <td className="px-4 py-3 text-right text-[12.5px] font-medium text-slate-800">{currency(row.value)}</td>
                      <td className="px-4 py-3 text-center text-[12px] text-slate-500">{row.reorder}</td>
                      <td className="px-4 py-3">
                        {row.status === 'out' ? (
                          <Badge tone="rose">Out of stock</Badge>
                        ) : row.status === 'low' ? (
                          <Badge tone="amber">Low</Badge>
                        ) : (
                          <Badge tone="brand">Healthy</Badge>
                        )}
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustProduct(row.product)
                              setAdjustKind('adjustment')
                              setAdjustQty('')
                              setAdjustNote('')
                            }}
                            className="rounded-lg px-2 py-1 text-[11.5px] font-semibold text-brand-700 transition hover:bg-brand-50"
                          >
                            Adjust
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[11.5px] text-slate-400">
        <Scale className="h-3.5 w-3.5" /> Quantities come from the stock ledger — they cannot be typed over directly.
      </p>

      <Modal
        open={canManage && Boolean(adjustProduct)}
        onClose={() => setAdjustProduct(null)}
        title="Adjust stock"
        description="Use opening stock for initial quantities; adjustments need a written reason."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdjustProduct(null)}>
              Cancel
            </Button>
            <Button loading={adjust.isPending} onClick={() => adjust.mutate()}>
              Post adjustment
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Product"
            value={adjustProduct?.id ?? ''}
            onChange={(event) => setAdjustProduct(products.find((product) => product.id === event.target.value) ?? null)}
            placeholder="Choose product"
            options={products.map((product) => ({ value: product.id, label: product.name }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Type"
              value={adjustKind}
              onChange={(event) => setAdjustKind(event.target.value)}
              options={[
                { value: 'adjustment', label: 'Adjustment' },
                { value: 'opening', label: 'Opening stock' },
              ]}
            />
            <Input
              label="Quantity change"
              type="number"
              step="0.001"
              value={adjustQty}
              onChange={(event) => setAdjustQty(event.target.value)}
              hint="Use a negative number to reduce stock"
              placeholder="e.g. 25 or -3"
            />
          </div>
          <Textarea
            label="Reason"
            rows={2}
            value={adjustNote}
            onChange={(event) => setAdjustNote(event.target.value)}
            placeholder="Opening count, breakage, supplier shortage…"
          />
          {adjustProduct ? (
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
              Current on hand:{' '}
              <span className="font-semibold text-slate-900">
                {formatNumber(Number(stockMap.get(adjustProduct.id)?.quantity ?? 0), 2)}
              </span>{' '}
              · after adjustment:{' '}
              <span className={cn('font-semibold', toNumber(adjustQty) < 0 ? 'text-rose-600' : 'text-brand-700')}>
                {formatNumber(Number(stockMap.get(adjustProduct.id)?.quantity ?? 0) + toNumber(adjustQty), 2)}
              </span>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}
