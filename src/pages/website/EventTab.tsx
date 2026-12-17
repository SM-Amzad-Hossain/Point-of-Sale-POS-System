import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Switch } from '../../components/ui/Switch'
import { Textarea } from '../../components/ui/Textarea'
import { ImageField } from '../../components/website/ImageField'
import { logActivity, supabase } from '../../lib/supabase'
import { formatSiteDate } from '../../lib/site'
import { fromLocalInput, toLocalInput, type SiteEventRow } from '../../lib/website'

type Draft = {
  id?: string
  title: string
  summary: string
  body: string
  venue: string
  cover_url: string | null
  starts_at: string
  ends_at: string
  is_published: boolean
}

const emptyDraft = (): Draft => ({
  title: '',
  summary: '',
  body: '',
  venue: '',
  cover_url: null,
  starts_at: toLocalInput(new Date(Date.now() + 7 * 86_400_000).toISOString()),
  ends_at: '',
  is_published: true,
})

export function EventTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SiteEventRow | null>(null)

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['website-events'],
    queryFn: async () => {
      const { data, error } = await supabase.from('events').select('*').order('starts_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as SiteEventRow[]
    },
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['website-events'] })
    void queryClient.invalidateQueries({ queryKey: ['site-events'] })
    void queryClient.invalidateQueries({ queryKey: ['site-home-events'] })
  }

  const save = useMutation({
    mutationFn: async (payload: Draft) => {
      const startsAt = fromLocalInput(payload.starts_at)
      if (!startsAt) throw new Error('Pick a start date and time')
      const endsAt = fromLocalInput(payload.ends_at)
      if (endsAt && new Date(endsAt) < new Date(startsAt)) throw new Error('The end time is before the start')

      const row = {
        title: payload.title.trim(),
        summary: payload.summary.trim() || null,
        body: payload.body.trim() || null,
        venue: payload.venue.trim() || null,
        cover_url: payload.cover_url,
        starts_at: startsAt,
        ends_at: endsAt,
        is_published: payload.is_published,
      }

      if (payload.id) {
        const { error } = await supabase.from('events').update(row).eq('id', payload.id)
        if (error) throw new Error(error.message)
        await logActivity('website.event_updated', 'event', payload.id, { title: row.title })
        return payload.id
      }
      const { data, error } = await supabase.from('events').insert(row).select('id').single()
      if (error) throw new Error(error.message)
      await logActivity('website.event_created', 'event', data.id, { title: row.title })
      return data.id as string
    },
    onSuccess: () => {
      toast.success('Event saved')
      setDraft(null)
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggle = useMutation({
    mutationFn: async ({ row, patch }: { row: SiteEventRow; patch: Partial<SiteEventRow> }) => {
      const { error } = await supabase.from('events').update(patch).eq('id', row.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: async (row: SiteEventRow) => {
      const { error } = await supabase.from('events').delete().eq('id', row.id)
      if (error) throw new Error(error.message)
      await logActivity('website.event_deleted', 'event', row.id, { title: row.title })
    },
    onSuccess: () => {
      toast.success('Event deleted')
      setDeleteTarget(null)
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-slate-500">Market days, workshops and in-store celebrations.</p>
        {canManage ? (
          <Button onClick={() => setDraft(emptyDraft())} leftIcon={<Plus className="h-4 w-4" />}>
            New event
          </Button>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <p className="py-12 text-center text-sm text-slate-500">Loading events…</p>
        ) : events.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No events yet"
            description="Add the next market day or workshop and it appears on the public calendar."
            action={
              canManage ? (
                <Button onClick={() => setDraft(emptyDraft())} leftIcon={<Plus className="h-4 w-4" />}>
                  Add an event
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {events.map((event) => {
              const past = new Date(event.ends_at ?? event.starts_at).getTime() < Date.now()
              return (
                <div key={event.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={event.is_published ? 'brand' : 'slate'}>{event.is_published ? 'Live' : 'Draft'}</Badge>
                      {past ? <Badge tone="outline">Finished</Badge> : null}
                    </div>
                    <p className="mt-1.5 truncate text-[14px] font-semibold text-slate-900">{event.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12px] text-slate-500">
                      <span>{formatSiteDate(event.starts_at, true)}</span>
                      {event.venue ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" /> {event.venue}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {canManage ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggle.mutate({ row: event, patch: { is_published: !event.is_published } })}
                        >
                          {event.is_published ? 'Unpublish' : 'Publish'}
                        </Button>
                        <Button
                          variant="secondary"
                          size="icon"
                          aria-label={`Edit ${event.title}`}
                          onClick={() =>
                            setDraft({
                              id: event.id,
                              title: event.title,
                              summary: event.summary ?? '',
                              body: event.body ?? '',
                              venue: event.venue ?? '',
                              cover_url: event.cover_url,
                              starts_at: toLocalInput(event.starts_at),
                              ends_at: toLocalInput(event.ends_at),
                              is_published: event.is_published,
                            })
                          }
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Delete ${event.title}`} onClick={() => setDeleteTarget(event)}>
                          <Trash2 className="h-4 w-4 text-rose-500" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit event' : 'New event'}
        description="Give people the date, time and place up front."
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button loading={save.isPending} disabled={!draft?.title.trim() || !draft?.starts_at} onClick={() => draft && save.mutate(draft)}>
              Save event
            </Button>
          </div>
        }
      >
        {draft ? (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
            <Input
              label="Event name"
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              placeholder="Weekend farmers market"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Starts"
                type="datetime-local"
                value={draft.starts_at}
                onChange={(event) => setDraft({ ...draft, starts_at: event.target.value })}
              />
              <Input
                label="Ends"
                type="datetime-local"
                value={draft.ends_at}
                onChange={(event) => setDraft({ ...draft, ends_at: event.target.value })}
                hint="Optional"
              />
            </div>
            <Input
              label="Where"
              value={draft.venue}
              onChange={(event) => setDraft({ ...draft, venue: event.target.value })}
              placeholder="Main Outlet forecourt"
            />
            <Textarea
              label="Short summary"
              rows={2}
              value={draft.summary}
              onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
            />
            <Textarea
              label="Details"
              rows={5}
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
            />
            <ImageField
              label="Cover image"
              value={draft.cover_url}
              onChange={(next) => setDraft({ ...draft, cover_url: next })}
              prefix="website/events"
              hint="Optional. JPG or PNG up to 2 MB."
            />
            <div className="rounded-xl bg-slate-50 p-3">
              <Switch
                checked={draft.is_published}
                onChange={(value) => setDraft({ ...draft, is_published: value })}
                label="Show on the website"
                description="Turn off to keep it as a draft."
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete event"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep it
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => deleteTarget && remove.mutate(deleteTarget)}>
              Delete
            </Button>
          </div>
        }
      >
        <p className="px-5 py-4 text-sm text-slate-600">
          Delete <span className="font-semibold text-slate-900">{deleteTarget?.title}</span>?
        </p>
      </Modal>
    </div>
  )
}
