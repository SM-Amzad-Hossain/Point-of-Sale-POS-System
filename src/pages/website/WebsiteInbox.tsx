import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Check, Inbox, Mail, MailOpen, Phone, Reply, Search } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../../components/layout/PageHeader'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Modal } from '../../components/ui/Modal'
import { useAuth } from '../../context/AuthProvider'
import { supabase } from '../../lib/supabase'
import { formatDateTime } from '../../lib/utils'
import { messageStatusTone, messageStatuses, type ContactMessageRow } from '../../lib/website'

const filters = [{ value: 'all', label: 'All' }, ...messageStatuses.map((s) => ({ value: s.value, label: s.label }))]

export function WebsiteInbox() {
  const queryClient = useQueryClient()
  const { profile } = useAuth()
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<ContactMessageRow | null>(null)

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['contact-messages'],
    queryFn: async () => {
      const { data, error } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as ContactMessageRow[]
    },
  })

  const setStatus = useMutation({
    mutationFn: async ({ row, status }: { row: ContactMessageRow; status: ContactMessageRow['status'] }) => {
      const { error } = await supabase
        .from('contact_messages')
        .update({
          status,
          handled_by: status === 'new' ? null : profile?.id ?? null,
          handled_at: status === 'new' ? null : new Date().toISOString(),
        })
        .eq('id', row.id)
      if (error) throw new Error(error.message)
      return status
    },
    onSuccess: (status) => {
      toast.success(`Marked as ${status}`)
      setOpen((current) => (current ? { ...current, status } : null))
      void queryClient.invalidateQueries({ queryKey: ['contact-messages'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const counts = useMemo(() => {
    const base: Record<string, number> = { new: 0, read: 0, replied: 0, archived: 0 }
    messages.forEach((message) => {
      base[message.status] = (base[message.status] ?? 0) + 1
    })
    return base
  }, [messages])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return messages.filter((message) => {
      const matchesStatus = filter === 'all' || message.status === filter
      const haystack = `${message.name} ${message.email ?? ''} ${message.phone ?? ''} ${message.subject ?? ''} ${message.message}`
      return matchesStatus && (!term || haystack.toLowerCase().includes(term))
    })
  }, [messages, filter, search])

  async function openMessage(message: ContactMessageRow) {
    setOpen(message)
    if (message.status === 'new') setStatus.mutate({ row: message, status: 'read' })
  }

  function replyTo(message: ContactMessageRow) {
    if (!message.email) {
      toast.info('No email address on this message. Give them a call instead.')
      return
    }
    const subject = encodeURIComponent(`Re: ${message.subject ?? 'Your message to Nexus Retail'}`)
    const body = encodeURIComponent(`Hello ${message.name},\n\nThank you for getting in touch.\n\n`)
    window.location.href = `mailto:${message.email}?subject=${subject}&body=${body}`
    setStatus.mutate({ row: message, status: 'replied' })
  }

  return (
    <div>
      <PageHeader
        title="Contact inbox"
        description="Messages sent from the public contact form. Reply by email or phone, then mark them answered."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-[12px] font-semibold text-brand-700">
            <Inbox className="h-4 w-4" /> {counts.new ?? 0} new
          </span>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        {messageStatuses.map((status) => (
          <Card key={status.value} className="px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{status.label}</p>
            <p className="mt-1 text-[20px] font-bold text-slate-900">{counts[status.value] ?? 0}</p>
          </Card>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition ${
                filter === item.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="relative block sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search messages"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm shadow-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
        </label>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <p className="py-12 text-center text-sm text-slate-500">Loading messages…</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="Nothing here"
            description="Messages from the website contact form will land in this inbox."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((message) => (
              <button
                key={message.id}
                type="button"
                onClick={() => void openMessage(message)}
                className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-semibold text-slate-900">{message.name}</span>
                    <Badge tone={messageStatusTone(message.status)}>
                      {messageStatuses.find((item) => item.value === message.status)?.label ?? message.status}
                    </Badge>
                    {message.subject ? <span className="text-[12px] text-slate-500">· {message.subject}</span> : null}
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[13px] text-slate-600">{message.message}</p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-slate-400">
                    {message.email ? <span>{message.email}</span> : null}
                    {message.phone ? <span>{message.phone}</span> : null}
                    <span>{formatDateTime(message.created_at)}</span>
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {message.status === 'new' ? 'Unopened' : 'Open'}
                </span>
              </button>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        title={open?.subject ?? 'Message'}
        description={open ? `From ${open.name} · ${formatDateTime(open.created_at)}` : undefined}
        size="lg"
        footer={
          open ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setStatus.mutate({ row: open, status: 'archived' })}
                leftIcon={<Archive className="h-4 w-4" />}
              >
                Archive
              </Button>
              <Button variant="secondary" onClick={() => setStatus.mutate({ row: open, status: 'read' })} leftIcon={<MailOpen className="h-4 w-4" />}>
                Mark read
              </Button>
              <Button onClick={() => replyTo(open)} leftIcon={<Reply className="h-4 w-4" />}>
                Reply and mark answered
              </Button>
            </div>
          ) : undefined
        }
      >
        {open ? (
          <div className="space-y-4 px-5 py-4">
            <div className="flex flex-wrap gap-2 text-[12px]">
              {open.email ? (
                <a
                  href={`mailto:${open.email}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-200"
                >
                  <Mail className="h-3.5 w-3.5" /> {open.email}
                </a>
              ) : null}
              {open.phone ? (
                <a
                  href={`tel:${open.phone.replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-200"
                >
                  <Phone className="h-3.5 w-3.5" /> {open.phone}
                </a>
              ) : null}
              <Badge tone={messageStatusTone(open.status)}>
                {messageStatuses.find((item) => item.value === open.status)?.label}
              </Badge>
            </div>
            <p className="whitespace-pre-line rounded-xl bg-slate-50 p-4 text-[14px] leading-relaxed text-slate-700">
              {open.message}
            </p>
            {open.handled_at ? (
              <p className="flex items-center gap-1.5 text-[12px] text-slate-500">
                <Check className="h-3.5 w-3.5 text-brand-600" /> Handled {formatDateTime(open.handled_at)}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
