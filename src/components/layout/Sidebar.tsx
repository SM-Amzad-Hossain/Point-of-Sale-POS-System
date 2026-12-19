import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, ChevronsLeft, ChevronsRight, X } from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../lib/permissions'
import type { UserRole } from '../../lib/types'
import { cn } from '../../lib/utils'
import { allNavItems, navigation } from '../../modules/navigation'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

const DEFAULT_ORDER = navigation.map((group) => group.label)

/** Menus are ordered by the workflow each role actually runs all day. */
const roleOrder: Record<UserRole, string[]> = {
  admin: DEFAULT_ORDER,
  manager: DEFAULT_ORDER,
  accountant: ['Overview', 'Finance', 'Insights', 'Selling', 'Purchasing', 'Relationships', 'System'],
  storekeeper: ['Overview', 'Inventory', 'Catalogue', 'Purchasing', 'Relationships', 'Insights', 'System'],
  cashier: ['Overview', 'Selling', 'Relationships', 'System'],
}

const isUnder = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`)

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  const { role } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [flyout, setFlyout] = useState<string | null>(null)
  const [openMenus, setOpenMenus] = useState<string[]>([])

  useEffect(() => {
    const under = allNavItems
      .filter((item) => isUnder(window.location.pathname, item.to))
      .sort((a, b) => b.to.length - a.to.length)[0]?.to
    const group = navigation.find((menu) => menu.items.some((item) => item.to === under))
    if (group) setOpenMenus([group.label])
  }, [])

  const bestMatch = useMemo(() => {
    return allNavItems
      .filter((item) => isUnder(pathname, item.to))
      .sort((a, b) => b.to.length - a.to.length)[0]?.to
  }, [pathname])

  const menus = useMemo(() => {
    const order = role ? roleOrder[role] : DEFAULT_ORDER
    const rank = new Map(order.map((label, index) => [label, index]))
    return navigation
      .map((group) => ({ ...group, items: group.items.filter((item) => can(role, item.module)) }))
      .filter((group) => group.items.length > 0)
      .sort((a, b) => (rank.get(a.label) ?? 999) - (rank.get(b.label) ?? 999))
  }, [role])

  const activeMenu = menus.find((group) => group.items.some((item) => item.to === bestMatch))

  useEffect(() => {
    if (!activeMenu) return
    setOpenMenus((current) => (current.includes(activeMenu.label) ? current : [...current, activeMenu.label]))
  }, [activeMenu])

  const isOpen = (label: string) => openMenus.includes(label)

  const toggleMenu = (label: string) => {
    setOpenMenus((current) =>
      current.includes(label) ? current.filter((entry) => entry !== label) : [...current, label],
    )
  }

  const rowClasses = (active: boolean) =>
    cn(
      'group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
      active ? 'bg-white/[0.07] text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
    )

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

        <nav
          className={cn(
            'flex-1 px-3 pb-6 pt-1',
            collapsed ? 'overflow-visible' : 'overflow-y-auto',
          )}
        >
          <ul className="space-y-0.5">
            {menus.map((group) => {
              const single = group.items.length === 1
              const activeChild = group.items.find((item) => item.to === bestMatch)
              const open = isOpen(group.label)

              if (collapsed) {
                return (
                  <li
                    key={group.label}
                    className="relative"
                    onMouseEnter={() => setFlyout(group.label)}
                    onMouseLeave={() => setFlyout(null)}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        navigate(group.items[0].to)
                        onCloseMobile()
                      }}
                      title={group.label}
                      aria-label={group.label}
                      className={cn(rowClasses(Boolean(activeChild)), 'justify-center px-0')}
                    >
                      {activeChild ? (
                        <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-brand-400" />
                      ) : null}
                      <group.icon
                        className={cn('h-[18px] w-[18px] shrink-0', activeChild ? 'text-brand-300' : 'text-slate-500')}
                      />
                    </button>

                    {flyout === group.label ? (
                      <div className="absolute left-full top-0 z-50 ml-2 w-56 rounded-xl border border-white/10 bg-ink-900 p-1.5 shadow-pop">
                        <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                          {group.label}
                        </p>
                        {group.items.map((item) => (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            onClick={onCloseMobile}
                            className={cn(
                              'flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] transition-colors',
                              item.to === bestMatch
                                ? 'bg-white/[0.08] text-white'
                                : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                            )}
                          >
                            <item.icon className="h-4 w-4 shrink-0 opacity-70" />
                            {item.label}
                          </NavLink>
                        ))}
                      </div>
                    ) : null}
                  </li>
                )
              }

              if (single) {
                const item = group.items[0]
                return (
                  <li key={group.label}>
                    <NavLink
                      to={item.to}
                      onClick={onCloseMobile}
                      className={({ isActive }) => rowClasses(isActive)}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive ? (
                            <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-brand-400" />
                          ) : null}
                          <item.icon
                            className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-brand-300' : 'text-slate-500')}
                          />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                )
              }

              return (
                <li key={group.label} className="group/menu">
                  <div
                    className={cn(
                      'relative flex items-center rounded-lg transition-colors',
                      activeChild ? 'bg-white/[0.07] text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                    )}
                  >
                    {activeChild && !open ? (
                      <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-brand-400" />
                    ) : null}
                    <NavLink
                      to={group.items[0].to}
                      onClick={onCloseMobile}
                      className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-2.5 text-[13px] font-medium"
                    >
                      <group.icon
                        className={cn('h-[18px] w-[18px] shrink-0', activeChild ? 'text-brand-300' : 'text-slate-500')}
                      />
                      <span className="truncate">{group.label}</span>
                    </NavLink>
                    <button
                      type="button"
                      onClick={() => toggleMenu(group.label)}
                      aria-expanded={open}
                      aria-controls={`menu-${group.label.replace(/\s+/g, '-').toLowerCase()}`}
                      aria-label={`${open ? 'Collapse' : 'Expand'} ${group.label}`}
                      className="mr-1 shrink-0 rounded-md p-1.5 text-slate-500 transition hover:bg-white/5 hover:text-slate-200"
                    >
                      <ChevronRight
                        className={cn(
                          'h-3.5 w-3.5 transition',
                          'group-hover/menu:rotate-90 group-hover/menu:text-slate-300',
                          open && 'rotate-90 text-slate-300',
                        )}
                      />
                    </button>
                  </div>

                  <ul
                    id={`menu-${group.label.replace(/\s+/g, '-').toLowerCase()}`}
                    className={cn(
                      'mt-0.5 space-y-0.5 pb-1 pl-3',
                      open ? 'block' : 'hidden group-hover/menu:block',
                    )}
                  >
                    {group.items.map((item) => {
                      const active = item.to === bestMatch
                      return (
                        <li key={item.to}>
                          <NavLink
                            to={item.to}
                            onClick={onCloseMobile}
                            className={cn(
                              'relative block rounded-lg py-1.5 pl-6 pr-2 text-[12.5px] leading-5 transition-colors',
                              active
                                ? 'bg-brand-500/10 font-semibold text-brand-200 before:absolute before:left-2 before:top-1/2 before:h-1 before:w-1 before:-translate-y-1/2 before:rounded-full before:bg-brand-400'
                                : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                            )}
                          >
                            {item.label}
                          </NavLink>
                        </li>
                      )
                    })}
                  </ul>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="border-t border-white/5 p-3">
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
