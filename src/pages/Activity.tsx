import { useQuery } from '@tanstack/react-query'
import { Activity as ActivityIcon, Clock3, Eye, RefreshCw, Search, ShieldAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '../components/layout/PageHeader'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Select } from '../components/ui/Select'
import { supabase } from '../lib/supabase'
import type { AuditLog } from '../lib/types'
import { formatDateTime, timeAgo } from '../lib/utils'

const toneFor = (action: string) => {
  if (action.startsWith('branch')) return 'indigo' as const
  if (action.startsWith('team')) return 'amber' as const
  if (action.startsWith('settings')) return 'brand' as const
  if (action.startsWith('profile')) return 'sky' as const
  return 'slate' as const
}

export function Activity() {
  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [selected, setSelected] = useState<AuditLog | null>(null)

  const { data: logs = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ['activity', 200],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw new Error(error.message)
      return (data ?? []) as AuditLog[]
    },
  })

  const actions = useMemo(() => Array.from(new Set(logs.map((log) => log.action))).sort(), [logs])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return logs.filter((log) => {
      const matchesTerm =
        !term ||
        (log.user_email ?? '').toLowerCase().includes(term) ||
        log.action.toLowerCase().includes(term) ||
        (log.entity ?? '').toLowerCase().includes(term)
      const matchesAction = !actionFilter || log.action === actionFilter
      return matchesTerm && matchesAction
    })
  }, [logs, search, actionFilter])

  return (
    <div>
      <PageHeader
        title="Activity log"
        description="A permanent audit trail of settings changes, branch edits and staff updates."
        actions={
          <Button
            variant="secondary"
            onClick={() => void refetch()}
            loading={isFetching}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Refresh
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            placeholder="Search user, action or entity"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            containerClassName="sm:max-w-sm"
          />
          <Select
            value={actionFilter}
            onChange={(event) => setActionFilter(event.target.value)}
            options={[{ value: '', label: 'All actions' }, ...actions.map((action) => ({ value: action, label: action }))]}
            containerClassName="sm:w-52"
          />
          <span className="ml-auto text-[12px] font-medium text-slate-400">{filtered.length} entries</span>
        </div>

        {isLoading ? (
          <CardContent className="py-16 text-center text-sm text-slate-500">Loading audit trail…</CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title="Nothing recorded yet"
            description="Save a setting, edit a branch or update a team member and it will appear here instantly."
          />
        ) : (
          <ul className="divide-y divide-slate-50">
            {filtered.map((log) => (
              <li key={log.id} className="flex items-start gap-3 px-4 py-3 transition hover:bg-slate-50/60">
                <Avatar name={log.user_email ?? 'System'} size="xs" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-semibold text-slate-800">{log.user_email ?? 'System'}</p>
                    <Badge tone={toneFor(log.action)}>{log.action}</Badge>
                    {log.entity ? <span className="text-[11.5px] text-slate-400">on {log.entity}</span> : null}
                  </div>
                  <p className="mt-0.5 flex items-center gap-3 text-[11.5px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="h-3 w-3" /> {formatDateTime(log.created_at)}
                    </span>
                    <span>{timeAgo(log.created_at)}</span>
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected(log)}
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                >
                  Details
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[11.5px] text-slate-400">
        <ActivityIcon className="h-3.5 w-3.5" />
        Audit entries are append-only and readable by administrators and managers.
      </p>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Activity details"
        description={selected ? `${selected.action} · ${formatDateTime(selected.created_at)}` : undefined}
        footer={
          <Button variant="secondary" onClick={() => setSelected(null)}>
            Close
          </Button>
        }
      >
        {selected ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'User', value: selected.user_email ?? 'System' },
                { label: 'Entity', value: selected.entity ?? '—' },
                { label: 'Entity ID', value: selected.entity_id ?? '—' },
                { label: 'Recorded', value: formatDateTime(selected.created_at) },
              ].map((row) => (
                <div key={row.label} className="rounded-lg border border-slate-100 px-3 py-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{row.label}</p>
                  <p className="mt-0.5 truncate text-[12.5px] font-medium text-slate-800">{row.value}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Payload</p>
              <pre className="max-h-64 overflow-auto rounded-xl bg-ink-900 p-3 font-mono text-[11.5px] leading-relaxed text-slate-300">
                {JSON.stringify(selected.details, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
