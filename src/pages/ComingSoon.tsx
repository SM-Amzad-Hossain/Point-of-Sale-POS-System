import { ArrowLeft, ArrowRight, CheckCircle2, Compass, Layers } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import type { NavItem } from '../modules/navigation'
import { phases } from '../modules/navigation'

const deliverables: Record<number, string[]> = {
  1: [
    'Email + password staff authentication',
    'Role-based access (admin, manager, accountant, cashier, storekeeper)',
    'Branch and warehouse master',
    'Business identity, currency, VAT and document numbering',
    'Append-only activity log',
  ],
  2: [
    'Product master with cost, price, VAT, reorder level and units',
    'Categories, brands and units of measure',
    'Barcode generation, bulk label printing and assignment',
    'Customer profiles with credit limits and opening dues',
    'Supplier directory with payables and supply history',
  ],
  3: [
    'Supplier-wise purchase vouchers and goods receiving',
    'Supplier due, advance payment and purchase returns',
    'Branch stock ledger with transfers and adjustments',
    'Damage entry and physical stock counts',
    'Weighted-average stock valuation',
  ],
  4: [
    'Full-screen POS terminal with barcode scanning',
    'Hold and resume bills, split payments, discounts',
    'Sales invoices with due and advance collection',
    'Returns, exchange, wastage exchange and refunds',
    'Thermal receipt printing and reprint',
  ],
  5: [
    'Chart of accounts with groups and ledgers',
    'Journal, contra, payment and receipt vouchers',
    'Bank and cash accounts with running balances',
    'Income, expenditure and party reconciliation',
    'Auto-posting from sales and purchase vouchers',
  ],
  6: [
    'Daily sales and purchase summaries',
    'Product-wise and supplier-wise stock reports',
    'Cash, due, customer and supplier statements',
    'Low-stock alerts and product movement',
    'Profit & loss, balance sheet and CSV/PDF export',
  ],
  7: [
    'Public website: noticeboard, events and gallery',
    'Employee profiles and contact form',
    'SMS and email notifications for dues and receipts',
    'Backup, restore and scheduled data export',
    'Custom reports builder',
  ],
}

export function ComingSoon({ item }: { item: NavItem }) {
  const phase = phases.find((entry) => entry.number === item.phase)
  const list = deliverables[item.phase] ?? []

  return (
    <div>
      <PageHeader
        title={item.label}
        description={item.description}
        actions={
          <Button variant="secondary" onClick={() => history.back()} leftIcon={<ArrowLeft className="h-4 w-4" />}>
            Go back
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="relative bg-gradient-to-br from-ink-900 to-ink-800 px-6 py-8 text-white sm:px-8">
          <div className="grid-pattern absolute inset-0 opacity-30" aria-hidden="true" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/15">
                <item.icon className="h-6 w-6 text-brand-300" />
              </span>
              <div>
                <p className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-brand-300">
                  <Layers className="h-3.5 w-3.5" /> Phase {item.phase} · {phase?.title}
                </p>
                <h2 className="mt-1.5 text-xl font-bold tracking-tight">{item.label} is coming next</h2>
                <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-400">
                  This screen is reserved. The database, permissions and UI for it are built once Phase{' '}
                  {item.phase} begins.
                </p>
              </div>
            </div>
            <Badge tone="amber">Planned · Phase {item.phase}</Badge>
          </div>
        </div>

        <CardContent className="grid gap-6 py-6 lg:grid-cols-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">What ships in this phase</p>
            <ul className="mt-3 space-y-2.5">
              {list.map((entry) => (
                <li key={entry} className="flex items-start gap-2.5 text-[13px] text-slate-600">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  {entry}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-between gap-4 rounded-xl bg-slate-50 p-4">
            <div>
              <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">
                <Compass className="h-3.5 w-3.5" /> Meanwhile, Phase 1 is live
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
                Set up your business profile, branch network and team today — every later module reads from them.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/settings"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[12.5px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-100"
              >
                Business settings <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/roadmap"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink-900 px-3 text-[12.5px] font-semibold text-white hover:bg-ink-800"
              >
                See the roadmap <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
