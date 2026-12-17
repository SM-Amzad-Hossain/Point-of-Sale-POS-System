import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Mail, Search, ShieldCheck, UserPlus, Users } from 'lucide-react'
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
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { logActivity, supabase } from '../lib/supabase'
import type { Profile, UserRole } from '../lib/types'
import { cn, formatDate, roleMeta, roleOptions, timeAgo } from '../lib/utils'

export function Team() {
  const { profile: me, role } = useAuth()
  const { branches } = useSettings()
  const queryClient = useQueryClient()
  const isAdmin = role === 'admin'
  const canManageTeam = isAdmin
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const { data: team = [], isLoading } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: true })
      if (error) throw new Error(error.message)
      return (data ?? []) as Profile[]
    },
  })

  const updateMember = useMutation({
    mutationFn: async ({ member, patch }: { member: Profile; patch: Partial<Profile> }) => {
      const { error } = await supabase.from('profiles').update(patch).eq('id', member.id)
      if (error) throw new Error(error.message)
      await logActivity('team.updated', 'profile', member.id, {
        member: member.full_name,
        patch,
      })
    },
    onSuccess: async () => {
      toast.success('Team member updated')
      await queryClient.invalidateQueries({ queryKey: ['profiles'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return team.filter((member) => {
      const matchesTerm =
        !term ||
        member.full_name.toLowerCase().includes(term) ||
        (member.email ?? '').toLowerCase().includes(term) ||
        (member.employee_code ?? '').toLowerCase().includes(term)
      const matchesRole = !roleFilter || member.role === roleFilter
      return matchesTerm && matchesRole
    })
  }, [team, search, roleFilter])

  const activeCount = team.filter((member) => member.is_active).length
  const signupUrl = `${window.location.origin}/signup`

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(signupUrl)
      setCopied(true)
      toast.success('Invite link copied')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Copy failed — select the link manually')
    }
  }

  return (
    <div>
      <PageHeader
        title="Team & staff"
        description="Every person gets their own login. Roles decide which modules and actions they can use."
        actions={
          canManageTeam ? (
            <Button onClick={() => setInviteOpen(true)} leftIcon={<UserPlus className="h-4 w-4" />}>
              Add staff member
            </Button>
          ) : null
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Total staff', value: team.length, icon: Users, accent: 'text-brand-600 bg-brand-50' },
          { label: 'Active accounts', value: activeCount, icon: Check, accent: 'text-emerald-600 bg-emerald-50' },
          {
            label: 'Roles in use',
            value: new Set(team.map((member) => member.role)).size,
            icon: ShieldCheck,
            accent: 'text-indigo-600 bg-indigo-50',
          },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-center gap-3">
              <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', stat.accent)}>
                <stat.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <p className="text-[22px] font-bold leading-tight text-slate-900">{stat.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search by name, email or employee code"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="sm:max-w-xs"
          />
          <Select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            options={[{ value: '', label: 'All roles' }, ...roleOptions]}
            containerClassName="sm:w-44"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">
            {filtered.length} of {team.length} shown
          </span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading team…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No matching staff"
            description="Adjust the filters, or invite a new colleague."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Branch</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Last sign-in</th>
                  <th className="px-4 py-2.5">Joined</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((member) => {
                  const isSelf = member.id === me?.id
                  const meta = roleMeta(member.role)
                  const locked = !isAdmin || isSelf
                  return (
                    <tr key={member.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={member.full_name} src={member.avatar_url} size="sm" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-slate-800">
                              {member.full_name}
                              {isSelf ? <Badge tone="slate">You</Badge> : null}
                            </p>
                            <p className="truncate text-[11.5px] text-slate-500">{member.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {locked ? (
                          <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset', meta.className)}>
                            {meta.label}
                          </span>
                        ) : (
                          <select
                            value={member.role}
                            onChange={(event) =>
                              updateMember.mutate({ member, patch: { role: event.target.value as UserRole } })
                            }
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[12px] font-medium text-slate-700 focus:border-brand-500 focus:outline-none"
                          >
                            {roleOptions.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {locked ? (
                          <span className="text-[12.5px] text-slate-600">
                            {branches.find((branch) => branch.id === member.branch_id)?.name ?? '—'}
                          </span>
                        ) : (
                          <select
                            value={member.branch_id ?? ''}
                            onChange={(event) =>
                              updateMember.mutate({
                                member,
                                patch: { branch_id: event.target.value || null },
                              })
                            }
                            className="h-8 max-w-[160px] rounded-lg border border-slate-200 bg-white px-2 text-[12px] font-medium text-slate-700 focus:border-brand-500 focus:outline-none"
                          >
                            <option value="">Unassigned</option>
                            {branches.map((branch) => (
                              <option key={branch.id} value={branch.id}>
                                {branch.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {locked ? (
                          <Badge tone={member.is_active ? 'brand' : 'rose'}>
                            {member.is_active ? 'Active' : 'Suspended'}
                          </Badge>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              updateMember.mutate({ member, patch: { is_active: !member.is_active } })
                            }
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset transition',
                              member.is_active
                                ? 'bg-brand-50 text-brand-700 ring-brand-200 hover:bg-brand-100'
                                : 'bg-rose-50 text-rose-700 ring-rose-200 hover:bg-rose-100',
                            )}
                          >
                            {member.is_active ? 'Active' : 'Suspended'}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-600">
                        {member.last_login_at ? timeAgo(member.last_login_at) : 'Never'}
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-500">{formatDate(member.created_at)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Add a staff member"
        description="Colleagues create their own login, then you assign the right role."
        footer={
          <Button variant="secondary" onClick={() => setInviteOpen(false)}>
            Done
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">
              <Mail className="h-3.5 w-3.5" /> Invite link
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-[12px] text-slate-700">
                {signupUrl}
              </code>
              <Button
                size="sm"
                variant="secondary"
                onClick={copyLink}
                leftIcon={copied ? <Check className="h-3.5 w-3.5 text-brand-600" /> : <Copy className="h-3.5 w-3.5" />}
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>
          <ol className="space-y-2.5 text-[13px] text-slate-600">
            {[
              'Share the link — your colleague signs up with their work email.',
              'Their account is created as a Cashier with no branch.',
              'Change their role and branch in this table.',
              'Suspend the account any time; the audit trail keeps their history.',
            ].map((step, index) => (
              <li key={step} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10.5px] font-bold text-brand-700 ring-1 ring-inset ring-brand-200">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      </Modal>
    </div>
  )
}
