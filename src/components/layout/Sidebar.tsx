import { useEffect, useMemo, useState } from 'react'
import { ChevronsLeft, ChevronsRight, X } from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../lib/permissions'
import type { UserRole } from '../../lib/types'
import { cn } from '../../lib/utils'
import { allNavItems, navigation, type NavGroup } from '../../modules/navigation'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

type Menu = NavGroup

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
const menuId = (label: string) => `menu-${label.replace(/\s+/g, '-').toLowerCase()}`

/** The panel WordPress shows on hover: it floats beside the sidebar and never pushes the list down. */
function MenuFlyout({
  menu,
  bestMatch,
  onNavigate,
}: {
  menu: Menu
  bestMatch?: string
  onNavigate: () => void
}) {
  return (
    <div className="absolute left-full top-0 z-50 hidden pl-2 lg:group-hover/menu:block">
      <div className="max-h-[75vh] w-60 overflow-y-auto rounded-xl border border-[#ffffff14] bg-ink-900 p-1.5 shadow-pop">
        <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7d8ba1]">{menu.label}</p>
        {menu.items.map((item) => {
          const active = item.to === bestMatch
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={cn(
                'flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] transition-colors',
                active
                  ? 'bg-brand-500/15 font-semibold text-brand-200'
                  : 'text-[#93a1b5] hover:bg-[#ffffff0d] hover:text-[#eef2f8]',
              )}
            >
              <item.icon className={cn('h-4 w-4 shrink-0', active ? 'text-[var(--accent-soft)]' : 'text-[#7d8ba1]')} />
              <span className="truncate">{item.label}</span>
            </NavLink>
          )
        })}
      </div>
    </div>
  )
}

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  const { role } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [openMenu, setOpenMenu] = useState<string | null>(null)

  useEffect(() => {
    const under = allNavItems
      .filter((item) => isUnder(window.location.pathname, item.to))
      .sort((a, b) => b.to.length - a.to.length)[0]?.to
    const group = navigation.find((menu) => menu.items.some((item) => item.to === under))
    if (group) setOpenMenu(group.label)
  }, [])

  const bestMatch = useMemo(
    () =>
      allNavItems
        .filter((item) => isUnder(pathname, item.to))
        .sort((a, b) => b.to.length - a.to.length)[0]?.to,
    [pathname],
  )

  const menus = useMemo<Menu[]>(() => {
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
    setOpenMenu(activeMenu.label)
  }, [activeMenu])

  const isOpen = (label: string) => openMenu === label

  const toggleMenu = (label: string) => setOpenMenu((current) => (current === label ? null : label))

  const rowClasses = (active: boolean) =>
    cn(
      'relative flex cursor-pointer items-center rounded-lg text-[13px] font-medium transition-colors',
      active ? 'bg-[#ffffff12] text-[#f8fafc]' : 'text-[#93a1b5] hover:bg-[#ffffff0a] hover:text-[#eef2f8]',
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
          'no-print fixed inset-y-0 left-0 z-50 flex flex-col bg-gradient-to-b from-ink-900 via-ink-900 to-ink-950 text-[#c3cddd] transition-[width,transform] duration-200',
          'border-r border-[#ffffff0d]',
          collapsed ? 'w-[78px]' : 'w-[264px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-16 items-center gap-3 px-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-deep)] text-sm font-black text-[#f8fafc] shadow-lg shadow-brand-900/40">
            N
          </span>
          {!collapsed ? (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold tracking-tight text-[#f8fafc]">Nexus POS</p>
              <p className="truncate text-[11px] font-medium text-[#7d8ba1]">Retail operations suite</p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[#93a1b5] hover:bg-[#ffffff0d] hover:text-[#ffffff] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-6 pt-1 lg:overflow-visible">
          <ul className="space-y-0.5">
            {menus.map((group) => {
              const single = group.items.length === 1
              const activeChild = group.items.find((item) => item.to === bestMatch)
              const open = isOpen(group.label)

              if (collapsed) {
                return (
                  <li key={group.label} className="group/menu relative">
                    <button
                      type="button"
                      onClick={() => {
                        navigate(group.items[0].to)
                        onCloseMobile()
                      }}
                      title={group.label}
                      aria-label={group.label}
                      className={cn(rowClasses(Boolean(activeChild)), 'w-full justify-center px-0 py-2')}
                    >
                      {activeChild ? (
                        <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-[var(--accent-soft)]" />
                      ) : null}
                      <group.icon
                        className={cn('h-[18px] w-[18px] shrink-0', activeChild ? 'text-[var(--accent-soft)]' : 'text-[#7d8ba1]')}
                      />
                    </button>
                    <MenuFlyout menu={group} bestMatch={bestMatch} onNavigate={onCloseMobile} />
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
                      className={({ isActive }) => cn(rowClasses(isActive), 'w-full gap-3 py-2 pl-2.5 pr-2')}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive ? (
                            <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-[var(--accent-soft)]" />
                          ) : null}
                          <item.icon
                            className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-[var(--accent-soft)]' : 'text-[#7d8ba1]')}
                          />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                )
              }

              return (
                <li key={group.label} className="group/menu relative">
                  <button
                    type="button"
                    onClick={() => toggleMenu(group.label)}
                    aria-expanded={open}
                    aria-controls={menuId(group.label)}
                    className={cn(
                      rowClasses(Boolean(activeChild)),
                      'w-full gap-3 py-2 pl-2.5 pr-2 group-hover/menu:bg-[#ffffff0d]',
                    )}
                  >
                    {activeChild ? (
                      <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-[var(--accent-soft)]" />
                    ) : null}
                    <group.icon
                      className={cn('h-[18px] w-[18px] shrink-0', activeChild ? 'text-[var(--accent-soft)]' : 'text-[#7d8ba1]')}
                    />
                    <span className="flex-1 truncate text-left">{group.label}</span>
                  </button>

                  {open ? (
                    <ul id={menuId(group.label)} className="mt-0.5 space-y-0.5 pb-1 pl-3">
                      {group.items.map((item) => {
                        const active = item.to === bestMatch
                        return (
                          <li key={item.to}>
                            <NavLink
                              to={item.to}
                              onClick={onCloseMobile}
                              className={cn(
                                'flex cursor-pointer items-center gap-2.5 rounded-lg py-1.5 pl-5 pr-2 text-[12.5px] leading-5 transition-colors',
                                active
                                  ? 'bg-brand-500/10 font-semibold text-brand-200'
                                  : 'text-[#93a1b5] hover:bg-[#ffffff0a] hover:text-[#eef2f8]',
                              )}
                            >
                              <item.icon
                                className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-[var(--accent-soft)]' : 'text-[#7d8ba1]')}
                              />
                              <span className="truncate">{item.label}</span>
                            </NavLink>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <MenuFlyout menu={group} bestMatch={bestMatch} onNavigate={onCloseMobile} />
                  )}
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="border-t border-[#ffffff0d] p-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn(
              'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#7d8ba1] transition hover:bg-[#ffffff0d] hover:text-[#dfe6f1]',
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
