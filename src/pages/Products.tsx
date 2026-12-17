import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Barcode,
  ChevronLeft,
  ChevronRight,
  Package,
  PackagePlus,
  Pencil,
  Power,
  Printer,
  Search,
  Tag,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { ProductAvatar } from '../components/catalog/ProductAvatar'
import { ProductModal } from '../components/catalog/ProductModal'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { canWrite } from '../lib/permissions'
import { logActivity, supabase } from '../lib/supabase'
import type { Brand, Product, ProductCategory, Unit } from '../lib/types'
import { cn, marginPercent, roleMeta } from '../lib/utils'

const PAGE_SIZE = 12

export function Products() {
  const { role, profile } = useAuth()
  const { currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'catalog')
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  const [categoryId, setCategoryId] = useState('')
  const [status, setStatus] = useState('active')
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)

  useEffect(() => {
    setSearch(searchParams.get('q') ?? '')
  }, [searchParams])

  const { data: products = [], isLoading } = useQuery({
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
      const { data, error } = await supabase.from('product_categories').select('*').order('sort_order').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as ProductCategory[]
    },
  })

  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => {
      const { data, error } = await supabase.from('brands').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Brand[]
    },
  })

  const { data: units = [] } = useQuery({
    queryKey: ['units'],
    queryFn: async () => {
      const { data, error } = await supabase.from('units').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Unit[]
    },
  })

  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories])
  const brandMap = useMemo(() => new Map(brands.map((brand) => [brand.id, brand])), [brands])
  const unitMap = useMemo(() => new Map(units.map((unit) => [unit.id, unit])), [units])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products.filter((product) => {
      const matchesTerm =
        !term ||
        product.name.toLowerCase().includes(term) ||
        (product.sku ?? '').toLowerCase().includes(term) ||
        (product.barcode ?? '').includes(term)
      const matchesCategory = !categoryId || product.category_id === categoryId
      const matchesStatus = status === 'all' || (status === 'active' ? product.is_active : !product.is_active)
      return matchesTerm && matchesCategory && matchesStatus
    })
  }, [products, search, categoryId, status])

  useEffect(() => {
    setPage(1)
  }, [search, categoryId, status])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const activeProducts = products.filter((product) => product.is_active)
  const avgMargin =
    activeProducts.length > 0
      ? activeProducts.reduce((total, product) => total + marginPercent(product.cost_price, product.selling_price), 0) /
        activeProducts.length
      : 0
  const categoriesUsed = new Set(products.map((product) => product.category_id).filter(Boolean)).size

  const toggleActive = useMutation({
    mutationFn: async (product: Product) => {
      const { error } = await supabase
        .from('products')
        .update({ is_active: !product.is_active })
        .eq('id', product.id)
      if (error) throw new Error(error.message)
      await logActivity('product.updated', 'product', product.id, { is_active: !product.is_active })
    },
    onSuccess: async () => {
      toast.success('Product status updated')
      await queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const stats = [
    { label: 'Products', value: String(products.length), hint: `${activeProducts.length} active`, icon: Package },
    { label: 'Categories in use', value: String(categoriesUsed), hint: `${categories.length} defined`, icon: Tag },
    {
      label: 'Average margin',
      value: `${avgMargin.toFixed(1)}%`,
      hint: 'Across active products',
      icon: Barcode,
    },
    {
      label: 'Barcodes assigned',
      value: String(products.filter((product) => product.barcode).length),
      hint: `${products.length - products.filter((product) => product.barcode).length} products missing a code`,
      icon: Barcode,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Products"
        description="The product master behind the POS, purchasing and stock. Prices, VAT and reorder levels live here."
        actions={
          <>
            <Link
              to="/barcode"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 shadow-sm transition hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" /> Barcode studio
            </Link>
            {canManage ? (
              <Button
                onClick={() => {
                  setEditing(null)
                  setModalOpen(true)
                }}
                leftIcon={<PackagePlus className="h-4 w-4" />}
              >
                New product
              </Button>
            ) : (
              <Badge tone="slate">Read-only · {roleMeta(role).label}</Badge>
            )}
          </>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <p className="mt-1 text-[24px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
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
            placeholder="Search name, SKU or barcode"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              const next = new URLSearchParams(searchParams)
              if (event.target.value) next.set('q', event.target.value)
              else next.delete('q')
              setSearchParams(next, { replace: true })
            }}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="lg:max-w-sm"
          />
          <Select
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            options={[
              { value: '', label: 'All categories' },
              ...categories.map((category) => ({ value: category.id, label: category.name })),
            ]}
            containerClassName="lg:w-52"
          />
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            options={[
              { value: 'active', label: 'Active only' },
              { value: 'inactive', label: 'Inactive only' },
              { value: 'all', label: 'All statuses' },
            ]}
            containerClassName="lg:w-40"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">
            {filtered.length} of {products.length} products
          </span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading catalogue…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Package}
            title={products.length === 0 ? 'Your catalogue is empty' : 'No products match'}
            description={
              products.length === 0
                ? 'Add your first product to start selling and purchasing.'
                : 'Try a different search term or clear the filters.'
            }
            action={
              canManage && products.length === 0 ? (
                <Button
                  onClick={() => {
                    setEditing(null)
                    setModalOpen(true)
                  }}
                  leftIcon={<PackagePlus className="h-4 w-4" />}
                >
                  Add product
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5 text-right">Cost</th>
                  <th className="px-4 py-2.5 text-right">Price</th>
                  <th className="px-4 py-2.5 text-right">Margin</th>
                  <th className="px-4 py-2.5 text-center">VAT</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((product) => {
                  const margin = marginPercent(product.cost_price, product.selling_price)
                  return (
                    <tr key={product.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <ProductAvatar name={product.name} src={product.image_url} />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-slate-800">{product.name}</p>
                            <p className="flex items-center gap-2 truncate font-mono text-[11px] text-slate-400">
                              <span>{product.sku ?? '—'}</span>
                              <span className="text-slate-200">|</span>
                              <span>{product.barcode ?? 'no barcode'}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[12.5px] text-slate-700">
                          {product.category_id ? categoryMap.get(product.category_id)?.name ?? '—' : 'Uncategorised'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {product.brand_id ? brandMap.get(product.brand_id)?.name : 'No brand'}
                          {product.unit_id ? ` · ${unitMap.get(product.unit_id)?.short_name}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-[12.5px] text-slate-600">{currency(product.cost_price)}</td>
                      <td className="px-4 py-3 text-right text-[13px] font-semibold text-slate-900">
                        {currency(product.selling_price)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={cn(
                            'inline-flex rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold',
                            margin >= 20
                              ? 'bg-brand-50 text-brand-700'
                              : margin > 0
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700',
                          )}
                        >
                          {margin.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-[12px] text-slate-500">
                        {Number(product.vat_percent) > 0 ? `${Number(product.vat_percent)}%` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={product.is_active ? 'brand' : 'slate'}>
                          {product.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/barcode?product=${product.id}`}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                            title="Print barcode label"
                          >
                            <Printer className="h-4 w-4" />
                          </Link>
                          {canManage ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditing(product)
                                  setModalOpen(true)
                                }}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                title="Edit product"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleActive.mutate(product)}
                                className={cn(
                                  'rounded-lg p-1.5 transition hover:bg-slate-100',
                                  product.is_active ? 'text-slate-400 hover:text-rose-600' : 'text-emerald-600',
                                )}
                                title={product.is_active ? 'Deactivate' : 'Activate'}
                              >
                                <Power className="h-4 w-4" />
                              </button>
                            </>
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

        {filtered.length > PAGE_SIZE ? (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
            <p className="text-[12px] text-slate-500">
              Page {currentPage} of {pageCount}
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="secondary"
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={currentPage === pageCount}
                onClick={() => setPage(currentPage + 1)}
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <p className="mt-4 text-center text-[11.5px] text-slate-400">
        Logged in as {profile?.full_name} · {roleMeta(role).label} · catalogue writes are audited
      </p>

      <ProductModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        product={editing}
        categories={categories}
        brands={brands}
        units={units}
      />
    </div>
  )
}
