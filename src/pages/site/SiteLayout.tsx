import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Mail, MapPin, Menu, Phone, X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { SITE, sitePhoneHref, useSiteProfile } from '../../lib/site'

const navItems = [
  { label: 'Home', to: SITE.home, end: true },
  { label: 'Noticeboard', to: SITE.notices },
  { label: 'Events', to: SITE.events },
  { label: 'Gallery', to: SITE.gallery },
  { label: 'Our team', to: SITE.team },
  { label: 'Contact', to: SITE.contact },
]

export function SiteLayout() {
  const { data: profile } = useSiteProfile()
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname])

  const name = profile?.business_name ?? 'Nexus Retail'
  const phoneHref = sitePhoneHref(profile?.phone)

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-800">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to={SITE.home} className="flex items-center gap-3">
            {profile?.logo_url ? (
              <img src={profile.logo_url} alt={name} className="h-9 w-9 rounded-xl object-cover ring-1 ring-slate-200" />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white">
                {name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="leading-tight">
              <span className="block text-[15px] font-bold tracking-tight text-slate-900">{name}</span>
              <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">
                Your neighbourhood shop
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-3 py-2 text-[13px] font-semibold transition',
                    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            {phoneHref ? (
              <a
                href={phoneHref}
                className="ml-2 inline-flex h-9 items-center gap-2 rounded-xl bg-brand-600 px-3.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-brand-700"
              >
                <Phone className="h-3.5 w-3.5" /> Call us
              </a>
            ) : null}
          </nav>

          <button
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            className="rounded-xl p-2 text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {menuOpen ? (
          <div className="border-t border-slate-100 bg-white px-4 pb-4 pt-2 md:hidden">
            <div className="grid gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'rounded-xl px-3 py-2.5 text-sm font-semibold',
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        ) : null}
      </header>

      <main className="flex-1">
        <Outlet context={{ profile }} />
      </main>

      <footer className="mt-16 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="text-[15px] font-bold text-slate-900">{profile?.legal_name || name}</p>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-600">
              Groceries, household staples and honest prices. Come in, ask us anything, or send a message and we will
              reply within a working day.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to={SITE.contact}
                className="inline-flex h-9 items-center rounded-xl bg-brand-600 px-3.5 text-[13px] font-semibold text-white transition hover:bg-brand-700"
              >
                Send a message
              </Link>
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-xl bg-white px-3.5 text-[13px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-100"
              >
                Staff sign in
              </Link>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Visit us</p>
            {profile?.address ? (
              <p className="flex gap-2 text-slate-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span className="whitespace-pre-line">{profile.address}</span>
              </p>
            ) : null}
            {profile?.phone ? (
              <a href={phoneHref} className="flex items-center gap-2 text-slate-600 hover:text-brand-700">
                <Phone className="h-4 w-4 text-slate-400" /> {profile.phone}
              </a>
            ) : null}
            {profile?.email ? (
              <a href={`mailto:${profile.email}`} className="flex items-center gap-2 text-slate-600 hover:text-brand-700">
                <Mail className="h-4 w-4 text-slate-400" /> {profile.email}
              </a>
            ) : null}
          </div>

          <div className="space-y-2 text-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Explore</p>
            {navItems
              .filter((item) => !item.end)
              .map((item) => (
                <Link key={item.to} to={item.to} className="block text-slate-600 hover:text-brand-700">
                  {item.label}
                </Link>
              ))}
          </div>
        </div>
        <div className="border-t border-slate-200 py-5 text-center text-[12px] text-slate-500">
          © {new Date().getFullYear()} {name}. All rights reserved.
        </div>
      </footer>
    </div>
  )
}
