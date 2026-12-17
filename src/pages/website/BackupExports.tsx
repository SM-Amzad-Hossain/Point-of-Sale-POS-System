import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarClock,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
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
import { useAuth } from '../../context/AuthProvider'
import { logActivity, supabase } from '../../lib/supabase'
import { formatDateTime } from '../../lib/utils'
import {
  buildSnapshot,
  datasets,
  downloadCsv,
  downloadJson,
  fetchTableForCsv,
  nextRun,
  planRestore,
  restorableTables,
  restoreWebsiteContent,
  stamp,
  tablesFor,
  type DatasetKey,
  type RestorePlan,
} from '../../lib/backup'

interface ExportSchedule {
  id: string
  name: string
  frequency: 'daily' | 'weekly' | 'monthly'
  dataset: DatasetKey
  format: 'json' | 'csv'
  recipient: string | null
  is_active: boolean
  last_run_at: string | null
  last_rows: number | null
  created_at: string
}

type Draft = {
  id?: string
  name: string
  frequency: ExportSchedule['frequency']
  dataset: DatasetKey
  format: ExportSchedule['format']
  recipient: string
  is_active: boolean
}

const emptyDraft = (): Draft => ({
  name: '',
  frequency: 'weekly',
  dataset: 'full',
  format: 'json',
  recipient: '',
  is_active: true,
})

