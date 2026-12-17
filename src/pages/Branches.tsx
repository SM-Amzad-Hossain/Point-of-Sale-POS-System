import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, MapPin, Pencil, Phone, Plus, Power, Trash2, Warehouse } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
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
import { logActivity, supabase } from '../lib/supabase'
import type { Branch, BranchKind } from '../lib/types'
import { branchKindLabel, cn } from '../lib/utils'

interface BranchForm {
  name: string
  code: string
  kind: BranchKind
  address: string
  phone: string
  is_main: boolean
}

const emptyForm: BranchForm = {
  name: '',
  code: '',
  kind: 'outlet',
  address: '',
  phone: '',
  is_main: false,
}

export function Branches() {
  const queryClient = useQueryClient()
  const { refresh } = useSettings()
  const { profile } = useAuth()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Branch | null>(null)
  const [form, setForm] = useState<BranchForm>(emptyForm)
  const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null)

  const { data: branches = [], isLoading } = useQuery({
    queryKey: ['branches-all'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('branches')
        .select('*')
        .order('is_main', { ascending: false })
        .order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Branch[]
    },
  })

  const openCreate = () => {
    setEditing(null)
    setForm({ ...emptyForm, is_main: branches.length === 0 })
    setModalOpen(true)
  }

  const openEdit = (branch: Branch) => {
    setEditing(branch)
    setForm({
      name: branch.name,
      code: branch.code,
      kind: branch.kind,
      address: branch.address ?? '',
      phone: branch.phone ?? '',
      is_main: branch.is_main,
    })
    setModalOpen(true)
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim() || !form.code.trim()) throw new Error('Name and code are required')

      const payload = {
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        kind: form.kind,
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        is_main: form.is_main,
      }

      if (form.is_main) {
        const otherMain = branches.find((branch) => branch.is_main && branch.id !== editing?.id)
        if (otherMain) {
          const { error } = await supabase.from('branches').update({ is_main: false }).eq('id', otherMain.id)
          if (error) throw new Error(error.message)
        }
      }

      if (editing) {
        const { error } = await supabase.from('branches').update(payload).eq('id', editing.id)
        if (error) throw new Error(error.message)
        await logActivity('branch.updated', 'branch', editing.id, { name: payload.name, by: profile?.email })
      } else {
        const { data, error } = await supabase.from('branches').insert(payload).select('id').single()
        if (error) throw new Error(error.message)
        await logActivity('branch.created', 'branch', data?.id ?? null, { name: payload.name, by: profile?.email })
      }
    },
    onSuccess: async () => {
      toast.success(editing ? 'Branch updated' : 'Branch added')
      setModalOpen(false)
      setEditing(null)
      setForm(emptyForm)
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['branches-all'] }), refresh()])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggleActive = useMutation({
    mutationFn: async (branch: Branch) => {
      if (branch.is_main && branch.is_active) throw new Error('The main branch cannot be deactivated')
      const { error } = await supabase
        .from('branches')
        .update({ is_active: !branch.is_active })
        .eq('id', branch.id)
      if (error) throw new Error(error.message)
      await logActivity('branch.updated', 'branch', branch.id, { is_active: !branch.is_active })
    },
    onSuccess: async () => {
      toast.success('Branch status updated')
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['branches-all'] }), refresh()])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (branch: Branch) => {
      if (branch.is_main) throw new Error('The main branch cannot be removed')
      const { error } = await supabase.from('branches').delete().eq('id', branch.id)
      if (error) throw new Error(error.message)
      await logActivity('branch.deleted', 'branch', branch.id, { name: branch.name })
    },
    onSuccess: async () => {
      toast.success('Branch removed')
      setDeleteTarget(null)
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['branches-all'] }), refresh()])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div>
      <PageHeader
        title="Branches"
        description="Outlets, warehouses and head office. Stock, registers and reports are scoped per branch."
        actions={
          <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
            Add branch
          </Button>
        }
      />

      {isLoading ? (
        <Card>
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading branches…</CardContent>
        </Card>
      ) : branches.length === 0 ? (
        <Card>
          <EmptyState
            icon={Building2}
            title="No branches yet"
            description="Add your first outlet or warehouse to start trading."
            action={<Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>Add branch</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch) => (
            <Card key={branch.id} className={cn('relative overflow-hidden transition hover:shadow-pop', !branch.is_active && 'opacity-75')}>
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-500 to-brand-300 opacity-0 transition group-hover:opacity-100" />
              <CardContent className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'flex h-11 w-11 items-center justify-center rounded-xl ring-1 ring-inset',
                        branch.kind === 'warehouse'
                          ? 'bg-indigo-50 text-indigo-600 ring-indigo-100'
                          : 'bg-brand-50 text-brand-700 ring-brand-100',
                      )}
                    >
                      {branch.kind === 'warehouse' ? <Warehouse className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
                    </span>
                    <div>
                      <p className="text-[14px] font-semibold text-slate-900">{branch.name}</p>
                      <p className="font-mono text-[11px] font-medium uppercase tracking-wide text-slate-400">
                        {branch.code}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {branch.is_main ? <Badge tone="brand">Main</Badge> : null}
                    {branch.is_active ? <Badge tone="slate">Active</Badge> : <Badge tone="rose">Inactive</Badge>}
                  </div>
                </div>

                <div className="space-y-1.5 text-[12.5px] text-slate-500">
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{branch.address || 'No address on file'}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{branch.phone || 'No phone on file'}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 shrink-0" />
                    <span>{branchKindLabel(branch.kind)}</span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 border-t border-slate-100 pt-3">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(branch)} leftIcon={<Pencil className="h-3.5 w-3.5" />}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleActive.mutate(branch)}
                    leftIcon={<Power className="h-3.5 w-3.5" />}
                    disabled={branch.is_main}
                  >
                    {branch.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => setDeleteTarget(branch)}
                    disabled={branch.is_main}
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit branch' : 'Add branch'}
        description="Each branch keeps its own stock position and register."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {editing ? 'Save branch' : 'Create branch'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Branch name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="Gulshan Outlet"
            className="sm:col-span-2"
          />
          <Input
            label="Code"
            value={form.code}
            onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
            placeholder="GLN-01"
            hint="Used on documents, e.g. INV-GLN1-0001"
          />
          <Select
            label="Type"
            value={form.kind}
            onChange={(event) => setForm({ ...form, kind: event.target.value as BranchKind })}
            options={[
              { value: 'outlet', label: 'Outlet / showroom' },
              { value: 'warehouse', label: 'Warehouse' },
              { value: 'head_office', label: 'Head office' },
            ]}
          />
          <Input
            label="Phone"
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
            placeholder="+880 1700 000000"
            className="sm:col-span-2"
          />
          <Textarea
            label="Address"
            rows={2}
            value={form.address}
            onChange={(event) => setForm({ ...form, address: event.target.value })}
            placeholder="Street, area, city"
            className="sm:col-span-2"
          />
          <label className="flex items-center gap-2 text-[13px] text-slate-700 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.is_main}
              onChange={(event) => setForm({ ...form, is_main: event.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Set as the main branch
          </label>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove branch"
        description="This cannot be undone. Stock and sales history will be blocked once they exist."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep branch
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
            >
              Remove branch
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600">
          Remove <span className="font-semibold text-slate-900">{deleteTarget?.name}</span> from the workspace?
        </p>
      </Modal>
    </div>
  )
}
