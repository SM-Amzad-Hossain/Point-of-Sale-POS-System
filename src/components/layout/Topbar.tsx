import { Building2, Check, ChevronDown, LogOut, Menu, Search, UserCog } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Avatar } from '../ui/Avatar'
import { useAuth } from '../../context/AuthProvider'
import { useSettings } from '../../context/SettingsProvider'
import { cn, roleMeta } from '../../lib/utils'
import { allNavItems } from '../../modules/navigation'

export function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const { profile, role, signOut } = useAuth()
  const { branches, currentBranch, setCurrentBranch } = useSettings()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [branchOpen, setBranchOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const branchRef = useRef<HTMLDivElement>(null)
  const userRef = useRef<HTMLDivElement>(null)

  const current = allNavItems
    .filter((item) => pathname === item.to || (item.to !== '/dashboard' && pathname.startsWith(item.to)))
    .sort((a, b) => b.to.length - a.to.length)[0]

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(event.target as Node)) setBranchOpen(false)
      if (userRef.current && !userRef.current.contains(event.target as Node)) setUserOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    setBranchOpen(false)
    setUserOpen(false)
  }, [pathname])

  const meta = roleMeta(role)

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenMobile}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Workspace</p>
          <h1 className="truncate text-[15px] font-semibold text-slate-900">{current?.label ?? 'Dashboard'}</h1>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <div className="relative" ref={branchRef}>
            <button
              type="button"
              onClick={() => setBranchOpen((open) => !open)}
              title={currentBranch?.name ?? 'Select branch'}
              aria-label={`Active branch: ${currentBranch?.name ?? 'none selected'}. Switch branch`}
              className="flex h-9 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 md:justify-start"
            >
              <Building2 className="h-4 w-4 text-slate-400" />
              <span className="hidden max-w-[140px] truncate md:inline">{currentBranch?.name ?? 'Select branch'}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
            {branchOpen ? (
              <div className="absolute right-0 top-11 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-pop">
                <p className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Active branch
                </p>
                {branches.map((branch) => (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => {
                      setCurrentBranch(branch.id)
                      setBranchOpen(false)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-bold text-slate-500">
                      {branch.code.slice(0, 2)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{branch.name}</span>
                      <span className="block text-[11px] text-slate-400">{branch.code}</span>
                    </span>
                    {currentBranch?.id === branch.id ? <Check className="h-4 w-4 text-brand-600" /> : null}
                  </button>
                ))}
                {branches.length === 0 ? (
                  <p className="px-2 py-3 text-[12px] text-slate-500">No branches yet.</p>
                ) : null}
              </div>
            ) : null}
          </div>

          <Link
            to="/products"
            className="hidden h-9 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-400 transition hover:bg-white sm:flex"
            title="Search the catalogue"
          >
            <Search className="h-4 w-4" />
            <span>Search…</span>
            <kbd className="ml-4 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
              ⌘K
            </kbd>
          </Link>

          <div className="relative" ref={userRef}>
            <button
              type="button"
              onClick={() => setUserOpen((open) => !open)}
              className="flex items-center gap-2 rounded-full p-0.5 pr-2 transition hover:bg-slate-100"
            >
              <Avatar name={profile?.full_name} src={profile?.avatar_url} size="sm" />
              <span className="hidden text-left sm:block">
                <span className="block max-w-[130px] truncate text-[13px] font-semibold leading-4 text-slate-800">
                  {profile?.full_name}
                </span>
                <span className={cn('block text-[11px] font-medium leading-4', meta.className.split(' ')[1])}>
                  {meta.label}
                </span>
              </span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
            </button>
            {userOpen ? (
              <div className="absolute right-0 top-12 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-pop">
                <div className="border-b border-slate-100 px-2 pb-2 pt-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{profile?.full_name}</p>
                  <p className="truncate text-[12px] text-slate-500">{profile?.email}</p>
                </div>
                <Link
                  to="/profile"
                  className="mt-1 flex items-center gap-2 rounded-lg px-2 py-2 text-[13px] text-slate-700 hover:bg-slate-50"
                >
                  <UserCog className="h-4 w-4 text-slate-400" /> My profile
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut()
                    navigate('/login', { replace: true })
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  )
}
