import { ChevronsLeft, ChevronsRight, Sparkles, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../lib/permissions'
import { cn } from '../../lib/utils'
import { allNavItems, navigation, phases } from '../../modules/navigation'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  const { role } = useAuth()

  const livePhases = phases.filter((phase) => {
    const items = allNavItems.filter((item) => item.phase === phase.number)
    return items.length > 0 && items.every((item) => item.status === 'live')
  })
  const currentPhase = livePhases[livePhases.length - 1] ?? phases[0]
  const nextPhase = phases.find((phase) => !livePhases.includes(phase))

  return (
    <>
      <div
        className={cn(
          'fixed inset-0 z-40 bg-ink-950/60 backdrop-blur-sm transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-50 flex flex-col bg-gradient-to-b from-ink-900 via-ink-900 to-ink-950 text-slate-300 transition-[width,transform] duration-200',
          'border-r border-white/5',
          collapsed ? 'w-[78px]' : 'w-[264px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-16 items-center gap-3 px-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-sm font-black text-white shadow-lg shadow-brand-900/40">
            N
          </span>
          {!collapsed ? (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold tracking-tight text-white">Nexus POS</p>
              <p className="truncate text-[11px] font-medium text-slate-500">Retail operations suite</p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-6 pt-2">
          {navigation.map((group) => {
            const items = group.items.filter((item) => can(role, item.module))
            if (items.length === 0) return null
            return (
              <div key={group.label}>
                {!collapsed ? (
                  <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    {group.label}
                  </p>
                ) : (
                  <div className="mx-2 mb-2 h-px bg-white/5" />
                )}
                <ul className="space-y-0.5">
                  {items.map((item) => (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={onCloseMobile}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors',
                            collapsed && 'justify-center px-0',
                            isActive
                              ? 'bg-white/[0.08] text-white ring-1 ring-inset ring-white/10'
                              : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {isActive ? (
                              <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-brand-400" />
                            ) : null}
                            <item.icon
                              className={cn(
                                'h-[17px] w-[17px] shrink-0 transition-colors',
                                isActive ? 'text-brand-300' : 'text-slate-500 group-hover:text-slate-300',
                              )}
                            />
                            {!collapsed ? (
                              <>
                                <span className="truncate">{item.label}</span>
                                {item.status === 'soon' ? (
                                  <span className="ml-auto rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 ring-1 ring-inset ring-white/10">
                                    P{item.phase}
                                  </span>
                                ) : null}
                              </>
                            ) : null}
                          </>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </nav>

        <div className="border-t border-white/5 p-3">
          {!collapsed ? (
            <div className="mb-3 rounded-xl bg-gradient-to-br from-brand-500/15 to-brand-700/5 p-3 ring-1 ring-inset ring-brand-400/20">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-brand-300">
                <Sparkles className="h-3.5 w-3.5" />
                Phase {currentPhase.number} live
              </div>
              <p className="mt-1 text-[12px] leading-snug text-slate-400">
                {currentPhase.title}.{' '}
                {nextPhase ? `${nextPhase.title} lands next.` : 'Every phase is now live.'}
              </p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-slate-500 transition hover:bg-white/5 hover:text-slate-200',
              collapsed && 'justify-center',
            )}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            {!collapsed ? 'Collapse menu' : null}
          </button>
        </div>
      </aside>
    </>
  )
}
