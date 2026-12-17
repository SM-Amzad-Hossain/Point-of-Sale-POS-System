import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Mail, Pencil, Phone, Plus, Power, Search, UserRound, Users } from 'lucide-react'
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
import type { Customer, CustomerType } from '../lib/types'
import { cn, toNumber } from '../lib/utils'

interface CustomerForm {
  name: string
  phone: string
  email: string
  address: string
  customer_type: CustomerType
  credit_limit: string
  opening_balance: string
  notes: string
  is_active: boolean
}

const emptyForm: CustomerForm = {
  name: '',
  phone: '',
  email: '',
  address: '',
  customer_type: 'retail',
  credit_limit: '0',
  opening_balance: '0',
  notes: '',
  is_active: true,
}

export function Customers() {
  const { role } = useAuth()
  const { currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'customers')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('active')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [form, setForm] = useState<CustomerForm>(emptyForm)

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('customers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Customer[]
    },
  })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return customers.filter((customer) => {
      const matchesTerm =
        !term ||
        customer.name.toLowerCase().includes(term) ||
        (customer.code ?? '').toLowerCase().includes(term) ||
        (customer.phone ?? '').includes(term) ||
        (customer.email ?? '').toLowerCase().includes(term)
      const matchesType = !typeFilter || customer.customer_type === typeFilter
      const matchesStatus =
        statusFilter === 'all' || (statusFilter === 'active' ? customer.is_active : !customer.is_active)
      return matchesTerm && matchesType && matchesStatus
    })
  }, [customers, search, typeFilter, statusFilter])

  const totalDue = customers.reduce((total, customer) => total + Number(customer.opening_balance), 0)
  const wholesale = customers.filter((customer) => customer.customer_type === 'wholesale').length
  const active = customers.filter((customer) => customer.is_active).length

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setModalOpen(true)
  }

  const openEdit = (customer: Customer) => {
    setEditing(customer)
    setForm({
      name: customer.name,
      phone: customer.phone ?? '',
      email: customer.email ?? '',
      address: customer.address ?? '',
      customer_type: customer.customer_type,
      credit_limit: String(customer.credit_limit),
      opening_balance: String(customer.opening_balance),
      notes: customer.notes ?? '',
      is_active: customer.is_active,
    })
    setModalOpen(true)
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error('Customer name is required')
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        customer_type: form.customer_type,
        credit_limit: toNumber(form.credit_limit),
        opening_balance: toNumber(form.opening_balance),
        notes: form.notes.trim() || null,
        is_active: form.is_active,
      }
      if (editing) {
        const { error } = await supabase.from('customers').update(payload).eq('id', editing.id)
        if (error) throw new Error(error.message)
        await logActivity('customer.updated', 'customer', editing.id, { name: payload.name })
      } else {
        const { data, error } = await supabase.from('customers').insert(payload).select('id, code').single()
        if (error) throw new Error(error.message)
        await logActivity('customer.created', 'customer', data?.id ?? null, { name: payload.name, code: data?.code })
      }
    },
    onSuccess: async () => {
      toast.success(editing ? 'Customer updated' : 'Customer added')
      setModalOpen(false)
      setEditing(null)
      await queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggleActive = useMutation({
    mutationFn: async (customer: Customer) => {
      const { error } = await supabase
        .from('customers')
        .update({ is_active: !customer.is_active })
        .eq('id', customer.id)
      if (error) throw new Error(error.message)
      await logActivity('customer.updated', 'customer', customer.id, { is_active: !customer.is_active })
    },
    onSuccess: async () => {
      toast.success('Customer status updated')
      await queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const stats = [
    { label: 'Customers', value: String(customers.length), hint: `${active} active`, icon: Users },
    { label: 'Wholesale accounts', value: String(wholesale), hint: `${customers.length - wholesale} retail`, icon: Building2 },
    { label: 'Opening receivable', value: currency(totalDue, { compact: true }), hint: 'Brought forward balance', icon: UserRound },
    {
      label: 'Credit exposure',
      value: currency(customers.reduce((total, customer) => total + Number(customer.credit_limit), 0), { compact: true }),
      hint: 'Sum of approved limits',
      icon: Users,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Profiles, credit limits and opening dues. Phase 4 will run invoices, advance payments and collections against these records."
        actions={
          canManage ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              New customer
            </Button>
          ) : null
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
            placeholder="Search name, code, phone or email"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="lg:max-w-sm"
          />
          <Select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            options={[
              { value: '', label: 'All types' },
              { value: 'retail', label: 'Retail' },
              { value: 'wholesale', label: 'Wholesale' },
            ]}
            containerClassName="lg:w-40"
          />
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={[
              { value: 'active', label: 'Active only' },
              { value: 'inactive', label: 'Inactive only' },
              { value: 'all', label: 'All statuses' },
            ]}
            containerClassName="lg:w-40"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">
            {filtered.length} of {customers.length}
          </span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading customers…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={customers.length === 0 ? 'No customers yet' : 'No customers match'}
            description={
              customers.length === 0
                ? 'Add walk-in and account customers to start invoicing.'
                : 'Try a different search or filter.'
            }
            action={canManage && customers.length === 0 ? <Button onClick={openCreate}>Add customer</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Contact</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Credit limit</th>
                  <th className="px-4 py-2.5 text-right">Opening due</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((customer) => (
                  <tr key={customer.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={customer.name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-slate-800">{customer.name}</p>
                          <p className="font-mono text-[10.5px] uppercase text-slate-400">{customer.code ?? '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="flex items-center gap-1.5 text-[12px] text-slate-600">
                        <Phone className="h-3 w-3 text-slate-400" /> {customer.phone ?? '—'}
                      </p>
                      <p className="flex items-center gap-1.5 text-[11.5px] text-slate-400">
                        <Mail className="h-3 w-3" /> {customer.email ?? 'No email'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={customer.customer_type === 'wholesale' ? 'indigo' : 'slate'}>
                        {customer.customer_type === 'wholesale' ? 'Wholesale' : 'Retail'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right text-[12.5px] text-slate-600">
                      {currency(customer.credit_limit, { decimals: false })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={cn(
                          'text-[12.5px] font-semibold',
                          Number(customer.opening_balance) > 0 ? 'text-rose-600' : 'text-slate-400',
                        )}
                      >
                        {currency(customer.opening_balance, { decimals: false })}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={customer.is_active ? 'brand' : 'slate'}>
                        {customer.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {canManage ? (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(customer)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="Edit customer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleActive.mutate(customer)}
                            className={cn(
                              'rounded-lg p-1.5 transition hover:bg-slate-100',
                              customer.is_active ? 'text-slate-400 hover:text-rose-600' : 'text-emerald-600',
                            )}
                            title={customer.is_active ? 'Deactivate' : 'Activate'}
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
        title={editing ? 'Edit customer' : 'New customer'}
        description="Credit limits and opening dues carry into sales invoices in Phase 4."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              {editing ? 'Save customer' : 'Create customer'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Customer name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="Rahim Uddin"
            className="sm:col-span-2"
            autoFocus
          />
          <Input
            label="Phone"
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
            placeholder="01711-000000"
            leftIcon={<Phone className="h-4 w-4" />}
          />
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="name@example.com"
            leftIcon={<Mail className="h-4 w-4" />}
          />
          <Select
            label="Customer type"
            value={form.customer_type}
            onChange={(event) => setForm({ ...form, customer_type: event.target.value as CustomerType })}
            options={[
              { value: 'retail', label: 'Retail' },
              { value: 'wholesale', label: 'Wholesale' },
            ]}
          />
          <Input
            label="Credit limit"
            type="number"
            min={0}
            step="0.01"
            value={form.credit_limit}
            onChange={(event) => setForm({ ...form, credit_limit: event.target.value })}
            hint="Zero means cash only"
          />
          <Input
            label="Opening due"
            type="number"
            step="0.01"
            value={form.opening_balance}
            onChange={(event) => setForm({ ...form, opening_balance: event.target.value })}
            hint="Brought forward from before this system"
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Address"
              rows={2}
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              placeholder="Street, area, city"
            />
          </div>
          <div className="sm:col-span-2">
            <Textarea
              label="Notes"
              rows={2}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              placeholder="Delivery preferences, credit terms…"
            />
          </div>
          <div className="sm:col-span-2">
            <Switch
              checked={form.is_active}
              onChange={(value) => setForm({ ...form, is_active: value })}
              label="Active customer"
              description="Inactive customers cannot be selected on new invoices."
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
