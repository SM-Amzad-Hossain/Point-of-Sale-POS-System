import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Barcode as BarcodeIcon, CheckSquare, Printer, RefreshCw, Search, Square, Wand2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Barcode from 'react-barcode'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { ProductAvatar } from '../components/catalog/ProductAvatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { barcodeFormat, generateEan13 } from '../lib/barcode'
import { canWrite } from '../lib/permissions'
import { logActivity, supabase } from '../lib/supabase'
import type { Product, ProductCategory } from '../lib/types'
import { cn, marginPercent } from '../lib/utils'

type LabelSize = 'small' | 'medium' | 'large'

const labelSizes: Record<LabelSize, { label: string; width: string; hint: string }> = {
  small: { label: '38 × 25 mm', width: '38mm', hint: 'Jewellery / small items' },
  medium: { label: '50 × 30 mm', width: '50mm', hint: 'Standard shelf label' },
  large: { label: '60 × 40 mm', width: '60mm', hint: 'Large cartons' },
}

const columnsBySize: Record<LabelSize, number> = { small: 4, medium: 3, large: 2 }

export function BarcodeStudio() {
  const { role } = useAuth()
  const { settings, currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'catalog')
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [size, setSize] = useState<LabelSize>('medium')
  const [columns, setColumns] = useState(3)
  const [copies, setCopies] = useState(1)
  const [showName, setShowName] = useState(true)
  const [showPrice, setShowPrice] = useState(true)
  const [showSku, setShowSku] = useState(true)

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
      const { data, error } = await supabase.from('product_categories').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as ProductCategory[]
    },
  })

  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories])

  useEffect(() => {
    const preset = searchParams.get('product')
    if (preset) setSelected(new Set([preset]))
  }, [searchParams])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products.filter(
      (product) =>
        !term ||
        product.name.toLowerCase().includes(term) ||
        (product.sku ?? '').toLowerCase().includes(term) ||
        (product.barcode ?? '').includes(term),
    )
  }, [products, search])

  const selectedProducts = useMemo(
    () => products.filter((product) => selected.has(product.id)),
    [products, selected],
  )
  const missingBarcode = products.filter((product) => !product.barcode)

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectAllFiltered = () => setSelected(new Set(filtered.map((product) => product.id)))

  const assignBarcodes = useMutation({
    mutationFn: async () => {
      const targets = missingBarcode
      if (targets.length === 0) throw new Error('Every product already has a barcode')
      let assigned = 0
      for (const product of targets) {
        let code = generateEan13()
        let attempt = 0
        while (attempt < 4) {
          const { error } = await supabase.from('products').update({ barcode: code }).eq('id', product.id)
          if (!error) {
            assigned += 1
            break
          }
          if (error.message.includes('duplicate key')) {
            code = generateEan13()
            attempt += 1
            continue
          }
          throw new Error(error.message)
        }
      }
      await logActivity('product.barcodes_generated', 'product', null, { count: assigned })
      return assigned
    },
    onSuccess: async (count) => {
      toast.success(`Generated ${count} barcode${count === 1 ? '' : 's'}`)
      await queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const copiesFor = (product: Product) => Math.max(1, Math.min(10, copies))

  const labels = selectedProducts.flatMap((product) =>
    Array.from({ length: copiesFor(product) }, (_, index) => ({ product, key: `${product.id}-${index}` })),
  )

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title="Barcode studio"
          description="Generate, assign and print shelf labels. Every code is a valid EAN-13 with a check digit."
          actions={
            <>
              {canManage && missingBarcode.length > 0 ? (
                <Button
                  variant="secondary"
                  loading={assignBarcodes.isPending}
                  onClick={() => assignBarcodes.mutate()}
                  leftIcon={<Wand2 className="h-4 w-4" />}
                >
                  Generate {missingBarcode.length} missing
                </Button>
              ) : null}
              <Button
                onClick={() => window.print()}
                disabled={selectedProducts.length === 0}
                leftIcon={<Printer className="h-4 w-4" />}
              >
                Print {labels.length} label{labels.length === 1 ? '' : 's'}
              </Button>
            </>
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <Card className="no-print h-fit">
          <CardHeader>
            <div>
              <CardTitle>Select products</CardTitle>
              <CardDescription>{selected.size} selected of {products.length}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-3">
            <Input
              placeholder="Search products…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={selectAllFiltered} leftIcon={<CheckSquare className="h-3.5 w-3.5" />}>
                Select all
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())} leftIcon={<Square className="h-3.5 w-3.5" />}>
                Clear
              </Button>
            </div>

            <div className="-mx-1 max-h-[420px] space-y-0.5 overflow-y-auto pr-1">
              {isLoading ? (
                <p className="py-8 text-center text-[13px] text-slate-500">Loading products…</p>
              ) : filtered.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-slate-500">No products match.</p>
              ) : (
                filtered.map((product) => {
                  const isSelected = selected.has(product.id)
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => toggle(product.id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition',
                        isSelected ? 'bg-brand-50 ring-1 ring-inset ring-brand-200' : 'hover:bg-slate-50',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                          isSelected ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white',
                        )}
                      >
                        {isSelected ? <CheckSquare className="h-3 w-3" /> : null}
                      </span>
                      <ProductAvatar name={product.name} src={product.image_url} className="h-8 w-8 rounded-lg text-[11px]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium text-slate-800">{product.name}</span>
                        <span className="block truncate font-mono text-[10.5px] text-slate-400">
                          {product.barcode ?? 'no barcode'}
                        </span>
                      </span>
                      {!product.barcode ? <Badge tone="amber">No code</Badge> : null}
                    </button>
                  )
                })
              )}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="no-print">
            <CardHeader>
              <div>
                <CardTitle>Label setup</CardTitle>
                <CardDescription>Choose a size, columns and what prints on each label.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 pt-3 sm:grid-cols-2 lg:grid-cols-4">
              <Select
                label="Label size"
                value={size}
                onChange={(event) => {
                  const next = event.target.value as LabelSize
                  setSize(next)
                  setColumns(columnsBySize[next])
                }}
                options={Object.entries(labelSizes).map(([key, value]) => ({
                  value: key,
                  label: `${value.label} · ${value.hint}`,
                }))}
              />
              <Select
                label="Columns"
                value={String(columns)}
                onChange={(event) => setColumns(Number(event.target.value))}
                options={[2, 3, 4].map((count) => ({ value: String(count), label: `${count} per row` }))}
              />
              <Input
                label="Copies each"
                type="number"
                min={1}
                max={10}
                value={copies}
                onChange={(event) => setCopies(Number(event.target.value) || 1)}
              />
              <div className="flex flex-col gap-2 pt-1">
                {[
                  { label: 'Product name', value: showName, set: setShowName },
                  { label: 'Price', value: showPrice, set: setShowPrice },
                  { label: 'SKU', value: showSku, set: setShowSku },
                ].map((option) => (
                  <label key={option.label} className="flex items-center gap-2 text-[12.5px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={option.value}
                      onChange={(event) => option.set(event.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="print-area">
            <CardHeader className="no-print">
              <div>
                <CardTitle>Preview</CardTitle>
                <CardDescription>Matches the printed sheet on A4 with 10 mm margins.</CardDescription>
              </div>
              <Badge tone={selectedProducts.length > 0 ? 'brand' : 'slate'}>{labels.length} labels</Badge>
            </CardHeader>
            <CardContent className="pt-4">
              {selectedProducts.length === 0 ? (
                <EmptyState
                  icon={BarcodeIcon}
                  title="No products selected"
                  description="Pick products on the left to build a printable label sheet."
                />
              ) : (
                <div
                  className="print-grid mx-auto grid gap-2"
                  style={{
                    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                    maxWidth: size === 'small' ? '190mm' : '180mm',
                  }}
                >
                  {labels.map((entry) => (
                    <LabelCard
                      key={entry.key}
                      product={entry.product}
                      categoryName={
                        entry.product.category_id ? categoryMap.get(entry.product.category_id)?.name ?? '' : ''
                      }
                      symbol={settings?.currency_symbol ?? '৳'}
                      currency={currency}
                      showName={showName}
                      showPrice={showPrice}
                      showSku={showSku}
                      width={labelSizes[size].width}
                      size={size}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function LabelCard({
  product,
  symbol,
  currency,
  showName,
  showPrice,
  showSku,
  width,
  size,
  categoryName,
}: {
  product: Product
  symbol: string
  currency: (value: number, options?: { compact?: boolean; decimals?: boolean }) => string
  showName: boolean
  showPrice: boolean
  showSku: boolean
  width: string
  size: LabelSize
  categoryName: string
}) {
  const code = product.barcode ?? ''
  const validCode = code.length >= 6
  const margin = marginPercent(product.cost_price, product.selling_price)

  return (
    <div
      className="print-label flex flex-col justify-between gap-1 overflow-hidden rounded-lg border border-dashed border-slate-200 bg-white px-2 py-1.5"
      style={{ width: '100%', maxWidth: width, minHeight: size === 'small' ? '68px' : size === 'medium' ? '84px' : '104px' }}
    >
      {showName ? (
        <p className="line-clamp-2 text-[10px] font-semibold leading-tight text-slate-900">{product.name}</p>
      ) : null}
      <div className="flex min-h-[26px] items-center justify-center">
        {validCode ? (
          <Barcode
            value={code}
            format={barcodeFormat(code)}
            width={size === 'small' ? 0.9 : 1.1}
            height={size === 'small' ? 24 : size === 'medium' ? 30 : 38}
            fontSize={8}
            margin={0}
            displayValue
            background="#ffffff"
            lineColor="#0f172a"
          />
        ) : (
          <span className="text-[9px] font-semibold text-amber-600">No barcode assigned</span>
        )}
      </div>
      <div className="flex items-end justify-between gap-1">
        {showSku ? (
          <span className="truncate font-mono text-[8.5px] text-slate-400">{product.sku ?? ''}</span>
        ) : (
          <span className="truncate text-[8.5px] text-slate-400">{categoryName}</span>
        )}
        {showPrice ? (
          <span className="whitespace-nowrap text-[10px] font-bold text-slate-900">
            {symbol} {Number(product.selling_price).toFixed(0)}
          </span>
        ) : null}
      </div>
      <span className="print:hidden sr-only">{currency(product.selling_price)} · {margin.toFixed(0)}% margin</span>
    </div>
  )
}
