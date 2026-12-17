import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  BellRing,
  Check,
  Copy,
  Mail,
  MessageSquare,
  Pencil,
  Send,
  Smartphone,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { Switch } from '../../components/ui/Switch'
import { Textarea } from '../../components/ui/Textarea'
import { logActivity, supabase } from '../../lib/supabase'
import { formatDateTime } from '../../lib/utils'
import type { NotificationRow, NotificationTemplateRow } from '../../lib/website'

const statusFilters = [
  { value: 'all', label: 'All' },
  { value: 'queued', label: 'Ready to send' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed' },
]

const placeholderHelp = '{{name}}, {{amount}}, {{symbol}}, {{date}}, {{business}}, {{count}}, {{items}}'

export function WebsiteNotifications() {
  const queryClient = useQueryClient()
  const [channel, setChannel] = useState<'sms' | 'email'>('sms')
  const [statusFilter, setStatusFilter] = useState('all')
  const [templateDraft, setTemplateDraft] = useState<NotificationTemplateRow | null>(null)
  const [viewing, setViewing] = useState<NotificationRow | null>(null)

  const { data: templates = [] } = useQuery({
    queryKey: ['notification-templates'],
    queryFn: async () => {
      const { data, error } = await supabase.from('notification_templates').select('*').order('key')
      if (error) throw new Error(error.message)
      return (data ?? []) as NotificationTemplateRow[]
    },
  })

  const { data: queue = [], isLoading } = useQuery({
    queryKey: ['notification-queue'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notification_queue')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw new Error(error.message)
      return (data ?? []) as NotificationRow[]
    },
  })

  const dueCount = queue.filter((row) => row.status === 'queued' && row.template_key === 'due_reminder').length

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['notification-queue'] })
  }

  const queueDues = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('queue_due_reminders', { p_channel: channel })
      if (error) throw new Error(error.message)
      return Number(data ?? 0)
    },
    onSuccess: async (count) => {
      if (count === 0) {
        toast.info('Every customer with a due balance already has a reminder, or none has a phone number on file.')
      } else {
        toast.success(`${count} reminder${count === 1 ? '' : 's'} added to the outbox`)
      }
      await logActivity('website.due_reminders_queued', 'notification_queue', null, { channel, count })
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const queueLowStock = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('queue_low_stock_alerts', { p_channel: 'email' })
      if (error) throw new Error(error.message)
      return Number(data ?? 0)
    },
    onSuccess: (count) => {
      toast[count ? 'success' : 'info'](
        count ? 'Low stock summary added to the outbox' : 'Nothing is below its reorder level right now',
      )
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const mark = useMutation({
    mutationFn: async ({ row, status }: { row: NotificationRow; status: 'queued' | 'sent' | 'failed' }) => {
      const { error } = await supabase.rpc('mark_notification', { p_id: row.id, p_status: status, p_error: null })
      if (error) throw new Error(error.message)
      return status
    },
    onSuccess: (status) => {
      toast.success(status === 'sent' ? 'Marked as sent' : status === 'failed' ? 'Marked as failed' : 'Returned to the queue')
      setViewing(null)
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const saveTemplate = useMutation({
    mutationFn: async (payload: NotificationTemplateRow) => {
      const { error } = await supabase
        .from('notification_templates')
        .update({
          subject: payload.subject?.trim() || null,
          body: payload.body.trim(),
          channel: payload.channel,
          is_active: payload.is_active,
        })
        .eq('key', payload.key)
      if (error) throw new Error(error.message)
      await logActivity('website.template_updated', 'notification_template', null, { key: payload.key })
    },
    onSuccess: () => {
      toast.success('Message wording saved')
      setTemplateDraft(null)
      void queryClient.invalidateQueries({ queryKey: ['notification-templates'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const filtered = useMemo(
    () => (statusFilter === 'all' ? queue : queue.filter((row) => row.status === statusFilter)),
    [queue, statusFilter],
  )

  async function copyMessage(row: NotificationRow) {
    const text = [row.subject, row.body, row.channel === 'sms' ? '' : `To: ${row.recipient}`].filter(Boolean).join('\n\n')
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Copied — paste it into your SMS or email app')
    } catch {
      toast.error('Your browser blocked the clipboard. Select the text and copy manually.')
    }
  }

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Payment reminders, receipts and low stock alerts. Write the messages once, then send them from the outbox."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800 ring-1 ring-amber-200">
            <BellRing className="h-4 w-4" /> {dueCount} waiting
          </span>
        }
      />

      <div className="mb-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[13px] text-slate-600">
        <span className="font-semibold text-slate-800">How sending works.</span> Messages are prepared here with the
        customer, amount and shop name already filled in. Until an SMS or email gateway is connected, copy each message into
        your phone or mail app and mark it sent — the history stays accurate either way.
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <Smartphone className="h-4 w-4 text-brand-600" /> Due reminders
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            One message per customer who still owes money. Balances come straight from the ledger.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <select
              value={channel}
              onChange={(event) => setChannel(event.target.value as 'sms' | 'email')}
              className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-[13px] outline-none focus:border-brand-400"
            >
              <option value="sms">By SMS (phone on file)</option>
              <option value="email">By email (address on file)</option>
            </select>
            <Button size="sm" loading={queueDues.isPending} onClick={() => queueDues.mutate()} leftIcon={<Send className="h-3.5 w-3.5" />}>
              Prepare
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <AlertTriangle className="h-4 w-4 text-amber-600" /> Low stock alert
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            A single email listing products at or below their reorder level, ready for the buyer.
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-3"
            loading={queueLowStock.isPending}
            onClick={() => queueLowStock.mutate()}
            leftIcon={<Mail className="h-3.5 w-3.5" />}
          >
            Prepare stock email
          </Button>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <MessageSquare className="h-4 w-4 text-slate-500" /> Message wording
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            {templates.length} templates. Use the placeholders so details fill in automatically.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {templates.slice(0, 3).map((template) => (
              <Button key={template.key} size="sm" variant="secondary" onClick={() => setTemplateDraft(template)} leftIcon={<Pencil className="h-3.5 w-3.5" />}>
                {template.key.replace(/_/g, ' ')}
              </Button>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] font-semibold text-slate-800">Outbox</p>
            <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-0.5">
              {statusFilters.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setStatusFilter(item.value)}
                  className={`rounded-md px-2.5 py-1 text-[12px] font-semibold transition ${
                    statusFilter === item.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <p className="py-12 text-center text-sm text-slate-500">Loading the outbox…</p>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Send}
              title="Nothing in the outbox"
              description="Prepare due reminders or a stock alert and they will appear here, ready to send."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <div key={row.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {row.channel === 'sms' ? <Smartphone className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />}
                        {row.channel}
                      </span>
                      <span className="text-[13px] font-semibold text-slate-900">{row.recipient_name ?? row.recipient}</span>
                      <Badge tone={row.status === 'sent' ? 'brand' : row.status === 'failed' ? 'rose' : 'amber'}>
                        {row.status === 'queued' ? 'Ready' : row.status === 'sent' ? 'Sent' : 'Failed'}
                      </Badge>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] text-slate-600">{row.subject ? `${row.subject} · ` : ''}{row.body}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(row.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setViewing(row)}>
                      Open
                    </Button>
                    <Button variant="ghost" size="icon" aria-label="Copy message" onClick={() => void copyMessage(row)}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    {row.status !== 'sent' ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Mark sent"
                        onClick={() => mark.mutate({ row, status: 'sent' })}
                      >
                        <Check className="h-4 w-4 text-brand-600" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-semibold text-slate-800">Templates</p>
            <p className="text-[11px] text-slate-500">Placeholders: {placeholderHelp}</p>
          </div>
          <div className="divide-y divide-slate-100">
            {templates.map((template) => (
              <button
                key={template.key}
                type="button"
                onClick={() => setTemplateDraft(template)}
                className="block w-full px-4 py-3 text-left transition hover:bg-slate-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold capitalize text-slate-800">{template.key.replace(/_/g, ' ')}</span>
                  <Badge tone={template.is_active ? 'brand' : 'slate'}>{template.channel}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-[12px] text-slate-500">{template.body}</p>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.subject ?? `Message to ${viewing?.recipient_name ?? ''}`}
        description={viewing ? `${viewing.channel === 'sms' ? 'SMS' : 'Email'} to ${viewing.recipient}` : undefined}
        size="md"
        footer={
          viewing ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => void copyMessage(viewing)} leftIcon={<Copy className="h-4 w-4" />}>
                Copy message
              </Button>
              <Button
                variant="secondary"
                onClick={() => mark.mutate({ row: viewing, status: 'failed' })}
                leftIcon={<X className="h-4 w-4" />}
              >
                Mark failed
              </Button>
              <Button onClick={() => mark.mutate({ row: viewing, status: 'sent' })} leftIcon={<Check className="h-4 w-4" />}>
                Mark sent
              </Button>
            </div>
          ) : undefined
        }
      >
        {viewing ? (
          <div className="space-y-3 px-5 py-4">
            <p className="whitespace-pre-line rounded-xl bg-slate-50 p-4 text-[13px] leading-relaxed text-slate-700">
              {viewing.body}
            </p>
            <p className="text-[12px] text-slate-500">
              Prepared {formatDateTime(viewing.created_at)}
              {viewing.sent_at ? ` · sent ${formatDateTime(viewing.sent_at)}` : ''}
              {viewing.error ? ` · ${viewing.error}` : ''}
            </p>
            {viewing.entity_type === 'customer' ? (
              <p className="text-[12px] text-slate-500">Customer balance from the sales ledger at the moment this was prepared.</p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(templateDraft)}
        onClose={() => setTemplateDraft(null)}
        title="Edit message wording"
        description={`Placeholders: ${placeholderHelp}`}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTemplateDraft(null)}>
              Cancel
            </Button>
            <Button
              loading={saveTemplate.isPending}
              disabled={!templateDraft?.body.trim()}
              onClick={() => templateDraft && saveTemplate.mutate(templateDraft)}
            >
              Save wording
            </Button>
          </div>
        }
      >
        {templateDraft ? (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
            <Input
              label="Subject line (email only)"
              value={templateDraft.subject ?? ''}
              onChange={(event) => setTemplateDraft({ ...templateDraft, subject: event.target.value })}
            />
            <Textarea
              label="Message"
              rows={7}
              value={templateDraft.body}
              onChange={(event) => setTemplateDraft({ ...templateDraft, body: event.target.value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Usable for"
                value={templateDraft.channel}
                onChange={(event) =>
                  setTemplateDraft({ ...templateDraft, channel: event.target.value as NotificationTemplateRow['channel'] })
                }
                options={[
                  { value: 'either', label: 'SMS and email' },
                  { value: 'sms', label: 'SMS only' },
                  { value: 'email', label: 'Email only' },
                ]}
              />
              <div className="rounded-xl bg-slate-50 p-3">
                <Switch
                  checked={templateDraft.is_active}
                  onChange={(value) => setTemplateDraft({ ...templateDraft, is_active: value })}
                  label="Use this template"
                />
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
