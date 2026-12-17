import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, Users } from 'lucide-react'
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
import { initials } from '../../lib/site'
import type { Profile } from '../../lib/types'
import type { SiteTeamRow } from '../../lib/website'

type Draft = {
  id?: string
  profile_id: string
  display_name: string
  role_title: string
  bio: string
  photo_url: string | null
  sort_order: number
  is_published: boolean
}

const emptyDraft = (): Draft => ({
  profile_id: '',
  display_name: '',
  role_title: '',
  bio: '',
  photo_url: null,
  sort_order: 0,
  is_published: true,
})

export function TeamTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SiteTeamRow | null>(null)

  const { data: team = [], isLoading } = useQuery({
    queryKey: ['website-team'],
    queryFn: async () => {
      const { data, error } = await supabase.from('website_team').select('*').order('sort_order')
      if (error) throw new Error(error.message)
      return (data ?? []) as SiteTeamRow[]
    },
  })

  const { data: profiles = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').order('full_name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Profile[]
    },
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['website-team'] })
    void queryClient.invalidateQueries({ queryKey: ['site-team'] })
    void queryClient.invalidateQueries({ queryKey: ['site-home-team'] })
  }

  const save = useMutation({
    mutationFn: async (payload: Draft) => {
      const row = {
        profile_id: payload.profile_id || null,
        display_name: payload.display_name.trim(),
        role_title: payload.role_title.trim() || null,
        bio: payload.bio.trim() || null,
        photo_url: payload.photo_url,
        sort_order: Number(payload.sort_order) || 0,
        is_published: payload.is_published,
      }
      if (payload.id) {
        const { error } = await supabase.from('website_team').update(row).eq('id', payload.id)
        if (error) throw new Error(error.message)
        await logActivity('website.team_updated', 'website_team', payload.id, { name: row.display_name })
        return payload.id
      }
      const { data, error } = await supabase.from('website_team').insert(row).select('id').single()
      if (error) throw new Error(error.message)
      await logActivity('website.team_created', 'website_team', data.id, { name: row.display_name })
      return data.id as string
    },
    onSuccess: () => {
      toast.success('Profile saved')
      setDraft(null)
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggle = useMutation({
    mutationFn: async (row: SiteTeamRow) => {
      const { error } = await supabase.from('website_team').update({ is_published: !row.is_published }).eq('id', row.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: async (row: SiteTeamRow) => {
      const { error } = await supabase.from('website_team').delete().eq('id', row.id)
      if (error) throw new Error(error.message)
      await logActivity('website.team_deleted', 'website_team', row.id, { name: row.display_name })
    },
    onSuccess: () => {
      toast.success('Profile removed')
      setDeleteTarget(null)
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const profileOptions = [
    { value: '', label: 'Not linked to a staff account' },
    ...profiles.map((profile) => ({ value: profile.id, label: `${profile.full_name} · ${profile.email ?? profile.role}` })),
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-slate-500">Only the name, job title and bio you write here appear publicly.</p>
        {canManage ? (
          <Button onClick={() => setDraft(emptyDraft())} leftIcon={<Plus className="h-4 w-4" />}>
            Add profile
          </Button>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <p className="py-12 text-center text-sm text-slate-500">Loading profiles…</p>
        ) : team.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No profiles on the website yet"
            description="Introduce the people behind the counter."
            action={
              canManage ? (
                <Button onClick={() => setDraft(emptyDraft())} leftIcon={<Plus className="h-4 w-4" />}>
                  Add the first profile
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {team.map((member) => (
              <div key={member.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  {member.photo_url ? (
                    <img src={member.photo_url} alt="" className="h-11 w-11 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">
                      {initials(member.display_name)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[14px] font-semibold text-slate-900">{member.display_name}</p>
                      <Badge tone={member.is_published ? 'brand' : 'slate'}>{member.is_published ? 'Live' : 'Hidden'}</Badge>
                    </div>
                    <p className="text-[12px] text-slate-500">{member.role_title ?? 'No job title'}</p>
                    <p className="mt-0.5 line-clamp-1 text-[12px] text-slate-500">{member.bio ?? 'No bio yet'}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {canManage ? (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => toggle.mutate(member)}>
                        {member.is_published ? 'Hide' : 'Show'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        aria-label={`Edit ${member.display_name}`}
                        onClick={() =>
                          setDraft({
                            id: member.id,
                            profile_id: member.profile_id ?? '',
                            display_name: member.display_name,
                            role_title: member.role_title ?? '',
                            bio: member.bio ?? '',
                            photo_url: member.photo_url,
                            sort_order: member.sort_order,
                            is_published: member.is_published,
                          })
                        }
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${member.display_name}`} onClick={() => setDeleteTarget(member)}>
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
        title={draft?.id ? 'Edit website profile' : 'New website profile'}
        description="This is the public card. Staff account details stay private."
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button loading={save.isPending} disabled={!draft?.display_name.trim()} onClick={() => draft && save.mutate(draft)}>
              Save profile
            </Button>
          </div>
        }
      >
        {draft ? (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
            <Select
              label="Staff account"
              value={draft.profile_id}
              options={profileOptions}
              onChange={(event) => {
                const profile = profiles.find((item) => item.id === event.target.value)
                setDraft({
                  ...draft,
                  profile_id: event.target.value,
                  display_name: draft.display_name || profile?.full_name || '',
                  role_title: draft.role_title || profile?.designation || '',
                })
              }}
              hint="Optional. Linking keeps the record tied to a real staff member."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Name shown on the website"
                value={draft.display_name}
                onChange={(event) => setDraft({ ...draft, display_name: event.target.value })}
              />
              <Input
                label="Job title"
                value={draft.role_title}
                onChange={(event) => setDraft({ ...draft, role_title: event.target.value })}
                placeholder="Store manager"
              />
            </div>
            <Textarea
              label="Short bio"
              rows={4}
              value={draft.bio}
              onChange={(event) => setDraft({ ...draft, bio: event.target.value })}
              placeholder="Two or three friendly sentences."
            />
            <ImageField
              label="Photo"
              value={draft.photo_url}
              onChange={(next) => setDraft({ ...draft, photo_url: next })}
              prefix="website/team"
              hint="Portrait photos look best. Optional."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Order"
                type="number"
                value={draft.sort_order}
                onChange={(event) => setDraft({ ...draft, sort_order: Number(event.target.value) })}
                hint="Lowest shows first."
              />
              <div className="rounded-xl bg-slate-50 p-3">
                <Switch
                  checked={draft.is_published}
                  onChange={(value) => setDraft({ ...draft, is_published: value })}
                  label="Show on the website"
                />
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove profile"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep it
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => deleteTarget && remove.mutate(deleteTarget)}>
              Remove
            </Button>
          </div>
        }
      >
        <p className="px-5 py-4 text-sm text-slate-600">
          Remove <span className="font-semibold text-slate-900">{deleteTarget?.display_name}</span> from the public team page?
          Their staff account is not affected.
        </p>
      </Modal>
    </div>
  )
}
