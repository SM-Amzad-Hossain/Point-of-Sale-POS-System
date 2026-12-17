import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { HandCoins, Mail, Pencil, Phone, Plus, Power, Search, Truck, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { Avatar } from '../components/ui/Avatar'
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
import { useSettings } from '../context/SettingsProvider'
import { canWrite } from '../lib/permissions'
import { logActivity, supabase } from '../lib/supabase'
import type { Supplier } from '../lib/types'
import { cn, toNumber } from '../lib/utils'

interface SupplierForm {
  name: string
  contact_person: string
  phone: string
  email: string
  address: string
  opening_balance: string
  notes: string
  is_active: boolean
}

const emptyForm: SupplierForm = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  opening_balance: '0',
  notes: '',
  is_active: true,
}

export function Suppliers() {
  const { role } = useAuth()
  const { currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'suppliers')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('active')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [form, setForm] = useState<SupplierForm>(emptyForm)

  const { data: suppliers = [], isLoading } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('suppliers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Supplier[]
    },
  })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return suppliers.filter((supplier) => {
      const matchesTerm =
        !term ||
        supplier.name.toLowerCase().includes(term) ||
        (supplier.code ?? '').toLowerCase().includes(term) ||
        (supplier.contact_person ?? '').toLowerCase().includes(term) ||
        (supplier.phone ?? '').includes(term)
      const matchesStatus =
        statusFilter === 'all' || (statusFilter === 'active' ? supplier.is_active : !supplier.is_active)
      return matchesTerm && matchesStatus
    })
  }, [suppliers, search, statusFilter])

  const payable = suppliers.reduce((total, supplier) => total + Number(supplier.opening_balance), 0)
  const withDue = suppliers.filter((supplier) => Number(supplier.opening_balance) > 0).length

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setModalOpen(true)
  }

  const openEdit = (supplier: Supplier) => {
    setEditing(supplier)
    setForm({
      name: supplier.name,
      contact_person: supplier.contact_person ?? '',
      phone: supplier.phone ?? '',
      email: supplier.email ?? '',
      address: supplier.address ?? '',
      opening_balance: String(supplier.opening_balance),
      notes: supplier.notes ?? '',
      is_active: supplier.is_active,
    })
    setModalOpen(true)
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error('Supplier name is required')
      const payload = {
        name: form.name.trim(),
        contact_person: form.contact_person.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        opening_balance: toNumber(form.opening_balance),
        notes: form.notes.trim() || null,
        is_active: form.is_active,
      }
      if (editing) {
        const { error } = await supabase.from('suppliers').update(payload).eq('id', editing.id)
        if (error) throw new Error(error.message)
        await logActivity('supplier.updated', 'supplier', editing.id, { name: payload.name })
      } else {
        const { data, error } = await supabase.from('suppliers').insert(payload).select('id, code').single()
        if (error) throw new Error(error.message)
        await logActivity('supplier.created', 'supplier', data?.id ?? null, { name: payload.name, code: data?.code })
      }
    },
    onSuccess: async () => {
      toast.success(editing ? 'Supplier updated' : 'Supplier added')
      setModalOpen(false)
      setEditing(null)
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggleActive = useMutation({
    mutationFn: async (supplier: Supplier) => {
      const { error } = await supabase
        .from('suppliers')
        .update({ is_active: !supplier.is_active })
        .eq('id', supplier.id)
      if (error) throw new Error(error.message)
      await logActivity('supplier.updated', 'supplier', supplier.id, { is_active: !supplier.is_active })
    },
    onSuccess: async () => {
      toast.success('Supplier status updated')
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const stats = [
    { label: 'Suppliers', value: String(suppliers.length), hint: `${suppliers.filter((s) => s.is_active).length} active`, icon: Truck },
    { label: 'Accounts with dues', value: String(withDue), hint: 'Require payment in Phase 3', icon: HandCoins },
    { label: 'Opening payable', value: currency(payable, { compact: true }), hint: 'Brought forward balance', icon: UserRound },
  ]

  return (
    <div>
      <PageHeader
        title="Suppliers"
        description="Vendor directory with opening payables. Purchase vouchers, dues and advances land in Phase 3."
        actions={
          canManage ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              New supplier
            </Button>
          ) : null
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <p className="mt-1 text-[23px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">{stat.hint}</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search name, code, contact or phone"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="sm:max-w-sm"
          />
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={[
              { value: 'active', label: 'Active only' },
              { value: 'inactive', label: 'Inactive only' },
              { value: 'all', label: 'All statuses' },
            ]}
            containerClassName="sm:w-40"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">
            {filtered.length} of {suppliers.length}
          </span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading suppliers…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Truck}
            title={suppliers.length === 0 ? 'No suppliers yet' : 'No suppliers match'}
            description={
              suppliers.length === 0
                ? 'Add the vendors you buy from to start raising purchase vouchers.'
                : 'Try a different search or filter.'
            }
            action={canManage && suppliers.length === 0 ? <Button onClick={openCreate}>Add supplier</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5">Contact</th>
                  <th className="px-4 py-2.5">Phone</th>
                  <th className="px-4 py-2.5 text-right">Opening payable</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((supplier) => (
                  <tr key={supplier.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={supplier.name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-slate-800">{supplier.name}</p>
                          <p className="font-mono text-[10.5px] uppercase text-slate-400">{supplier.code ?? '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-slate-600">{supplier.contact_person ?? '—'}</td>
                    <td className="px-4 py-3">
                      <p className="flex items-center gap-1.5 text-[12px] text-slate-600">
                        <Phone className="h-3 w-3 text-slate-400" /> {supplier.phone ?? '—'}
                      </p>
                      <p className="flex items-center gap-1.5 text-[11.5px] text-slate-400">
                        <Mail className="h-3 w-3" /> {supplier.email ?? 'No email'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={cn(
                          'text-[12.5px] font-semibold',
                          Number(supplier.opening_balance) > 0 ? 'text-amber-600' : 'text-slate-400',
                        )}
                      >
                        {currency(supplier.opening_balance, { decimals: false })}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={supplier.is_active ? 'brand' : 'slate'}>
                        {supplier.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {canManage ? (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(supplier)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="Edit supplier"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleActive.mutate(supplier)}
                            className={cn(
                              'rounded-lg p-1.5 transition hover:bg-slate-100',
                              supplier.is_active ? 'text-slate-400 hover:text-rose-600' : 'text-emerald-600',
                            )}
                            title={supplier.is_active ? 'Deactivate' : 'Activate'}
                          >
                            <Power className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="block text-right text-[11.5px] text-slate-400">Read-only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editing ? 'Edit supplier' : 'New supplier'}
        description="Opening payables feed the supplier ledger and due reports."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              {editing ? 'Save supplier' : 'Create supplier'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Supplier name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="Fresh Foods Distribution"
            className="sm:col-span-2"
            autoFocus
          />
          <Input
            label="Contact person"
            value={form.contact_person}
            onChange={(event) => setForm({ ...form, contact_person: event.target.value })}
            placeholder="Imran Hossain"
          />
          <Input
            label="Phone"
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
            placeholder="01811-000000"
            leftIcon={<Phone className="h-4 w-4" />}
          />
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="sales@supplier.com"
            leftIcon={<Mail className="h-4 w-4" />}
          />
          <Input
            label="Opening payable"
            type="number"
            step="0.01"
            value={form.opening_balance}
            onChange={(event) => setForm({ ...form, opening_balance: event.target.value })}
            hint="Amount already owed to this supplier"
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Address"
              rows={2}
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <Textarea
              label="Notes"
              rows={2}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              placeholder="Payment terms, delivery days…"
            />
          </div>
          <div className="sm:col-span-2">
            <Switch
              checked={form.is_active}
              onChange={(value) => setForm({ ...form, is_active: value })}
              label="Active supplier"
              description="Inactive suppliers cannot be selected on new purchase orders."
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
