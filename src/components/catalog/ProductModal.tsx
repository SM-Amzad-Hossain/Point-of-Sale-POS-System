import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Barcode, ImagePlus, Loader2, Package, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../../context/AuthProvider'
import { useSettings } from '../../context/SettingsProvider'
import { barcodeFormat, generateEan13, isValidEan13 } from '../../lib/barcode'
import { logActivity, supabase } from '../../lib/supabase'
import type { Brand, Product, ProductCategory, Unit } from '../../lib/types'
import { cn, marginPercent, toNumber } from '../../lib/utils'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'
import { Switch } from '../ui/Switch'
import { Textarea } from '../ui/Textarea'
import { ProductAvatar } from './ProductAvatar'

interface FormState {
  name: string
  sku: string
  barcode: string
  category_id: string
  brand_id: string
  unit_id: string
  cost_price: string
  selling_price: string
  wholesale_price: string
  vat_percent: string
  reorder_level: string
  description: string
  image_url: string
  is_active: boolean
}

const emptyForm = (vatDefault: number): FormState => ({
  name: '',
  sku: '',
  barcode: '',
  category_id: '',
  brand_id: '',
  unit_id: '',
  cost_price: '',
  selling_price: '',
  wholesale_price: '',
  vat_percent: String(vatDefault),
  reorder_level: '5',
  description: '',
  image_url: '',
  is_active: true,
})

const fromProduct = (product: Product): FormState => ({
  name: product.name,
  sku: product.sku ?? '',
  barcode: product.barcode ?? '',
  category_id: product.category_id ?? '',
  brand_id: product.brand_id ?? '',
  unit_id: product.unit_id ?? '',
  cost_price: String(product.cost_price ?? 0),
  selling_price: String(product.selling_price ?? 0),
  wholesale_price: product.wholesale_price == null ? '' : String(product.wholesale_price),
  vat_percent: String(product.vat_percent ?? 0),
  reorder_level: String(product.reorder_level ?? 0),
  description: product.description ?? '',
  image_url: product.image_url ?? '',
  is_active: product.is_active,
})

