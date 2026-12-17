import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  Gauge,
  Lock,
  MapPin,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { supabase } from '../lib/supabase'
import type { AuditLog, Profile } from '../lib/types'
import { cn, formatDate, greeting, percent, roleMeta, timeAgo } from '../lib/utils'
import { phases } from '../modules/navigation'

const activityLabels: Record<string, string> = {
  'settings.updated': 'updated business settings',
  'team.updated': 'changed a staff account',
  'branch.created': 'added a branch',
  'branch.updated': 'updated a branch',
  'branch.deleted': 'removed a branch',
  'profile.updated': 'updated their profile',
}

function humanise(log: AuditLog) {
  return activityLabels[log.action] ?? log.action.replace(/[._]/g, ' ')
}

export function Dashboard() {
  const { profile, role } = useAuth()
  const { settings, branches, currentBranch, currency } = useSettings()

  const { data: team = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: true })
      if (error) throw new Error(error.message)
      return (data ?? []) as Profile[]
    },
  })

  const { data: activity = [] } = useQuery({
    queryKey: ['activity', 6],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(6)
      if (error) return [] as AuditLog[]
      return (data ?? []) as AuditLog[]
    },
  })

  const activeTeam = team.filter((member) => member.is_active)
  const roleInfo = roleMeta(role)

  const checklist = [
    {
      title: 'Complete the business profile',
      description: 'Trading name, address and contact details appear on every receipt.',
      done: Boolean(settings?.business_name && settings?.phone && settings?.address),
      to: '/settings',
      phase: 1,
    },
    {
      title: 'Set up your branch network',
      description: 'Outlets and warehouses each keep their own stock and registers.',
      done: branches.length > 0,
      to: '/branches',
      phase: 1,
    },
    {
      title: 'Invite the rest of the team',
      description: 'Give cashiers, storekeepers and accountants their own login.',
      done: team.length > 1,
      to: '/team',
      phase: 1,
    },
    {
      title: 'Build the product catalogue',
      description: 'Products, categories, units and barcodes.',
      done: false,
      to: '/products',
      phase: 2,
      locked: true,
    },
    {
      title: 'Load opening stock',
      description: 'Receive opening quantities per branch and set reorder levels.',
      done: false,
      to: '/inventory',
      phase: 3,
      locked: true,
    },
    {
      title: 'Ring up the first sale',
      description: 'Open the POS terminal, scan a barcode and take payment.',
      done: false,
      to: '/pos',
      phase: 4,
      locked: true,
    },
  ]

  const completed = checklist.filter((item) => item.done).length
  const progress = percent(completed, checklist.length)

  const stats = [
    {
      label: 'Team members',
      value: String(team.length),
      hint: `${activeTeam.length} active · ${team.length - activeTeam.length} suspended`,
      icon: Users,
      accent: 'from-brand-500/10 to-brand-500/0 text-brand-600',
    },
    {
      label: 'Branches',
      value: String(branches.length),
      hint: `${branches.filter((branch) => branch.kind === 'warehouse').length} warehouse · ${branches.filter((branch) => branch.kind !== 'warehouse').length} selling point`,
      icon: Building2,
      accent: 'from-indigo-500/10 to-indigo-500/0 text-indigo-600',
    },
    {
      label: 'Your access',
      value: roleInfo.label,
      hint: roleInfo.description,
      icon: ShieldCheck,
      accent: 'from-amber-500/10 to-amber-500/0 text-amber-600',
      small: true,
    },
    {
      label: 'Setup progress',
      value: `${progress}%`,
      hint: `${completed} of ${checklist.length} checklist items complete`,
      icon: Gauge,
      accent: 'from-sky-500/10 to-sky-500/0 text-sky-600',
    },
  ]

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-ink-900 px-6 py-7 text-white shadow-pop sm:px-8">
        <div className="grid-pattern absolute inset-0 opacity-40" aria-hidden="true" />
        <div
          className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-brand-500/25 blur-[100px]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-300">
              {formatDate(new Date(), 'EEEE, dd MMMM yyyy')}
            </p>
            <h1 className="mt-2 text-[26px] font-bold tracking-tight sm:text-[30px]">
              {greeting()}, {profile?.full_name?.split(' ')[0] ?? 'there'}.
            </h1>
            <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-slate-400">
              {settings?.business_name ?? 'Your business'} is running on Phase 1 — identity, branches, staff access
              and the audit trail are live. The catalogue is next.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[11.5px] font-medium text-slate-300 ring-1 ring-inset ring-white/10">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                {currentBranch?.name ?? 'No branch'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[11.5px] font-medium text-slate-300 ring-1 ring-inset ring-white/10">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                {roleInfo.label}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-400/15 px-2.5 py-1 text-[11.5px] font-semibold text-brand-200 ring-1 ring-inset ring-brand-400/30">
                <Sparkles className="h-3.5 w-3.5" />
                Phase 1 of 7
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              to="/pos"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-[13px] font-semibold text-ink-900 shadow-sm transition hover:bg-slate-100"
            >
              <Receipt className="h-4 w-4" />
              POS terminal
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
            </Link>
            <Link
              to="/roadmap"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/10 px-4 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/15 transition hover:bg-white/15"
            >
              Delivery roadmap
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="group relative overflow-hidden">
            <div className={cn('absolute inset-0 bg-gradient-to-br opacity-0 transition group-hover:opacity-100', stat.accent.split(' ').slice(0, 2).join(' '))} />
            <CardContent className="relative">
              <div className="flex items-start justify-between">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 ring-1 ring-inset ring-slate-100', stat.accent.split(' ')[2])}>
                  <stat.icon className="h-4 w-4" />
                </span>
              </div>
              <p className={cn('mt-2 font-bold tracking-tight text-slate-900', stat.small ? 'text-[20px]' : 'text-[26px]')}>
                {stat.value}
              </p>
              <p className="mt-1 line-clamp-2 text-[12px] text-slate-500">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Workspace setup</CardTitle>
                <CardDescription>Get the foundation solid before the first sale.</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <div className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 sm:block">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${progress}%` }} />
                </div>
                <Badge tone="brand">{progress}%</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-1 pt-2">
              {checklist.map((item) => (
                <Link
                  key={item.title}
                  to={item.to}
                  className={cn(
                    'flex items-start gap-3 rounded-xl px-2 py-3 transition',
                    item.locked ? 'opacity-70 hover:bg-slate-50/60' : 'hover:bg-slate-50',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                      item.done
                        ? 'bg-brand-600 text-white'
                        : item.locked
                          ? 'bg-slate-100 text-slate-400'
                          : 'bg-slate-100 text-slate-400 ring-1 ring-inset ring-slate-200',
                    )}
                  >
                    {item.done ? <Check className="h-3.5 w-3.5" /> : item.locked ? <Lock className="h-3 w-3" /> : <Circle className="h-2.5 w-2.5 fill-current" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cn('text-[13.5px] font-semibold', item.done ? 'text-slate-500' : 'text-slate-900')}>
                        {item.title}
                      </span>
                      {item.locked ? <Badge tone="slate">Phase {item.phase}</Badge> : null}
                      {item.done ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700">
                          <CheckCircle2 className="h-3 w-3" /> Done
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] text-slate-500">{item.description}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-300" />
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Delivery roadmap</CardTitle>
                <CardDescription>Seven phases, shipped in order.</CardDescription>
              </div>
              <Link to="/roadmap" className="text-[12.5px] font-semibold text-brand-700 hover:text-brand-800">
                Open roadmap
              </Link>
            </CardHeader>
            <CardContent className="pt-3">
              <ol className="relative space-y-1 before:absolute before:inset-y-2 before:left-[13px] before:w-px before:bg-slate-100">
                {phases.map((phase) => {
                  const isLive = phase.number === 1
                  const isNext = phase.number === 2
                  return (
                    <li key={phase.number} className="relative flex gap-3 rounded-xl px-2 py-2.5 transition hover:bg-slate-50">
                      <span
                        className={cn(
                          'z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-4 ring-white',
                          isLive
                            ? 'bg-brand-600 text-white'
                            : isNext
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        {isLive ? <Check className="h-3.5 w-3.5" /> : phase.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13.5px] font-semibold text-slate-900">{phase.title}</p>
                          {isLive ? <Badge tone="brand">Live now</Badge> : isNext ? <Badge tone="amber">Next up</Badge> : <Badge tone="slate">Planned</Badge>}
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-slate-500">{phase.summary}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Business snapshot</CardTitle>
                <CardDescription>What prints on every document.</CardDescription>
              </div>
              <Link to="/settings" className="text-[12.5px] font-semibold text-brand-700 hover:text-brand-800">
                Edit
              </Link>
            </CardHeader>
            <CardContent className="space-y-3 pt-1">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white text-sm font-black text-brand-700 ring-1 ring-inset ring-slate-200">
                  {settings?.logo_url ? (
                    <img src={settings.logo_url} alt="Business logo" className="h-full w-full object-cover" />
                  ) : (
                    (settings?.business_name ?? 'N').slice(0, 1)
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-slate-900">{settings?.business_name}</p>
                  <p className="flex items-center gap-1 truncate text-[12px] text-slate-500">
                    <MapPin className="h-3 w-3 shrink-0" />
                    {settings?.address ?? 'Add a business address'}
                  </p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Currency', value: `${settings?.currency_symbol} ${settings?.currency_code}` },
                  { label: 'Tax', value: settings?.vat_enabled ? `VAT ${settings.vat_percent}%` : 'Not enabled' },
                  { label: 'Invoice prefix', value: `${settings?.invoice_prefix}-0001` },
                  { label: 'Purchase prefix', value: `${settings?.purchase_prefix}-0001` },
                ].map((row) => (
                  <div key={row.label} className="rounded-xl border border-slate-100 px-3 py-2">
                    <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{row.label}</dt>
                    <dd className="mt-0.5 truncate text-[12.5px] font-medium text-slate-800">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Team</CardTitle>
                <CardDescription>{activeTeam.length} active staff members.</CardDescription>
              </div>
              <Link to="/team" className="text-[12.5px] font-semibold text-brand-700 hover:text-brand-800">
                Manage
              </Link>
            </CardHeader>
            <CardContent className="space-y-2 pt-2">
              {team.slice(0, 4).map((member) => {
                const meta = roleMeta(member.role)
                return (
                  <div key={member.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                    <Avatar name={member.full_name} src={member.avatar_url} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-slate-800">{member.full_name}</p>
                      <p className="truncate text-[11.5px] text-slate-500">{member.email}</p>
                    </div>
                    <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset', meta.className)}>
                      {meta.label}
                    </span>
                  </div>
                )
              })}
              {team.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-slate-500">No staff loaded yet.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent activity</CardTitle>
                <CardDescription>Latest entries in the audit trail.</CardDescription>
              </div>
              <Link to="/activity" className="text-[12.5px] font-semibold text-brand-700 hover:text-brand-800">
                View all
              </Link>
            </CardHeader>
            <CardContent className="pt-2">
              {activity.length === 0 ? (
                <EmptyState
                  icon={Clock3}
                  title="No activity yet"
                  description="Changes to settings, branches and staff will be recorded here."
                  className="py-8"
                />
              ) : (
                <ul className="space-y-3">
                  {activity.map((log) => (
                    <li key={log.id} className="flex gap-3">
                      <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                        <Clock3 className="h-3 w-3" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[12.5px] leading-snug text-slate-700">
                          <span className="font-semibold text-slate-900">{log.user_email?.split('@')[0] ?? 'System'}</span>{' '}
                          {humanise(log)}
                        </p>
                        <p className="text-[11px] text-slate-400">{timeAgo(log.created_at)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <p className="text-center text-[11.5px] text-slate-400">
        Prices display as {currency(1250.5)} · amounts stored in {settings?.currency_code ?? 'BDT'} · timezone{' '}
        {settings?.timezone ?? 'Asia/Dhaka'}
      </p>
    </div>
  )
}
