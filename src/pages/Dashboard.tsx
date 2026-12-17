import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Archive,
  Barcode,
  Boxes,
  Building2,
  Check,
  CheckCircle2,
  Circle,
  ClipboardList,
  Clock3,
  CreditCard,
  Gauge,
  Banknote,
  HandCoins,
  Lock,
  MapPin,
  Package,
  FileBarChart,
  FileSpreadsheet,
  LayoutGrid,
  TrendingDown,
  TrendingUp,
  PackageSearch,
  Receipt,
  RotateCcw,
  ShieldCheck,
  ScrollText,
  ShoppingCart,
  Sparkles,
  Store,
  Tags,
  Truck,
  Wallet,
  Users,
  UsersRound,
  Globe2,
  Inbox,
  BellRing,
  ExternalLink,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { supabase } from '../lib/supabase'
import type { AuditLog, Customer, Product, Profile, StockOnHand, SupplierBalance } from '../lib/types'
import { cn, formatDate, greeting, percent, roleMeta, timeAgo } from '../lib/utils'
import { allNavItems, phases } from '../modules/navigation'

const activityLabels: Record<string, string> = {
  'settings.updated': 'updated business settings',
  'team.updated': 'changed a staff account',
  'branch.created': 'added a branch',
  'branch.updated': 'updated a branch',
  'branch.deleted': 'removed a branch',
  'purchase.created': 'created a purchase voucher',
  'purchase.received': 'received a purchase voucher',
  'purchase.cancelled': 'cancelled a purchase voucher',
  'purchase.return': 'returned goods to a supplier',
  'supplier.payment': 'recorded a supplier payment',
  'stock.transfer': 'moved stock between branches',
  'stock.damage': 'wrote off damaged stock',
  'stock.count': 'posted a stock count',
  'stock.adjusted': 'adjusted stock',
  'sale.completed': 'rang up a sale',
  'sale.voided': 'voided an invoice',
  'sale.return': 'processed a sales return',
  'customer.payment': 'received a customer payment',
  'shift.opened': 'opened a cash shift',
  'shift.closed': 'closed a cash shift',
  'profile.updated': 'updated their profile',
  'product.created': 'added a product',
  'product.updated': 'updated a product',
  'product.barcodes_generated': 'generated barcodes',
  'category.created': 'added a category',
  'category.updated': 'updated a category',
  'brand.created': 'added a brand',
  'brand.updated': 'updated a brand',
  'unit.created': 'added a unit',
  'unit.updated': 'updated a unit',
  'customer.created': 'added a customer',
  'customer.updated': 'updated a customer',
  'supplier.created': 'added a supplier',
  'supplier.updated': 'updated a supplier',
}

function humanise(log: AuditLog) {
  return activityLabels[log.action] ?? log.action.replace(/[._]/g, ' ')
}

