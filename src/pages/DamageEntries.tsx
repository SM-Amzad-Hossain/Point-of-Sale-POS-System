import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Eye, PackageX, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { LineItems, newLine, type LineRow } from '../components/inventory/LineItems'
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
import type { DamageEntry, DamageEntryItem, Product, StockOnHand } from '../lib/types'
import { formatDate, toNumber } from '../lib/utils'

const today = () => new Date().toISOString().slice(0, 10)
const REASONS = ['Expired', 'Broken in transit', 'Water damage', 'Pest damage', 'Theft', 'Manufacturing defect']

export function DamageEntries() {
  const { role } = useAuth()
  const { branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()
  const canManage = canWrite(role, 'inventory')

  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<DamageEntry | null>(null)
  const [branchId, setBranchId] = useState(currentBranch?.id ?? '')
  const [damageDate, setDamageDate] = useState(today())
  const [reason, setReason] = useState('Expired')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<LineRow[]>([newLine()])

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['damage-entries'],
    queryFn: async () => {
      const { data, error } = await supabase.from('damage_entries').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as DamageEntry[]
    },
  })

  const { data: items = [] } = useQuery({
    queryKey: ['damage-entry-items'],
    queryFn: async () => {
      const { data, error } = await supabase.from('damage_entry_items').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as DamageEntryItem[]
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

  const { data: stock = [] } = useQuery({
    queryKey: ['stock-on-hand', branchId],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_on_hand').select('*').eq('branch_id', branchId)
      if (error) throw new Error(error.message)
      return (data ?? []) as StockOnHand[]
    },
    enabled: Boolean(branchId),
  })

  const branchMap = useMemo(() => new Map(branches.map((branch) => [branch.id, branch])), [branches])
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const stockByProduct = useMemo(() => new Map(stock.map((row) => [row.product_id, Number(row.quantity)])), [stock])

  const openCreate = () => {
    setBranchId(currentBranch?.id ?? branches[0]?.id ?? '')
    setDamageDate(today())
    setReason('Expired')
    setNotes('')
    setLines([newLine()])
    setCreateOpen(true)
  }

  const create = useMutation({
    mutationFn: async () => {
      if (!branchId) throw new Error('Choose a branch')
      if (!reason.trim()) throw new Error('Add a reason')
      const payload = lines
        .filter((line) => line.product_id && toNumber(line.quantity) > 0)
        .map((line) => ({ product_id: line.product_id, quantity: toNumber(line.quantity) }))
      if (payload.length === 0) throw new Error('Add at least one product')
      const { error } = await supabase.rpc('create_damage_entry', {
        p_branch_id: branchId,
        p_damage_date: damageDate,
        p_reason: reason.trim(),
        p_notes: notes.trim() || null,
        p_items: payload,
      })
      if (error) throw new Error(error.message)
      await logActivity('stock.damage', 'damage_entry', branchId, { lines: payload.length, reason })
    },
    onSuccess: async () => {
      toast.success('Damage entry posted')
      setCreateOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['damage-entries'] }),
        queryClient.invalidateQueries({ queryKey: ['damage-entry-items'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-on-hand'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const totalCost = entries.reduce((sum, entry) => sum + Number(entry.total_cost), 0)
  const totalUnits = items.reduce((sum, item) => sum + Number(item.quantity), 0)

  return (
    <div>
      <PageHeader
        title="Damaged products"
        description="Write off unsellable stock. Damage is costed at each branch's weighted average and removed from the ledger."
        actions={
          canManage ? (
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              Record damage
            </Button>
          ) : (
            <Badge tone="slate">Read-only</Badge>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Damage entries', value: String(entries.length), hint: 'All time', icon: AlertTriangle },
          { label: 'Units written off', value: totalUnits.toFixed(0), hint: 'Across entries', icon: PackageX },
          { label: 'Cost of damage', value: currency(totalCost, { compact: true }), hint: 'At average cost', icon: Trash2 },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <p className="mt-1 text-[23px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">{stat.hint}</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-100">
                <stat.icon className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading damage entries…</CardContent>
        ) : entries.length === 0 ? (
          <EmptyState
            icon={AlertTriangle}
            title="No damage recorded"
            description="Log breakages, expiry and wastage so stock and cost stay accurate."
            action={canManage ? <Button onClick={openCreate}>Record damage</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Entry</th>
                  <th className="px-4 py-2.5">Branch</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5 text-center">Lines</th>
                  <th className="px-4 py-2.5 text-right">Cost</th>
                  <th className="px-4 py-2.5 text-right">View</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-mono text-[12px] font-semibold text-slate-800">{entry.damage_no}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(entry.damage_date)}</p>
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-slate-700">{branchMap.get(entry.branch_id)?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-[12.5px] text-slate-600">{entry.reason}</td>
                    <td className="px-4 py-3 text-center text-[12.5px] text-slate-600">
                      {items.filter((item) => item.damage_id === entry.id).length}
                    </td>
                    <td className="px-4 py-3 text-right text-[12.5px] font-semibold text-slate-900">{currency(entry.total_cost)}</td>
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
        title="Record damaged stock"
        description="Damage is posted immediately and removes quantity from the selected branch."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button loading={create.isPending} onClick={() => create.mutate()}>
              Post damage
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Branch"
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
            />
            <Input label="Date" type="date" value={damageDate} onChange={(event) => setDamageDate(event.target.value)} />
          </div>

          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-slate-700">Reason</p>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {REASONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setReason(option)}
                  className={
                    reason === option
                      ? 'rounded-full bg-brand-600 px-2.5 py-1 text-[11.5px] font-semibold text-white'
                      : 'rounded-full border border-slate-200 px-2.5 py-1 text-[11.5px] font-medium text-slate-600 hover:border-brand-300'
                  }
                >
                  {option}
                </button>
              ))}
            </div>
            <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Describe the reason" />
          </div>

          <LineItems
            rows={lines}
            onChange={setLines}
            products={products}
            showCost={false}
            stockByProduct={stockByProduct}
            currency={currency}
            emptyHint="Add damaged products"
          />

          <Textarea label="Notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional details" />
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Damage ${detail.damage_no}` : 'Damage entry'}
        description={detail ? `${formatDate(detail.damage_date)} · ${detail.reason}` : undefined}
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
                <th className="px-3 py-2 text-right">Cost</th>
                <th className="px-3 py-2 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {items
                .filter((item) => item.damage_id === detail?.id)
                .map((item) => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-slate-700">{productMap.get(item.product_id)?.name ?? '—'}</td>
                    <td className="px-3 py-2 text-right text-slate-600">{Number(item.quantity)}</td>
                    <td className="px-3 py-2 text-right text-slate-600">{currency(item.unit_cost)}</td>
                    <td className="px-3 py-2 text-right font-medium text-slate-900">{currency(item.line_total)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-right text-[13px] font-semibold text-slate-900">
          Total cost {detail ? currency(detail.total_cost) : '—'}
        </p>
        {detail?.notes ? <p className="mt-1 text-[12px] text-slate-500">Notes: {detail.notes}</p> : null}
      </Modal>
    </div>
  )
}
