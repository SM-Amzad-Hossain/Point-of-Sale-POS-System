import { Check, ChevronRight, CircleDot, Rocket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Card, CardContent } from '../components/ui/Card'
import { allNavItems, navigation, phases } from '../modules/navigation'
import { cn, percent } from '../lib/utils'

export function Roadmap() {
  const liveCount = phases.filter((phase) => phase.number === 1).length
  const progress = percent(liveCount, phases.length)

  return (
    <div>
      <PageHeader
        title="Delivery roadmap"
        description="Nexus POS is being built in seven deliberate phases so every module can be tested before the next one lands."
        actions={
          <Badge tone="brand">
            Phase 1 of 7 · {progress}% shipped
          </Badge>
        }
      />

      <Card className="mb-6 overflow-hidden">
        <div className="relative bg-ink-900 px-6 py-6 text-white">
          <div className="grid-pattern absolute inset-0 opacity-30" aria-hidden="true" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-brand-300">
                <Rocket className="h-4 w-4" /> Current build
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight">Foundation &amp; access control</h2>
              <p className="mt-1 max-w-xl text-[13px] text-slate-400">
                Authentication, roles, branches, business identity and the audit trail are live. Everything after this
                builds on those primitives.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {phases.map((phase) => (
                <span
                  key={phase.number}
                  className={cn(
                    'h-1.5 w-8 rounded-full',
                    phase.number === 1 ? 'bg-brand-400' : phase.number === 2 ? 'bg-white/30' : 'bg-white/10',
                  )}
                  title={`Phase ${phase.number}`}
                />
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {phases.map((phase) => {
          const items = allNavItems.filter((item) => item.phase === phase.number)
          const isLive = phase.number === 1
          const isNext = phase.number === 2
          return (
            <Card key={phase.number} className={cn('overflow-hidden', isLive && 'ring-1 ring-brand-200')}>
              <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start">
                <div className="flex items-center gap-3 lg:w-72 lg:shrink-0">
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold',
                      isLive
                        ? 'bg-brand-600 text-white'
                        : isNext
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {isLive ? <Check className="h-5 w-5" /> : phase.number}
                  </span>
                  <div>
                    <p className="flex items-center gap-2 text-[14.5px] font-semibold text-slate-900">
                      {phase.title}
                      {isLive ? <Badge tone="brand">Live</Badge> : isNext ? <Badge tone="amber">Next</Badge> : null}
                    </p>
                    <p className="mt-0.5 text-[12px] text-slate-500">Phase {phase.number} of {phases.length}</p>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-slate-600">{phase.summary}</p>
                  <div className="mt-3 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((item) => (
                      <div
                        key={item.to}
                        className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[12px] text-slate-600"
                      >
                        {item.status === 'live' ? (
                          <CircleDot className="h-3.5 w-3.5 shrink-0 text-brand-600" />
                        ) : (
                          <CircleDot className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                        )}
                        <span className="truncate">{item.label}</span>
                        {item.status === 'live' ? (
                          <Link to={item.to} className="ml-auto inline-flex items-center text-[11px] font-semibold text-brand-700 hover:text-brand-800">
                            Open <ChevronRight className="h-3 w-3" />
                          </Link>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )
        })}
      </div>

      <Card className="mt-6">
        <CardContent>
          <p className="text-[12.5px] leading-relaxed text-slate-500">
            <span className="font-semibold text-slate-700">How each phase ships:</span> the database schema is migrated
            first, then the module UI, then permission rules and the audit trail. Nothing is marked live until it has
            been exercised end to end in the preview.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
