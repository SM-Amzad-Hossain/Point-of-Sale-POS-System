import { Download, Printer, type LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardContent } from '../ui/Card'
import { Select } from '../ui/Select'
import { cn, formatDate } from '../../lib/utils'
import { downloadCsv, fileStamp, rangePresets, type CsvColumn } from '../../lib/reports'

export const reportLinks = [
  { to: '/reports', label: 'Sales' },
  { to: '/reports/purchases', label: 'Purchases' },
  { to: '/reports/stock', label: 'Stock' },
  { to: '/reports/cash', label: 'Cash & shifts' },
  { to: '/reports/statements', label: 'Statements' },
]

export function ReportTabs() {
  return (
    <div className="no-print mb-4 inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      {reportLinks.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.to === '/reports'}
          className={({ isActive }) =>
            cn(
              'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition',
              isActive ? 'bg-ink-900 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800',
            )
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </div>
  )
}

export function RangePicker({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: string
  to: string
  onFrom: (value: string) => void
  onTo: (value: string) => void
}) {
  const active = rangePresets.find((preset) => preset.from() === from && preset.to() === to)?.key ?? 'custom'
  const apply = (key: string) => {
    const preset = rangePresets.find((entry) => entry.key === key)
    if (!preset) return
    onFrom(preset.from())
    onTo(preset.to())
  }

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Select
        value={active}
        onChange={(event) => apply(event.target.value)}
        options={[...rangePresets.map((preset) => ({ value: preset.key, label: preset.label })), { value: 'custom', label: 'Custom range' }]}
        containerClassName="w-36"
        aria-label="Date preset"
      />
      <input
        type="date"
        value={from}
        onChange={(event) => onFrom(event.target.value)}
        aria-label="From date"
        className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
      />
      <input
        type="date"
        value={to}
        onChange={(event) => onTo(event.target.value)}
        aria-label="To date"
        className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
      />
    </div>
  )
}

export function ReportActions<T>({
  from,
  to,
  rows,
  columns,
  filename,
}: {
  from: string
  to: string
  rows: T[]
  columns: CsvColumn<T>[]
  filename: string
}) {
  return (
    <div className="no-print flex items-center gap-2">
      <Button variant="secondary" onClick={() => window.print()} leftIcon={<Printer className="h-4 w-4" />}>
        Print
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          const done = downloadCsv(`${filename}_${fileStamp(from, to)}`, rows, columns)
          if (done) toast.success('CSV downloaded')
          else toast.error('Nothing to export for this range')
        }}
        leftIcon={<Download className="h-4 w-4" />}
      >
        Export CSV
      </Button>
    </div>
  )
}

export interface StatItem {
  label: string
  value: string
  hint: string
  icon: LucideIcon
}

export function StatGrid({ stats, columns = 4 }: { stats: StatItem[]; columns?: 3 | 4 }) {
  return (
    <div className={cn('mb-5 grid gap-4 sm:grid-cols-2', columns === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
      {stats.map((stat) => (
        <Card key={stat.label}>
          <CardContent className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
              <p className="mt-1 text-[23px] font-bold leading-tight tracking-tight text-slate-900">{stat.value}</p>
              <p className="mt-0.5 text-[12px] text-slate-500">{stat.hint}</p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
              <stat.icon className="h-4 w-4" />
            </span>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export function RangeBadge({ from, to }: { from: string; to: string }) {
  return <Badge tone="brand">{from ? `${formatDate(from)} → ${formatDate(to)}` : `Up to ${formatDate(to)}`}</Badge>
}

export function ReportEmpty({ colSpan, message }: { colSpan: number; message: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-[12.5px] text-slate-400">
        {message}
      </td>
    </tr>
  )
}

export const thClass = 'px-4 py-2.5'
export const tdClass = 'px-4 py-2.5'
export const headRowClass =
  'border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wide text-slate-400'
export const rowClass = 'border-b border-slate-50 last:border-0 hover:bg-slate-50/60'