export function ProductModal({
  open,
  onClose,
  product,
  categories,
  brands,
  units,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  product: Product | null
  categories: ProductCategory[]
  brands: Brand[]
  units: Unit[]
  onSaved?: () => void
}) {
  const queryClient = useQueryClient()
  const { profile } = useAuth()
  const { settings } = useSettings()
  const [form, setForm] = useState<FormState>(emptyForm(settings?.vat_percent ?? 5))
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setForm(product ? fromProduct(product) : emptyForm(settings?.vat_percent ?? 5))
  }, [open, product, settings?.vat_percent])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const cost = toNumber(form.cost_price)
  const price = toNumber(form.selling_price)
  const margin = marginPercent(cost, price)
  const profit = price - cost

  const uploadImage = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image must be smaller than 2 MB')
      return
    }
    setUploading(true)
    try {
      const extension = file.name.split('.').pop() ?? 'png'
      const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extension}`
      const { error } = await supabase.storage.from('media').upload(path, file, { upsert: true })
      if (error) throw error
      const { data } = supabase.storage.from('media').getPublicUrl(path)
      set('image_url', data.publicUrl)
      toast.success('Image uploaded')
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error('Product name is required')
      if (price <= 0) throw new Error('Selling price must be greater than zero')
      if (toNumber(form.vat_percent) > 100) throw new Error('VAT cannot exceed 100%')
      const barcode = form.barcode.trim()
      if (barcode && !/^\d{13}$/.test(barcode)) throw new Error('Barcode must be 13 digits (EAN-13)')
      if (barcode && !isValidEan13(barcode)) throw new Error('Barcode check digit is invalid — use Generate to create a valid EAN-13')

      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim() || null,
        barcode: barcode || null,
        category_id: form.category_id || null,
        brand_id: form.brand_id || null,
        unit_id: form.unit_id || null,
        cost_price: cost,
        selling_price: price,
        wholesale_price: form.wholesale_price ? toNumber(form.wholesale_price) : null,
        vat_percent: toNumber(form.vat_percent),
        reorder_level: toNumber(form.reorder_level),
        description: form.description.trim() || null,
        image_url: form.image_url || null,
        is_active: form.is_active,
      }

      if (product) {
        const { error } = await supabase.from('products').update(payload).eq('id', product.id)
        if (error) throw new Error(friendlyError(error.message))
        await logActivity('product.updated', 'product', product.id, { name: payload.name, by: profile?.email })
      } else {
        const { data, error } = await supabase.from('products').insert(payload).select('id').single()
        if (error) throw new Error(friendlyError(error.message))
        await logActivity('product.created', 'product', data?.id ?? null, { name: payload.name, by: profile?.email })
      }
    },
    onSuccess: async () => {
      toast.success(product ? 'Product updated' : 'Product added')
      await queryClient.invalidateQueries({ queryKey: ['products'] })
      onSaved?.()
      onClose()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={product ? 'Edit product' : 'New product'}
      description="Cost, price and VAT feed the POS, purchases and every report."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate()}>
            {product ? 'Save product' : 'Create product'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          <ProductAvatar name={form.name || 'P'} src={form.image_url} className="h-16 w-16 rounded-2xl text-lg" />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={uploading}
                onClick={() => fileRef.current?.click()}
                leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
              >
                Upload image
              </Button>
              {form.image_url ? (
                <button
                  type="button"
                  onClick={() => set('image_url', '')}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              ) : null}
            </div>
            <p className="text-[11.5px] text-slate-400">Square JPG or PNG up to 2 MB</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void uploadImage(file)
                event.target.value = ''
              }}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Product name"
            value={form.name}
            onChange={(event) => set('name', event.target.value)}
            placeholder="Miniket Rice 5kg"
            className="sm:col-span-2"
            autoFocus
          />
          <Input
            label="SKU"
            value={form.sku}
            onChange={(event) => set('sku', event.target.value.toUpperCase())}
            placeholder="Auto-generated"
            hint="Leave blank to auto-number"
          />
          <Input
            label="Barcode (EAN-13)"
            value={form.barcode}
            onChange={(event) => set('barcode', event.target.value.replace(/\D/g, '').slice(0, 13))}
            placeholder="2000000000015"
            leftIcon={<Barcode className="h-4 w-4" />}
            rightSlot={
              <button
                type="button"
                onClick={() => set('barcode', generateEan13())}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50"
                title="Generate a valid internal EAN-13"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Generate
              </button>
            }
            hint={form.barcode ? `Format: ${barcodeFormat(form.barcode)}` : 'Scan or generate an internal code'}
          />
          <Select
            label="Category"
            value={form.category_id}
            onChange={(event) => set('category_id', event.target.value)}
            placeholder="Uncategorised"
            options={categories.map((category) => ({ value: category.id, label: category.name }))}
          />
          <Select
            label="Brand"
            value={form.brand_id}
            onChange={(event) => set('brand_id', event.target.value)}
            placeholder="No brand"
            options={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
          />
          <Select
            label="Unit of measure"
            value={form.unit_id}
            onChange={(event) => set('unit_id', event.target.value)}
            placeholder="Select unit"
            options={units.map((unit) => ({ value: unit.id, label: `${unit.name} (${unit.short_name})` }))}
          />
          <Input
            label="Reorder level"
            type="number"
            min={0}
            step="0.01"
            value={form.reorder_level}
            onChange={(event) => set('reorder_level', event.target.value)}
            hint="Low-stock alert threshold"
          />
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
          <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
            <Package className="h-3.5 w-3.5" /> Pricing
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Cost price"
              type="number"
              min={0}
              step="0.01"
              value={form.cost_price}
              onChange={(event) => set('cost_price', event.target.value)}
              placeholder="0.00"
            />
            <Input
              label="Selling price"
              type="number"
              min={0}
              step="0.01"
              value={form.selling_price}
              onChange={(event) => set('selling_price', event.target.value)}
              placeholder="0.00"
            />
            <Input
              label="Wholesale price"
              type="number"
              min={0}
              step="0.01"
              value={form.wholesale_price}
              onChange={(event) => set('wholesale_price', event.target.value)}
              placeholder="Optional"
            />
            <Input
              label="VAT %"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={form.vat_percent}
              onChange={(event) => set('vat_percent', event.target.value)}
            />
            <div className="sm:col-span-2">
              <p className="mb-1.5 block text-[13px] font-semibold text-slate-700">Margin preview</p>
              <div className="flex h-10 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 text-[13px]">
                <span className={cn('font-semibold', margin >= 20 ? 'text-brand-700' : margin > 0 ? 'text-amber-600' : 'text-rose-600')}>
                  {margin.toFixed(1)}% margin
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-slate-600">
                  {settings?.currency_symbol ?? '৳'} {profit.toFixed(2)} profit / unit
                </span>
              </div>
            </div>
          </div>
        </div>

        <Textarea
          label="Description"
          rows={2}
          value={form.description}
          onChange={(event) => set('description', event.target.value)}
          placeholder="Optional internal notes"
        />

        <Switch
          checked={form.is_active}
          onChange={(value) => set('is_active', value)}
          label="Active product"
          description="Inactive products stay in history but cannot be sold or purchased."
        />
      </div>
    </Modal>
  )
}

function friendlyError(message: string) {
  if (message.includes('products_barcode_key')) return 'That barcode is already assigned to another product.'
  if (message.includes('products_sku_key')) return 'That SKU already exists.'
  return message
}
