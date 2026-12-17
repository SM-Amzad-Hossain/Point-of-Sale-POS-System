import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderTree, Layers, Pencil, Plus, Ruler, Shapes, Tag, Trash2 } from 'lucide-react'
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
import { Switch } from '../components/ui/Switch'
import { Textarea } from '../components/ui/Textarea'
import { useAuth } from '../context/AuthProvider'
import { canWrite } from '../lib/permissions'
import { logActivity, supabase } from '../lib/supabase'
import type { Brand, Product, ProductCategory, Unit } from '../lib/types'
import { cn } from '../lib/utils'

type TabKey = 'categories' | 'brands' | 'units'

const tabs: { key: TabKey; label: string; icon: typeof Tag }[] = [
  { key: 'categories', label: 'Categories', icon: FolderTree },
  { key: 'brands', label: 'Brands', icon: Shapes },
  { key: 'units', label: 'Units of measure', icon: Ruler },
]

export function Categories() {
  const { role } = useAuth()
  const canManage = canWrite(role, 'catalog')
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<TabKey>('categories')
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [brandOpen, setBrandOpen] = useState(false)
  const [unitOpen, setUnitOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<ProductCategory | null>(null)
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null)
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ type: TabKey; id: string; name: string } | null>(null)

  const [categoryForm, setCategoryForm] = useState({ name: '', parent_id: '', description: '', is_active: true })
  const [brandForm, setBrandForm] = useState({ name: '', is_active: true })
  const [unitForm, setUnitForm] = useState({ name: '', short_name: '', allow_decimal: false, is_active: true })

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

  const { data: products = [] } = useQuery({
    queryKey: ['products-lookup'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('id, category_id, brand_id, unit_id')
      if (error) throw new Error(error.message)
      return (data ?? []) as Pick<Product, 'id' | 'category_id' | 'brand_id' | 'unit_id'>[]
    },
  })

  const counts = useMemo(() => {
    const byCategory = new Map<string, number>()
    const byBrand = new Map<string, number>()
    const byUnit = new Map<string, number>()
    products.forEach((product) => {
      if (product.category_id) byCategory.set(product.category_id, (byCategory.get(product.category_id) ?? 0) + 1)
      if (product.brand_id) byBrand.set(product.brand_id, (byBrand.get(product.brand_id) ?? 0) + 1)
      if (product.unit_id) byUnit.set(product.unit_id, (byUnit.get(product.unit_id) ?? 0) + 1)
    })
    return { byCategory, byBrand, byUnit }
  }, [products])

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['product-categories'] }),
      queryClient.invalidateQueries({ queryKey: ['brands'] }),
      queryClient.invalidateQueries({ queryKey: ['units'] }),
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['products-lookup'] }),
    ])
  }

  const saveEntity = useMutation({
    mutationFn: async () => {
      if (tab === 'categories') {
        if (!categoryForm.name.trim()) throw new Error('Category name is required')
        const payload = {
          name: categoryForm.name.trim(),
          parent_id: categoryForm.parent_id || null,
          description: categoryForm.description.trim() || null,
          is_active: categoryForm.is_active,
        }
        if (editingCategory) {
          const { error } = await supabase.from('product_categories').update(payload).eq('id', editingCategory.id)
          if (error) throw new Error(friendly(error.message))
          await logActivity('category.updated', 'product_category', editingCategory.id, payload)
        } else {
          const { data, error } = await supabase.from('product_categories').insert(payload).select('id').single()
          if (error) throw new Error(friendly(error.message))
          await logActivity('category.created', 'product_category', data?.id ?? null, payload)
        }
        return 'Category'
      }

      if (tab === 'brands') {
        if (!brandForm.name.trim()) throw new Error('Brand name is required')
        const payload = { name: brandForm.name.trim(), is_active: brandForm.is_active }
        if (editingBrand) {
          const { error } = await supabase.from('brands').update(payload).eq('id', editingBrand.id)
          if (error) throw new Error(friendly(error.message))
          await logActivity('brand.updated', 'brand', editingBrand.id, payload)
        } else {
          const { data, error } = await supabase.from('brands').insert(payload).select('id').single()
          if (error) throw new Error(friendly(error.message))
          await logActivity('brand.created', 'brand', data?.id ?? null, payload)
        }
        return 'Brand'
      }

      if (!unitForm.name.trim() || !unitForm.short_name.trim()) throw new Error('Unit name and short name are required')
      const payload = {
        name: unitForm.name.trim(),
        short_name: unitForm.short_name.trim().toLowerCase(),
        allow_decimal: unitForm.allow_decimal,
        is_active: unitForm.is_active,
      }
      if (editingUnit) {
        const { error } = await supabase.from('units').update(payload).eq('id', editingUnit.id)
        if (error) throw new Error(friendly(error.message))
        await logActivity('unit.updated', 'unit', editingUnit.id, payload)
      } else {
        const { data, error } = await supabase.from('units').insert(payload).select('id').single()
        if (error) throw new Error(friendly(error.message))
        await logActivity('unit.created', 'unit', data?.id ?? null, payload)
      }
      return 'Unit'
    },
    onSuccess: async (label) => {
      toast.success(`${label} saved`)
      setCategoryOpen(false)
      setBrandOpen(false)
      setUnitOpen(false)
      setEditingCategory(null)
      setEditingBrand(null)
      setEditingUnit(null)
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const removeEntity = useMutation({
    mutationFn: async (target: { type: TabKey; id: string; name: string }) => {
      const table = target.type === 'categories' ? 'product_categories' : target.type === 'brands' ? 'brands' : 'units'
      const { error } = await supabase.from(table).delete().eq('id', target.id)
      if (error) throw new Error(friendly(error.message))
      await logActivity(`${target.type.slice(0, -1)}.deleted`, target.type === 'categories' ? 'product_category' : target.type.slice(0, -1), target.id, {
        name: target.name,
      })
    },
    onSuccess: async () => {
      toast.success('Deleted')
      setDeleteTarget(null)
      await invalidate()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const guardDelete = (type: TabKey, id: string, name: string, inUse: number) => {
    if (inUse > 0) {
      toast.error(`${name} is used by ${inUse} product${inUse === 1 ? '' : 's'} — reassign them first.`)
      return
    }
    setDeleteTarget({ type, id, name })
  }

  const openCategory = (category?: ProductCategory) => {
    setEditingCategory(category ?? null)
    setCategoryForm(
      category
        ? {
            name: category.name,
            parent_id: category.parent_id ?? '',
            description: category.description ?? '',
            is_active: category.is_active,
          }
        : { name: '', parent_id: '', description: '', is_active: true },
    )
    setCategoryOpen(true)
  }

  const totalProducts = products.length
  const activeCategories = categories.filter((category) => category.is_active).length

  return (
    <div>
      <PageHeader
        title="Categories, brands & units"
        description="The taxonomy that keeps the catalogue organised and reporting meaningful."
        actions={
          canManage ? (
            <Button
              onClick={() => (tab === 'categories' ? openCategory() : tab === 'brands' ? (setEditingBrand(null), setBrandForm({ name: '', is_active: true }), setBrandOpen(true)) : (setEditingUnit(null), setUnitForm({ name: '', short_name: '', allow_decimal: false, is_active: true }), setUnitOpen(true)))}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              New {tab === 'categories' ? 'category' : tab === 'brands' ? 'brand' : 'unit'}
            </Button>
          ) : null
        }
      />

      <div className="mb-5 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {tabs.map((entry) => {
          const count =
            entry.key === 'categories' ? categories.length : entry.key === 'brands' ? brands.length : units.length
          return (
            <button
              key={entry.key}
              type="button"
              onClick={() => setTab(entry.key)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition',
                tab === entry.key ? 'bg-ink-900 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              <entry.icon className="h-3.5 w-3.5" />
              {entry.label}
              <span
                className={cn(
                  'rounded-full px-1.5 text-[10.5px] font-bold',
                  tab === entry.key ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500',
                )}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {tab === 'categories' ? (
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-[12.5px] text-slate-500">
              {categories.length} categories · {activeCategories} active · {totalProducts} products classified
            </p>
            <Badge tone="slate">
              <Layers className="h-3 w-3" /> Phase 2
            </Badge>
          </div>
          {categories.length === 0 ? (
            <EmptyState
              icon={FolderTree}
              title="No categories yet"
              description="Group products into categories for cleaner reporting."
              action={canManage ? <Button onClick={() => openCategory()}>Add category</Button> : undefined}
            />
          ) : (
            <ul className="divide-y divide-slate-50">
              {categories.map((category) => {
                const count = counts.byCategory.get(category.id) ?? 0
                const parent = categories.find((entry) => entry.id === category.parent_id)
                return (
                  <li key={category.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50/60">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                      <FolderTree className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
                        {category.name}
                        {parent ? <span className="text-[11px] font-normal text-slate-400">in {parent.name}</span> : null}
                        {!category.is_active ? <Badge tone="slate">Inactive</Badge> : null}
                      </p>
                      <p className="truncate text-[11.5px] text-slate-500">
                        {category.description || 'No description'}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {count} product{count === 1 ? '' : 's'}
                    </span>
                    {canManage ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openCategory(category)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => guardDelete('categories', category.id, category.name, count)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === 'brands' ? (
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-[12.5px] text-slate-500">{brands.length} brands in the catalogue</p>
            <Badge tone="slate">
              <Shapes className="h-3 w-3" /> Phase 2
            </Badge>
          </div>
          {brands.length === 0 ? (
            <EmptyState icon={Shapes} title="No brands yet" description="Brands help customers find products faster." />
          ) : (
            <ul className="divide-y divide-slate-50">
              {brands.map((brand) => {
                const count = counts.byBrand.get(brand.id) ?? 0
                return (
                  <li key={brand.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50/60">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Shapes className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
                        {brand.name}
                        {!brand.is_active ? <Badge tone="slate">Inactive</Badge> : null}
                      </p>
                      <p className="text-[11.5px] text-slate-500">{count} products</p>
                    </div>
                    {canManage ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBrand(brand)
                            setBrandForm({ name: brand.name, is_active: brand.is_active })
                            setBrandOpen(true)
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => guardDelete('brands', brand.id, brand.name, count)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === 'units' ? (
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-[12.5px] text-slate-500">
              {units.length} units · decimals allowed where quantities can be fractional
            </p>
            <Badge tone="slate">
              <Ruler className="h-3 w-3" /> Phase 2
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Unit</th>
                  <th className="px-4 py-2.5">Short name</th>
                  <th className="px-4 py-2.5">Decimal quantities</th>
                  <th className="px-4 py-2.5">Products</th>
                  <th className="px-4 py-2.5">Status</th>
                  {canManage ? <th className="px-4 py-2.5 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {units.map((unit) => {
                  const count = counts.byUnit.get(unit.id) ?? 0
                  return (
                    <tr key={unit.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3 text-[13px] font-semibold text-slate-800">{unit.name}</td>
                      <td className="px-4 py-3 font-mono text-[12px] uppercase text-slate-500">{unit.short_name}</td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-600">{unit.allow_decimal ? 'Yes' : 'No'}</td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-600">{count}</td>
                      <td className="px-4 py-3">
                        <Badge tone={unit.is_active ? 'brand' : 'slate'}>{unit.is_active ? 'Active' : 'Inactive'}</Badge>
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUnit(unit)
                                setUnitForm({
                                  name: unit.name,
                                  short_name: unit.short_name,
                                  allow_decimal: unit.allow_decimal,
                                  is_active: unit.is_active,
                                })
                                setUnitOpen(true)
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              title="Edit"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => guardDelete('units', unit.id, unit.name, count)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <Modal
        open={categoryOpen}
        onClose={() => setCategoryOpen(false)}
        title={editingCategory ? 'Edit category' : 'New category'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCategoryOpen(false)}>
              Cancel
            </Button>
            <Button loading={saveEntity.isPending} onClick={() => saveEntity.mutate()}>
              Save category
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Category name"
            value={categoryForm.name}
            onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })}
            placeholder="Beverages"
          />
          <Select
            label="Parent category"
            value={categoryForm.parent_id}
            onChange={(event) => setCategoryForm({ ...categoryForm, parent_id: event.target.value })}
            placeholder="Top-level category"
            options={categories
              .filter((category) => category.id !== editingCategory?.id)
              .map((category) => ({ value: category.id, label: category.name }))}
          />
          <Textarea
            label="Description"
            rows={2}
            value={categoryForm.description}
            onChange={(event) => setCategoryForm({ ...categoryForm, description: event.target.value })}
          />
          <Switch
            checked={categoryForm.is_active}
            onChange={(value) => setCategoryForm({ ...categoryForm, is_active: value })}
            label="Active category"
            description="Inactive categories are hidden when adding new products."
          />
        </div>
      </Modal>

      <Modal
        open={brandOpen}
        onClose={() => setBrandOpen(false)}
        title={editingBrand ? 'Edit brand' : 'New brand'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBrandOpen(false)}>
              Cancel
            </Button>
            <Button loading={saveEntity.isPending} onClick={() => saveEntity.mutate()}>
              Save brand
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Brand name"
            value={brandForm.name}
            onChange={(event) => setBrandForm({ ...brandForm, name: event.target.value })}
            placeholder="Fresh Foods"
          />
          <Switch
            checked={brandForm.is_active}
            onChange={(value) => setBrandForm({ ...brandForm, is_active: value })}
            label="Active brand"
          />
        </div>
      </Modal>

      <Modal
        open={unitOpen}
        onClose={() => setUnitOpen(false)}
        title={editingUnit ? 'Edit unit' : 'New unit of measure'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setUnitOpen(false)}>
              Cancel
            </Button>
            <Button loading={saveEntity.isPending} onClick={() => saveEntity.mutate()}>
              Save unit
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Unit name"
            value={unitForm.name}
            onChange={(event) => setUnitForm({ ...unitForm, name: event.target.value })}
            placeholder="Kilogram"
          />
          <Input
            label="Short name"
            value={unitForm.short_name}
            onChange={(event) => setUnitForm({ ...unitForm, short_name: event.target.value })}
            placeholder="kg"
            hint="Printed on receipts and reports"
          />
          <Switch
            checked={unitForm.allow_decimal}
            onChange={(value) => setUnitForm({ ...unitForm, allow_decimal: value })}
            label="Allow decimal quantities"
            description="Turn on for weight and volume units such as kg or litre."
          />
          <Switch
            checked={unitForm.is_active}
            onChange={(value) => setUnitForm({ ...unitForm, is_active: value })}
            label="Active unit"
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        size="sm"
        title="Delete record"
        description="This cannot be undone."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={removeEntity.isPending}
              onClick={() => deleteTarget && removeEntity.mutate(deleteTarget)}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600">
          Delete <span className="font-semibold text-slate-900">{deleteTarget?.name}</span>?
        </p>
      </Modal>
    </div>
  )
}

function friendly(message: string) {
  if (message.includes('duplicate key')) return 'That name is already in use.'
  return message
}