export function BackupExports() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState<string | null>(null)
  const [progress, setProgress] = useState('')
  const [csvDataset, setCsvDataset] = useState<DatasetKey>('catalog')
  const [csvTable, setCsvTable] = useState('products')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ExportSchedule | null>(null)
  const [restorePlan, setRestorePlan] = useState<RestorePlan | null>(null)
  const [restorePayload, setRestorePayload] = useState<unknown>(null)
  const [restoreName, setRestoreName] = useState('')

  const { data: schedules = [], isLoading } = useQuery({
    queryKey: ['export-schedules'],
    queryFn: async () => {
      const { data, error } = await supabase.from('export_schedules').select('*').order('created_at')
      if (error) throw new Error(error.message)
      return (data ?? []) as ExportSchedule[]
    },
  })

  const dueSchedules = useMemo(() => schedules.filter((schedule) => nextRun(schedule.frequency, schedule.last_run_at).due), [schedules])

  async function runSnapshot(key: DatasetKey, filename: string) {
    setBusy(key)
    setProgress('')
    try {
      const snapshot = await buildSnapshot(key, (table) => setProgress(table))
      downloadJson(snapshot, filename)
      const total = snapshot.meta.tables.reduce((sum, table) => sum + table.rows, 0)
      toast.success(`Snapshot downloaded (${total.toLocaleString()} rows)`)
      await logActivity('backup.snapshot', 'backup', null, { dataset: key, rows: total })
      return total
    } finally {
      setBusy(null)
      setProgress('')
    }
  }

  const runSchedule = useMutation({
    mutationFn: async (schedule: ExportSchedule) => {
      setBusy(schedule.id)
      setProgress(schedule.dataset)
      const filename = `nexus-${schedule.dataset}-${stamp()}`
      let rows = 0
      if (schedule.format === 'csv') {
        const tables = tablesFor(schedule.dataset)
        for (const table of tables) {
          const data = await fetchTableForCsv(table)
          if (data.length) downloadCsv(data, `${filename}-${table}`)
          rows += data.length
        }
      } else {
        const snapshot = await buildSnapshot(schedule.dataset, (table) => setProgress(table))
        downloadJson(snapshot, filename)
        rows = snapshot.meta.tables.reduce((sum, table) => sum + table.rows, 0)
      }
      const { error } = await supabase
        .from('export_schedules')
        .update({ last_run_at: new Date().toISOString(), last_rows: rows })
        .eq('id', schedule.id)
      if (error) throw new Error(error.message)
      await logActivity('backup.schedule_run', 'export_schedule', schedule.id, { dataset: schedule.dataset, rows })
      return rows
    },
    onSuccess: (rows) => {
      toast.success(`Export downloaded (${rows.toLocaleString()} rows)`)
      void queryClient.invalidateQueries({ queryKey: ['export-schedules'] })
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => {
      setBusy(null)
      setProgress('')
    },
  })

  const saveSchedule = useMutation({
    mutationFn: async (payload: Draft) => {
      const row = {
        name: payload.name.trim(),
        frequency: payload.frequency,
        dataset: payload.dataset,
        format: payload.format,
        recipient: payload.recipient.trim() || null,
        is_active: payload.is_active,
      }
      if (payload.id) {
        const { error } = await supabase.from('export_schedules').update(row).eq('id', payload.id)
        if (error) throw new Error(error.message)
      } else {
        const { error } = await supabase.from('export_schedules').insert({ ...row, created_by: profile?.id ?? null })
        if (error) throw new Error(error.message)
      }
      await logActivity('backup.schedule_saved', 'export_schedule', payload.id ?? null, { name: row.name })
    },
    onSuccess: () => {
      toast.success('Schedule saved')
      setDraft(null)
      void queryClient.invalidateQueries({ queryKey: ['export-schedules'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggleSchedule = useMutation({
    mutationFn: async (schedule: ExportSchedule) => {
      const { error } = await supabase
        .from('export_schedules')
        .update({ is_active: !schedule.is_active })
        .eq('id', schedule.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['export-schedules'] }),
    onError: (error: Error) => toast.error(error.message),
  })

  const removeSchedule = useMutation({
    mutationFn: async (schedule: ExportSchedule) => {
      const { error } = await supabase.from('export_schedules').delete().eq('id', schedule.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      toast.success('Schedule removed')
      setDeleteTarget(null)
      void queryClient.invalidateQueries({ queryKey: ['export-schedules'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  async function pickRestoreFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      setRestorePlan(planRestore(parsed))
      setRestorePayload(parsed)
      setRestoreName(file.name)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not read that file')
    }
  }

  const restore = useMutation({
    mutationFn: async (payload: unknown) => {
      setBusy('restore')
      return restoreWebsiteContent(payload, (table) => setProgress(table))
    },
    onSuccess: async (rows) => {
      toast.success(`${rows} website rows restored`)
      await logActivity('backup.restore_website', 'backup', null, { rows })
      setRestorePlan(null)
      setRestorePayload(null)
      void queryClient.invalidateQueries()
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => {
      setBusy(null)
      setProgress('')
    },
  })

  async function runCsv() {
    setBusy('csv')
    try {
      const rows = await fetchTableForCsv(csvTable)
      downloadCsv(rows, `nexus-${csvTable}-${stamp()}`)
      toast.success(`${rows.length.toLocaleString()} rows exported`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Export failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Backup & exports"
        description="Download a complete copy of the business data, keep scheduled exports on track, and restore website content from a snapshot."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-[12px] font-semibold text-brand-700">
            <DatabaseBackup className="h-4 w-4" /> {dueSchedules.length} export{dueSchedules.length === 1 ? '' : 's'} due
          </span>
        }
      />

      <div className="mb-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[13px] text-slate-600">
        <span className="font-semibold text-slate-800">How this works.</span> Files are built in your browser straight from
        the live data and saved to your downloads folder. Keep them somewhere safe (a drive, a pen drive, your accountant's
        inbox). Schedules remind you when the next copy is due and download it in one click.
      </div>

      <section className="grid gap-4 lg:grid-cols-3">
        {datasets
          .filter((dataset) => dataset.key !== 'full')
          .map((dataset) => (
            <Card key={dataset.key} className="flex flex-col p-4">
              <div className="flex items-center gap-2">
                <FileJson className="h-4 w-4 text-brand-600" />
                <p className="text-[13px] font-semibold text-slate-800">{dataset.label}</p>
              </div>
              <p className="mt-1 flex-1 text-[12px] leading-relaxed text-slate-500">{dataset.description}</p>
              <p className="mt-2 text-[11px] text-slate-400">{dataset.tables.length} tables</p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-3 w-fit"
                loading={busy === dataset.key}
                onClick={() => void runSnapshot(dataset.key, `nexus-${dataset.key}-${stamp()}`)}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                Snapshot
              </Button>
            </Card>
          ))}

        <Card className="flex flex-col justify-between bg-ink-900 p-4 text-white">
          <div>
            <div className="flex items-center gap-2">
              <DatabaseBackup className="h-4 w-4 text-brand-300" />
              <p className="text-[13px] font-semibold">Everything</p>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-white/70">
              Every table in dependency order. This is the file to keep off-site.
            </p>
            <p className="mt-2 text-[11px] text-white/50">{tablesFor('full').length} tables</p>
          </div>
          <Button
            size="sm"
            className="mt-3 w-fit bg-white text-ink-900 hover:bg-brand-50"
            loading={busy === 'full'}
            onClick={() => void runSnapshot('full', `nexus-full-${stamp()}`)}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            Full snapshot
          </Button>
        </Card>
      </section>

      {busy ? (
        <p className="mt-3 flex items-center gap-2 text-[12px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading {progress || 'data'}…
        </p>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-800">Scheduled exports</p>
              <p className="text-[11px] text-slate-500">A reminder and one-click download for routine copies.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setDraft(emptyDraft())} leftIcon={<Plus className="h-3.5 w-3.5" />}>
              Add
            </Button>
          </div>

          {isLoading ? (
            <p className="py-10 text-center text-sm text-slate-500">Loading schedules…</p>
          ) : schedules.length === 0 ? (
            <EmptyState icon={CalendarClock} title="No schedules yet" description="Add a weekly or monthly export so copies are not forgotten." />
          ) : (
            <div className="divide-y divide-slate-100">
              {schedules.map((schedule) => {
                const run = nextRun(schedule.frequency, schedule.last_run_at)
                return (
                  <div key={schedule.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-semibold text-slate-900">{schedule.name}</span>
                        <Badge tone={schedule.is_active ? (run.due ? 'amber' : 'brand') : 'slate'}>
                          {schedule.is_active ? run.label : 'Paused'}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {schedule.frequency} · {schedule.dataset} · {schedule.format.toUpperCase()}
                        {schedule.recipient ? ` · ${schedule.recipient}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {schedule.last_run_at
                          ? `Last run ${formatDateTime(schedule.last_run_at)} · ${(schedule.last_rows ?? 0).toLocaleString()} rows`
                          : 'Never run'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSchedule.mutate(schedule)}
                        title={schedule.is_active ? 'Pause' : 'Resume'}
                      >
                        {schedule.is_active ? 'Pause' : 'Resume'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={busy === schedule.id}
                        onClick={() => runSchedule.mutate(schedule)}
                        leftIcon={<Play className="h-3.5 w-3.5" />}
                      >
                        Run
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${schedule.name}`}
                        onClick={() => setDeleteTarget(schedule)}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-brand-600" />
              <p className="text-[13px] font-semibold text-slate-800">Spreadsheet export</p>
            </div>
            <p className="mt-1 text-[12px] text-slate-500">One table as CSV for Excel or Google Sheets.</p>
            <div className="mt-3 space-y-2">
              <Select
                value={csvDataset}
                onChange={(event) => {
                  const key = event.target.value as DatasetKey
                  setCsvDataset(key)
                  setCsvTable(tablesFor(key)[0] ?? '')
                }}
                options={datasets.map((dataset) => ({ value: dataset.key, label: dataset.label }))}
              />
              <Select
                value={csvTable}
                onChange={(event) => setCsvTable(event.target.value)}
                options={tablesFor(csvDataset).map((table) => ({
                  value: table,
                  label: table.replace(/_/g, ' '),
                }))}
              />
              <Button size="sm" className="w-full" loading={busy === 'csv'} onClick={() => void runCsv()} leftIcon={<Download className="h-3.5 w-3.5" />}>
                Download CSV
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-amber-600" />
              <p className="text-[13px] font-semibold text-slate-800">Restore website content</p>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
              Upload a snapshot to put notices, events, gallery and team profiles back. Operational and financial data is
              not restored from the browser; that needs a database administrator.
            </p>
            <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-4 text-[12px] font-semibold text-slate-600 transition hover:bg-slate-50">
              <Upload className="h-4 w-4" /> Choose a backup file
              <input type="file" accept="application/json,.json" onChange={pickRestoreFile} className="hidden" />
            </label>
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit schedule' : 'New schedule'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button loading={saveSchedule.isPending} disabled={!draft?.name.trim()} onClick={() => draft && saveSchedule.mutate(draft)}>
              Save schedule
            </Button>
          </div>
        }
      >
        {draft ? (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
            <Input label="Name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Weekly website snapshot" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="How often"
                value={draft.frequency}
                onChange={(event) => setDraft({ ...draft, frequency: event.target.value as Draft['frequency'] })}
                options={[
                  { value: 'daily', label: 'Every day' },
                  { value: 'weekly', label: 'Every week' },
                  { value: 'monthly', label: 'Every month' },
                ]}
              />
              <Select
                label="Dataset"
                value={draft.dataset}
                onChange={(event) => setDraft({ ...draft, dataset: event.target.value as DatasetKey })}
                options={datasets.map((dataset) => ({ value: dataset.key, label: dataset.label }))}
              />
              <Select
                label="File type"
                value={draft.format}
                onChange={(event) => setDraft({ ...draft, format: event.target.value as Draft['format'] })}
                options={[
                  { value: 'json', label: 'JSON snapshot' },
                  { value: 'csv', label: 'CSV files' },
                ]}
              />
              <Input
                label="Send a reminder to"
                type="email"
                value={draft.recipient}
                onChange={(event) => setDraft({ ...draft, recipient: event.target.value })}
                placeholder="you@yourbusiness.com"
                hint="Optional. Shown on the schedule."
              />
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <Switch
                checked={draft.is_active}
                onChange={(value) => setDraft({ ...draft, is_active: value })}
                label="Keep this schedule active"
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove schedule"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep it
            </Button>
            <Button variant="danger" loading={removeSchedule.isPending} onClick={() => deleteTarget && removeSchedule.mutate(deleteTarget)}>
              Remove
            </Button>
          </div>
        }
      >
        <p className="px-5 py-4 text-sm text-slate-600">
          Remove <span className="font-semibold text-slate-900">{deleteTarget?.name}</span>? Files you already downloaded are
          not affected.
        </p>
      </Modal>

      <Modal
        open={Boolean(restorePlan)}
        onClose={() => {
          setRestorePlan(null)
          setRestorePayload(null)
        }}
        title="Restore from snapshot"
        description={restoreName}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setRestorePlan(null)
                setRestorePayload(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={restore.isPending}
              onClick={() => restorePayload !== null && restore.mutate(restorePayload)}
              leftIcon={<RotateCcw className="h-4 w-4" />}
            >
              Restore website content
            </Button>
          </div>
        }
      >
        {restorePlan ? (
          <div className="max-h-[60vh] space-y-3 overflow-y-auto px-5 py-4">
            <p className="text-[13px] text-slate-600">
              Snapshot taken {formatDateTime(restorePlan.createdAt)} · {restorePlan.totalRows.toLocaleString()} rows across{' '}
              {restorePlan.tables.length} tables.
            </p>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {restorePlan.tables.map((table) => (
                <div key={table.table} className="flex items-center justify-between px-3 py-2 text-[12px]">
                  <span className="font-medium text-slate-700">{table.table.replace(/_/g, ' ')}</span>
                  <span className="flex items-center gap-2 text-slate-500">
                    {table.rows.toLocaleString()} rows
                    {table.restorable ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-brand-600" />
                    ) : (
                      <span className="text-[11px] text-slate-400">not restored</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-800 ring-1 ring-amber-100">
              Rows are matched by their internal ID: existing website content is updated, missing content is added. Nothing is
              deleted. {restorableTables.length} website tables are supported.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
