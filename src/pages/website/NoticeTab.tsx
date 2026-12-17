import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Megaphone, Pencil, Pin, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { Switch } from '../../components/ui/Switch'
import { Textarea } from '../../components/ui/Textarea'
import { ImageField } from '../../components/website/ImageField'
import { logActivity, supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/utils'
import { categoryChip, categoryLabel, noticeCategories } from '../../lib/site'
import { fromLocalInput, toLocalInput, type SiteNoticeRow } from '../../lib/website'

type Draft = {
  id?: string
  title: string
  summary: string
  body: string
  category: string
  cover_url: string | null
  is_published: boolean
  is_pinned: boolean
  published_at: string
  expires_at: string
}

const emptyDraft = (): Draft => ({
  title: '',
  summary: '',
  body: '',
  category: 'general',
  cover_url: null,
  is_published: true,
  is_pinned: false,
  published_at: toLocalInput(new Date().toISOString()),
  expires_at: '',
})

export function NoticeTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SiteNoticeRow | null>(null)
  const [search, setSearch] = useState('')

  const { data: notices = [], isLoading } = useQuery({
    queryKey: ['website-notices'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notices')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as SiteNoticeRow[]
    },
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['website-notices'] })
    void queryClient.invalidateQueries({ queryKey: ['site-notices'] })
    void queryClient.invalidateQueries({ queryKey: ['site-home-notices'] })
  }

  const save = useMutation({
    mutationFn: async (payload: Draft) => {
      const row = {
        title: payload.title.trim(),
        summary: payload.summary.trim() || null,
        body: payload.body.trim() || null,
        category: payload.category,
        cover_url: payload.cover_url,
        is_published: payload.is_published,
        is_pinned: payload.is_pinned,
        published_at: fromLocalInput(payload.published_at) ?? new Date().toISOString(),
        expires_at: payload.expires_at || null,
      }
      if (payload.id) {
        const { error } = await supabase.from('notices').update(row).eq('id', payload.id)
        if (error) throw new Error(error.message)
        await logActivity('website.notice_updated', 'notice', payload.id, { title: row.title })
        return payload.id
      }
      const { data, error } = await supabase.from('notices').insert(row).select('id').single()
      if (error) throw new Error(error.message)
      await logActivity('website.notice_created', 'notice', data.id, { title: row.title })
      return data.id as string
    },
    onSuccess: () => {
      toast.success('Notice saved')
      setDraft(null)
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggle = useMutation({
    mutationFn: async ({ row, patch }: { row: SiteNoticeRow; patch: Partial<SiteNoticeRow> }) => {
      const { error } = await supabase.from('notices').update(patch).eq('id', row.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: async (row: SiteNoticeRow) => {
      const { error } = await supabase.from('notices').delete().eq('id', row.id)
      if (error) throw new Error(error.message)
      await logActivity('website.notice_deleted', 'notice', row.id, { title: row.title })
    },
    onSuccess: () => {
      toast.success('Notice deleted')
      setDeleteTarget(null)
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return notices
    return notices.filter((notice) => `${notice.title} ${notice.summary ?? ''}`.toLowerCase().includes(term))
  }, [notices, search])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search notices"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm shadow-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
        </label>
        {canManage ? (
          <Button onClick={() => setDraft(emptyDraft())} leftIcon={<Plus className="h-4 w-4" />}>
            New notice
          </Button>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <p className="py-12 text-center text-sm text-slate-500">Loading notices…</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="No notices yet"
            description="Publish an offer, a holiday notice or shop news. It appears on the public site immediately."
            action={
              canManage ? (
                <Button onClick={() => setDraft(emptyDraft())} leftIcon={<Plus className="h-4 w-4" />}>
                  Write the first notice
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((notice) => (
              <div key={notice.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${categoryChip(notice.category)}`}>
                      {categoryLabel(notice.category)}
                    </span>
                    {notice.is_pinned ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                        <Pin className="h-3 w-3" /> Pinned
                      </span>
                    ) : null}
                    <Badge tone={notice.is_published ? 'brand' : 'slate'}>{notice.is_published ? 'Live' : 'Draft'}</Badge>
                  </div>
                  <p className="mt-1.5 truncate text-[14px] font-semibold text-slate-900">{notice.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-[12px] text-slate-500">
                    {notice.summary ?? notice.body ?? 'No summary'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    /site/notices/{notice.slug} · {formatDate(notice.published_at ?? notice.created_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {canManage ? (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggle.mutate({ row: notice, patch: { is_published: !notice.is_published } })}
                      >
                        {notice.is_published ? 'Unpublish' : 'Publish'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggle.mutate({ row: notice, patch: { is_pinned: !notice.is_pinned } })}
                        leftIcon={<Pin className="h-3.5 w-3.5" />}
                      >
                        {notice.is_pinned ? 'Unpin' : 'Pin'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        aria-label={`Edit ${notice.title}`}
                        onClick={() =>
                          setDraft({
                            id: notice.id,
                            title: notice.title,
                            summary: notice.summary ?? '',
                            body: notice.body ?? '',
                            category: notice.category,
                            cover_url: notice.cover_url,
                            is_published: notice.is_published,
                            is_pinned: notice.is_pinned,
                            published_at: toLocalInput(notice.published_at ?? notice.created_at),
                            expires_at: notice.expires_at ?? '',
                          })
                        }
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${notice.title}`}
                        onClick={() => setDeleteTarget(notice)}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit notice' : 'New notice'}
        description="Short and clear works best. Pinned notices stay at the top of the noticeboard."
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button
              loading={save.isPending}
              disabled={!draft?.title.trim()}
              onClick={() => draft && save.mutate(draft)}
            >
              Save notice
            </Button>
          </div>
        }
      >
        {draft ? (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
            <Input
              label="Headline"
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              placeholder="Weekend rice offer"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Type"
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                options={noticeCategories.map((item) => ({ value: item.value, label: item.label }))}
              />
              <Input
                label="Published on"
                type="datetime-local"
                value={draft.published_at}
                onChange={(event) => setDraft({ ...draft, published_at: event.target.value })}
              />
            </div>
            <Textarea
              label="Short summary"
              rows={2}
              value={draft.summary}
              onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
              placeholder="One line that shows on the card"
            />
            <Textarea
              label="Full notice"
              rows={6}
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              placeholder="Leave a blank line between paragraphs"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <ImageField
                label="Cover image"
                value={draft.cover_url}
                onChange={(next) => setDraft({ ...draft, cover_url: next })}
                prefix="website/notices"
                hint="Optional. JPG or PNG up to 2 MB."
              />
              <Input
                label="Stop showing after"
                type="date"
                value={draft.expires_at}
                onChange={(event) => setDraft({ ...draft, expires_at: event.target.value })}
                hint="Optional. The notice hides itself on that date."
              />
            </div>
            <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
              <Switch
                checked={draft.is_published}
                onChange={(value) => setDraft({ ...draft, is_published: value })}
                label="Show on the website"
                description="Turn off to keep it as a draft."
              />
              <Switch
                checked={draft.is_pinned}
                onChange={(value) => setDraft({ ...draft, is_pinned: value })}
                label="Pin to the top"
                description="Pinned notices appear first."
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete notice"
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
          Delete <span className="font-semibold text-slate-900">{deleteTarget?.title}</span>? It disappears from the public
          noticeboard straight away.
        </p>
      </Modal>
    </div>
  )
}