export function Dashboard() {
  const { profile, role } = useAuth()
  const { settings, branches, currentBranch, currency } = useSettings()

  const { data: team = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: true })
      if (error) throw new Error(error.message)
      return (data ?? []) as Profile[]
    },
  })

  const { data: catalog = { products: 0, activeProducts: 0, categories: 0, brands: 0, categoriesDefined: 0 } } = useQuery({
    queryKey: ['dashboard-catalog'],
    queryFn: async () => {
      const [products, categories, brands] = await Promise.all([
        supabase.from('products').select('id, is_active, category_id'),
        supabase.from('product_categories').select('id'),
        supabase.from('brands').select('id'),
      ])
      const rows = (products.data ?? []) as {
        id: string
        is_active: boolean
        category_id: string | null
      }[]
      return {
        products: rows.length,
        activeProducts: rows.filter((row) => row.is_active).length,
        categories: new Set(rows.map((row) => row.category_id).filter(Boolean)).size,
        brands: brands.data?.length ?? 0,
        categoriesDefined: categories.data?.length ?? 0,
      }
    },
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['dashboard-customers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, is_active, customer_type, opening_balance')
      if (error) return [] as Pick<Customer, 'id' | 'is_active' | 'customer_type' | 'opening_balance'>[]
      return (data ?? []) as Pick<Customer, 'id' | 'is_active' | 'customer_type' | 'opening_balance'>[]
    },
  })

  const { data: inventory = { stockValue: 0, units: 0, lowStock: 0, outOfStock: 0 } } = useQuery({
    queryKey: ['dashboard-inventory'],
    queryFn: async () => {
      const [stock, products] = await Promise.all([
        supabase.from('stock_on_hand').select('product_id, quantity, stock_value'),
        supabase.from('products').select('id, reorder_level, is_active'),
      ])
      if (stock.error) throw new Error(stock.error.message)
      const rows = (stock.data ?? []) as Pick<StockOnHand, 'product_id' | 'quantity' | 'stock_value'>[]
      const productRows = (products.data ?? []) as Pick<Product, 'id' | 'reorder_level' | 'is_active'>[]
      const quantityByProduct = new Map<string, number>()
      for (const row of rows) {
        quantityByProduct.set(row.product_id, (quantityByProduct.get(row.product_id) ?? 0) + Number(row.quantity))
      }
      const active = productRows.filter((product) => product.is_active)
      return {
        stockValue: rows.reduce((sum, row) => sum + Number(row.stock_value), 0),
        units: rows.reduce((sum, row) => sum + Number(row.quantity), 0),
        lowStock: active.filter((product) => {
          const quantity = quantityByProduct.get(product.id) ?? 0
          return quantity > 0 && Number(product.reorder_level) > 0 && quantity <= Number(product.reorder_level)
        }).length,
        outOfStock: active.filter((product) => (quantityByProduct.get(product.id) ?? 0) <= 0).length,
      }
    },
  })

  const { data: supplierBalances = [] } = useQuery({
    queryKey: ['supplier-balances'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_balances').select('*')
      if (error) throw new Error(error.message)
      return (data ?? []) as SupplierBalance[]
    },
  })

  const { data: salesSnapshot = { todayTotal: 0, todayCount: 0, totalCount: 0, closedShifts: 0 } } = useQuery({
    queryKey: ['dashboard-sales'],
    queryFn: async () => {
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      const [today, all, shifts] = await Promise.all([
        supabase.from('sale_balances').select('total').gte('sold_at', start.toISOString()).eq('status', 'completed'),
        supabase.from('sales').select('id', { count: 'exact', head: true }),
        supabase.from('cash_shifts').select('id', { count: 'exact', head: true }).eq('status', 'closed'),
      ])
      const rows = (today.data ?? []) as { total: number }[]
      return {
        todayTotal: rows.reduce((sum, row) => sum + Number(row.total), 0),
        todayCount: rows.length,
        totalCount: all.count ?? 0,
        closedShifts: shifts.count ?? 0,
      }
    },
  })

  const { data: ledgerSnapshot = { entries: 0 } } = useQuery({
    queryKey: ['dashboard-ledger'],
    queryFn: async () => {
      const { count, error } = await supabase.from('journal_entries').select('id', { count: 'exact', head: true })
      if (error) return { entries: 0 }
      return { entries: count ?? 0 }
    },
  })

  const { data: activity = [] } = useQuery({
    queryKey: ['activity', 6],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(6)
      if (error) return [] as AuditLog[]
      return (data ?? []) as AuditLog[]
    },
  })

  const activeTeam = team.filter((member) => member.is_active)
  const roleInfo = roleMeta(role)
  const receivable = customers.reduce((total, customer) => total + Number(customer.opening_balance), 0)
  const wholesale = customers.filter((customer) => customer.customer_type === 'wholesale').length
  const payable = supplierBalances.reduce((sum, entry) => sum + Math.max(0, Number(entry.balance)), 0)
  const suppliersWithDues = supplierBalances.filter((entry) => Number(entry.balance) > 0).length

  const checklist: { title: string; description: string; done: boolean; to: string; phase: number; locked?: boolean }[] = [
    {
      title: 'Complete the business profile',
      description: 'Trading name, address and contact details appear on every receipt.',
      done: Boolean(settings?.business_name && settings?.phone && settings?.address),
      to: '/settings',
      phase: 1,
    },
    {
      title: 'Set up your branch network',
      description: 'Outlets and warehouses each keep their own stock and registers.',
      done: branches.length > 0,
      to: '/branches',
      phase: 1,
    },
    {
      title: 'Invite the rest of the team',
      description: 'Give cashiers, storekeepers and accountants their own login.',
      done: team.length > 1,
      to: '/team',
      phase: 1,
    },
    {
      title: 'Build the product catalogue',
      description: 'Products, categories, units and barcodes ready for the counter.',
      done: catalog.products > 0,
      to: '/products',
      phase: 2,
    },
    {
      title: 'Register your customers',
      description: 'Account customers, credit limits and opening dues.',
      done: customers.length > 0,
      to: '/customers',
      phase: 2,
    },
    {
      title: 'Load opening stock',
      description: 'Receive opening quantities per branch and set reorder levels.',
      done: inventory.units > 0,
      to: '/inventory',
      phase: 3,
    },
    {
      title: 'Ring up the first sale',
      description: 'Open the POS terminal, scan a barcode and take payment.',
      done: salesSnapshot.totalCount > 0,
      to: '/pos',
      phase: 4,
    },
    {
      title: 'Reconcile a cash shift',
      description: 'Open a shift, trade, then close it against the counted drawer.',
      done: salesSnapshot.closedShifts > 0,
      to: '/sales',
      phase: 4,
    },
    {
      title: 'Review the finance ledger',
      description: 'Every invoice, purchase and payment already posts a balanced double entry.',
      done: ledgerSnapshot.entries > 0,
      to: '/accounts/reports',
      phase: 5,
    },
  ]

  const completed = checklist.filter((item) => item.done).length
  const progress = percent(completed, checklist.length)

  const stats = [
    {
      label: 'Stock value',
      value: currency(inventory.stockValue, { compact: true }),
      hint: `${inventory.lowStock} low stock · ${inventory.outOfStock} out of stock`,
      icon: Boxes,
      accent: 'from-brand-500/10 to-brand-500/0 text-brand-600',
    },
    {
      label: 'Products',
      value: String(catalog.products),
      hint: `${catalog.activeProducts} active · ${catalog.categoriesDefined} categories`,
      icon: Package,
      accent: 'from-indigo-500/10 to-indigo-500/0 text-indigo-600',
    },
    {
      label: 'Supplier payable',
      value: currency(payable, { compact: true }),
      hint: `${suppliersWithDues} suppliers with dues`,
      icon: HandCoins,
      accent: 'from-rose-500/10 to-rose-500/0 text-rose-600',
    },
    {
      label: "Today's sales",
      value: currency(salesSnapshot.todayTotal, { compact: true }),
      hint: `${salesSnapshot.todayCount} invoices rung today`,
      icon: Receipt,
      accent: 'from-sky-500/10 to-sky-500/0 text-sky-600',
    },
  ]

  const livePhases = phases.filter((phase) => {
    const items = allNavItems.filter((item) => item.phase === phase.number)
    return items.length > 0 && items.every((item) => item.status === 'live')
  })
  const nextPhase = phases.find((phase) => !livePhases.includes(phase))

  const phaseSevenLinks = [
    { label: 'Website content', to: '/website', icon: Globe2, meta: 'Notices, events, gallery, team' },
    { label: 'Contact inbox', to: '/website/messages', icon: Inbox, meta: 'Messages from the public form' },
    { label: 'Notifications', to: '/website/notifications', icon: BellRing, meta: 'Due reminders and stock alerts' },
    { label: 'Public website', to: '/site', icon: ExternalLink, meta: 'The shop site customers see' },
    { label: 'Party statements', to: '/reports/statements', icon: ScrollText, meta: 'Customer and supplier ledgers' },
    { label: 'Financial reports', to: '/accounts/reports', icon: FileSpreadsheet, meta: `${ledgerSnapshot.entries} posted vouchers` },
  ]

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-ink-900 px-6 py-7 text-white shadow-pop sm:px-8">
        <div className="grid-pattern absolute inset-0 opacity-40" aria-hidden="true" />
        <div
          className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-brand-500/25 blur-[100px]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-300">
              {formatDate(new Date(), 'EEEE, dd MMMM yyyy')}
            </p>
            <h1 className="mt-2 text-[26px] font-bold tracking-tight sm:text-[30px]">
              {greeting()}, {profile?.full_name?.split(' ')[0] ?? 'there'}.
            </h1>
            <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-slate-400">
              {settings?.business_name ?? 'Your business'} now sells, collects, reconciles, reports and publishes in
              one place — counter, dues, ledger, reports, website and outbox.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[11.5px] font-medium text-slate-300 ring-1 ring-inset ring-white/10">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                {currentBranch?.name ?? 'No branch'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[11.5px] font-medium text-slate-300 ring-1 ring-inset ring-white/10">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                {roleInfo.label}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-400/15 px-2.5 py-1 text-[11.5px] font-semibold text-brand-200 ring-1 ring-inset ring-brand-400/30">
                <Sparkles className="h-3.5 w-3.5" />
                Phase {livePhases.length} of {phases.length}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              to="/pos"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-[13px] font-semibold text-ink-900 shadow-sm transition hover:bg-slate-100"
            >
              <Receipt className="h-4 w-4" />
              POS terminal
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
            </Link>
            <Link
              to="/sales"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/10 px-4 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/15 transition hover:bg-white/15"
            >
              <Receipt className="h-4 w-4" />
              Sales
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="group relative overflow-hidden">
            <div className={cn('absolute inset-0 bg-gradient-to-br opacity-0 transition group-hover:opacity-100', stat.accent.split(' ').slice(0, 2).join(' '))} />
            <CardContent className="relative">
              <div className="flex items-start justify-between">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 ring-1 ring-inset ring-slate-100', stat.accent.split(' ')[2])}>
                  <stat.icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-[26px] font-bold tracking-tight text-slate-900">
                {stat.value}
              </p>
              <p className="mt-1 line-clamp-2 text-[12px] text-slate-500">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Workspace setup</CardTitle>
                <CardDescription>Get the foundation solid before the first sale.</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <div className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 sm:block">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${progress}%` }} />
                </div>
                <Badge tone="brand">{progress}%</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-1 pt-2">
              {checklist.map((item) => (
                <Link
                  key={item.title}
                  to={item.to}
                  className={cn(
                    'flex items-start gap-3 rounded-xl px-2 py-3 transition',
                    item.locked ? 'opacity-70 hover:bg-slate-50/60' : 'hover:bg-slate-50',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                      item.done
                        ? 'bg-brand-600 text-white'
                        : item.locked
                          ? 'bg-slate-100 text-slate-400'
                          : 'bg-slate-100 text-slate-400 ring-1 ring-inset ring-slate-200',
                    )}
                  >
                    {item.done ? <Check className="h-3.5 w-3.5" /> : item.locked ? <Lock className="h-3 w-3" /> : <Circle className="h-2.5 w-2.5 fill-current" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cn('text-[13.5px] font-semibold', item.done ? 'text-slate-500' : 'text-slate-900')}>
                        {item.title}
                      </span>
                      {item.locked ? <Badge tone="slate">Phase {item.phase}</Badge> : null}
                      {item.done ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700">
                          <CheckCircle2 className="h-3 w-3" /> Done
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] text-slate-500">{item.description}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-300" />
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Delivery roadmap</CardTitle>
                <CardDescription>Seven phases, shipped in order.</CardDescription>
              </div>
              <Link to="/roadmap" className="text-[12.5px] font-semibold text-brand-700 hover:text-brand-800">
                Open roadmap
              </Link>
            </CardHeader>
            <CardContent className="pt-3">
              <ol className="relative space-y-1 before:absolute before:inset-y-2 before:left-[13px] before:w-px before:bg-slate-100">
                {phases.map((phase) => {
                  const isLive = livePhases.includes(phase)
                  const isNext = phase === nextPhase
                  return (
                    <li key={phase.number} className="relative flex gap-3 rounded-xl px-2 py-2.5 transition hover:bg-slate-50">
                      <span
                        className={cn(
                          'z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-4 ring-white',
                          isLive
                            ? 'bg-brand-600 text-white'
                            : isNext
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        {isLive ? <Check className="h-3.5 w-3.5" /> : phase.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13.5px] font-semibold text-slate-900">{phase.title}</p>
                          {isLive ? <Badge tone="brand">Live now</Badge> : isNext ? <Badge tone="amber">Next up</Badge> : <Badge tone="slate">Planned</Badge>}
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-slate-500">{phase.summary}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>New in Phase 7</CardTitle>
                <CardDescription>The shop now has a public face and an outbox.</CardDescription>
              </div>
              <Badge tone="brand">Live</Badge>
            </CardHeader>
            <CardContent className="space-y-1 pt-2">
              {phaseSevenLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-50"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <link.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-semibold text-slate-800">{link.label}</span>
                    <span className="block text-[11px] text-slate-400">{link.meta}</span>
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-300" />
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Business snapshot</CardTitle>
                <CardDescription>What prints on every document.</CardDescription>
              </div>
              <Link to="/settings" className="text-[12.5px] font-semibold text-brand-700 hover:text-brand-800">
                Edit
              </Link>
            </CardHeader>
            <CardContent className="space-y-3 pt-1">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white text-sm font-black text-brand-700 ring-1 ring-inset ring-slate-200">
                  {settings?.logo_url ? (
                    <img src={settings.logo_url} alt="Business logo" className="h-full w-full object-cover" />
                  ) : (
                    (settings?.business_name ?? 'N').slice(0, 1)
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-slate-900">{settings?.business_name}</p>
                  <p className="flex items-center gap-1 truncate text-[12px] text-slate-500">
                    <MapPin className="h-3 w-3 shrink-0" />
                    {settings?.address ?? 'Add a business address'}
                  </p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Currency', value: `${settings?.currency_symbol} ${settings?.currency_code}` },
                  { label: 'Tax', value: settings?.vat_enabled ? `VAT ${settings.vat_percent}%` : 'Not enabled' },
                  { label: 'Invoice prefix', value: `${settings?.invoice_prefix}-0001` },
                  { label: 'Products / brands', value: `${catalog.products} / ${catalog.brands}` },
                ].map((row) => (
                  <div key={row.label} className="rounded-xl border border-slate-100 px-3 py-2">
                    <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{row.label}</dt>
                    <dd className="mt-0.5 truncate text-[12.5px] font-medium text-slate-800">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Team</CardTitle>
                <CardDescription>{activeTeam.length} active staff members.</CardDescription>
              </div>
              <Link to="/team" className="text-[12.5px] font-semibold text-brand-700 hover:text-brand-800">
                Manage
              </Link>
            </CardHeader>
            <CardContent className="space-y-2 pt-2">
              {team.slice(0, 4).map((member) => {
                const meta = roleMeta(member.role)
                return (
                  <div key={member.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                    <Avatar name={member.full_name} src={member.avatar_url} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-slate-800">{member.full_name}</p>
                      <p className="truncate text-[11.5px] text-slate-500">{member.email}</p>
                    </div>
                    <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset', meta.className)}>
                      {meta.label}
                    </span>
                  </div>
                )
              })}
              {team.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-slate-500">No staff loaded yet.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent activity</CardTitle>
                <CardDescription>Latest entries in the audit trail.</CardDescription>
              </div>
              <Link to="/activity" className="text-[12.5px] font-semibold text-brand-700 hover:text-brand-800">
                View all
              </Link>
            </CardHeader>
            <CardContent className="pt-2">
              {activity.length === 0 ? (
                <EmptyState
                  icon={Clock3}
                  title="No activity yet"
                  description="Changes to settings, catalogue and staff will be recorded here."
                  className="py-8"
                />
              ) : (
                <ul className="space-y-3">
                  {activity.map((log) => (
                    <li key={log.id} className="flex gap-3">
                      <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                        <Clock3 className="h-3 w-3" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[12.5px] leading-snug text-slate-700">
                          <span className="font-semibold text-slate-900">{log.user_email?.split('@')[0] ?? 'System'}</span>{' '}
                          {humanise(log)}
                        </p>
                        <p className="text-[11px] text-slate-400">{timeAgo(log.created_at)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <p className="text-center text-[11.5px] text-slate-400">
        Sample price {currency(1250.5)} · amounts stored in {settings?.currency_code ?? 'BDT'} · timezone{' '}
        {settings?.timezone ?? 'Asia/Dhaka'}
      </p>
    </div>
  )
}
