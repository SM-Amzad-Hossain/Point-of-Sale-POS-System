import { BarChart3, Barcode, Boxes, CheckCircle2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { phases } from '../../modules/navigation'

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="flex min-h-screen bg-white">
      <aside className="relative hidden w-[46%] flex-col overflow-hidden bg-ink-900 p-12 text-white lg:flex">
        <div className="grid-pattern absolute inset-0 opacity-60" aria-hidden="true" />
        <div
          className="absolute -left-24 top-1/3 h-[420px] w-[420px] rounded-full bg-brand-500/25 blur-[120px]"
          aria-hidden="true"
        />
        <div
          className="absolute -right-20 bottom-0 h-[320px] w-[320px] rounded-full bg-emerald-400/10 blur-[100px]"
          aria-hidden="true"
        />

        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-sm font-black shadow-lg shadow-brand-900/40">
              N
            </span>
            <span>
              <span className="block text-sm font-bold tracking-tight">Nexus POS</span>
              <span className="block text-[11px] font-medium text-slate-400">Retail operations suite</span>
            </span>
          </Link>
        </div>

        <div className="relative mt-auto max-w-md">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-brand-300 ring-1 ring-inset ring-white/10">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
            Multi-branch retail
          </p>
          <h2 className="mt-5 text-[34px] font-bold leading-[1.15] tracking-tight">
            Every counter, one source of truth.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-400">
            Sales, stock, purchasing and accounts stay in step across all of your outlets — with a full audit trail
            behind every voucher.
          </p>

          <ul className="mt-8 space-y-3">
            {[
              { icon: Barcode, text: 'Barcode-ready POS terminal with instant invoicing' },
              { icon: Boxes, text: 'Branch-wise stock, transfers and damage control' },
              { icon: BarChart3, text: 'Double-entry books, profit & loss and balance sheet' },
            ].map((item) => (
              <li key={item.text} className="flex items-center gap-3 text-[13px] text-slate-300">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 ring-1 ring-inset ring-white/10">
                  <item.icon className="h-3.5 w-3.5 text-brand-300" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mt-10 grid grid-cols-2 gap-2 border-t border-white/10 pt-6">
          {phases.slice(0, 4).map((phase) => (
            <div key={phase.number} className="flex items-center gap-2 text-[11px] text-slate-400">
              <CheckCircle2
                className={phase.number === 1 ? 'h-3.5 w-3.5 text-brand-400' : 'h-3.5 w-3.5 text-slate-600'}
              />
              Phase {phase.number} · {phase.title.split(' & ')[0]}
            </div>
          ))}
        </div>
      </aside>

      <main className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-6 py-5 lg:px-10">
          <Link to="/" className="flex items-center gap-2 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-700 text-xs font-black text-white">
              N
            </span>
            <span className="text-sm font-bold tracking-tight text-slate-900">Nexus POS</span>
          </Link>
          <span className="ml-auto rounded-full bg-brand-50 px-3 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-inset ring-brand-200">
            Phase 1 · Foundation
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-8 lg:px-10">
          <div className="w-full max-w-[400px]">
            <h1 className="text-[26px] font-bold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
            <div className="mt-7">{children}</div>
            {footer ? <div className="mt-6 text-center text-[13px] text-slate-500">{footer}</div> : null}
          </div>
        </div>

        <p className="px-6 pb-6 text-center text-[11px] text-slate-400 lg:px-10">
          Nexus POS · Sales · Inventory · Accounts · Reporting
        </p>
      </main>
    </div>
  )
}
