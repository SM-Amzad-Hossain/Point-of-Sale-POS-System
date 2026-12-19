import { BarChart3, Barcode, Boxes, CheckCircle2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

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
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-deep)] text-sm font-black shadow-lg shadow-brand-900/40">
              N
            </span>
            <span>
              <span className="block text-sm font-bold tracking-tight">Nexus POS</span>
              <span className="block text-[11px] font-medium text-[#93a1b5]">Retail operations suite</span>
            </span>
          </Link>
        </div>

        <div className="relative mt-auto max-w-md">
          <p className="inline-flex items-center gap-2 rounded-full bg-[#ffffff0d] px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-soft)] ring-1 ring-inset ring-[#ffffff1a]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            Multi-branch retail
          </p>
          <h2 className="mt-5 text-[34px] font-bold leading-[1.15] tracking-tight">
            Every counter, one source of truth.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-[#93a1b5]">
            Sales, stock, purchasing and accounts stay in step across all of your outlets — with a full audit trail
            behind every voucher.
          </p>

          <ul className="mt-8 space-y-3">
            {[
              { icon: Barcode, text: 'Barcode-ready POS terminal with instant invoicing' },
              { icon: Boxes, text: 'Branch-wise stock, transfers and damage control' },
              { icon: BarChart3, text: 'Double-entry books, profit & loss and balance sheet' },
            ].map((item) => (
              <li key={item.text} className="flex items-center gap-3 text-[13px] text-[#c3cddd]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ffffff0d] ring-1 ring-inset ring-[#ffffff1a]">
                  <item.icon className="h-3.5 w-3.5 text-[var(--accent-soft)]" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        </div>

      </aside>

      <main className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-6 py-5 lg:px-10">
          <Link to="/" className="flex items-center gap-2 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--accent)] to-[var(--accent-deep)] text-xs font-black text-white">
              N
            </span>
            <span className="text-sm font-bold tracking-tight text-slate-900">Nexus POS</span>
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-8 lg:px-10">
          <div className="w-full max-w-[400px]">
            <h1 className="text-[26px] font-bold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-1.5 text-sm text-[#7d8ba1]">{subtitle}</p>
            <div className="mt-7">{children}</div>
            {footer ? <div className="mt-6 text-center text-[13px] text-[#7d8ba1]">{footer}</div> : null}
          </div>
        </div>

        <p className="px-6 pb-6 text-center text-[11px] text-[#93a1b5] lg:px-10">
          Nexus POS · Sales · Inventory · Accounts · Reporting
        </p>
      </main>
    </div>
  )
}
