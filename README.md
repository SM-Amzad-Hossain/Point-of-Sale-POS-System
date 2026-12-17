# Nexus POS — Point of Sale System

A multi-branch retail operating suite: barcode point of sale, purchasing, inventory, customer and
supplier ledgers, double-entry accounts, financial reporting and a public-facing website.

Built in **seven deliberate phases** so each module is exercised end to end before the next one lands.
**All seven phases are live**: foundation & access control, catalogue and partners, purchasing with
branch-level inventory, selling through the POS terminal with dues, returns and cash shifts, a
double-entry finance ledger, the reporting suite on top of all of it, and the public website, messaging
and backup tools that wrap around the shop.

| | |
|---|---|
| **Frontend** | React 19 · TypeScript · Vite 8 · Tailwind CSS v4 · React Router 7 · TanStack Query |
| **Backend** | Supabase (PostgreSQL 17, Auth, Storage, Row Level Security) |
| **Currency / locale** | BDT (৳) by default, configurable per business |

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

`.env` ships with the public Supabase URL and **publishable** (anon) key — safe to commit, protected by RLS.

Deploying? See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** — Vercel settings, the SPA rewrite that prevents
the host-level `404 NOT_FOUND` on refresh, environment variables and Supabase Auth URLs.

### Demo accounts (seeded in the POS Supabase project)

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@nexusretail.com` | `Nexus@2026` |
| Manager | `farhana@nexusretail.com` | `Nexus@2026` |
| Cashier | `rakib@nexusretail.com` | `Nexus@2026` |
| Storekeeper | `sumon@nexusretail.com` | `Nexus@2026` |

> These are demo credentials for the development workspace. Rotate or delete them before any real use
> (Team & Staff → suspend, or remove the users in Supabase Auth).

---

## What is live today (Phases 1–7)

- **Authentication** — email/password sign-in, persisted sessions, self-service password change.
- **Role-based access** — five roles (admin, manager, accountant, cashier, storekeeper) enforced in the
  UI *and* in Postgres RLS.
- **Branches** — outlets, warehouses and head office; main-branch rule, activate/deactivate, safe delete.
- **Business settings** — identity, logo upload, currency, VAT, invoice/purchase numbering, fiscal year,
  stock-alert default and receipt footer.
- **Team management** — staff directory, role and branch assignment, suspension, invite link.
- **Audit trail** — append-only activity log written by every mutation, readable by admins/managers.
- **App shell** — collapsible sidebar with phase-aware navigation, branch switcher, role-aware menus,
  profile page, roadmap, access-denied and 404 states.

### Catalogue & partners (Phase 2)

- **Products** — searchable master with SKU, EAN-13 barcode, category, brand, unit, cost/selling/wholesale
  price, VAT %, reorder level, image and active flag.
- **Categories, brands & units** — taxonomy with product counts, decimal-quantity units, guarded deletes.
- **Barcode studio** — generate valid EAN-13 codes for products missing one, and print shelf labels on A4
  (38×25 / 50×30 / 60×40 mm, 2–4 columns, optional name/price/SKU).
- **Customers** — retail/wholesale profiles, credit limits, opening dues and contact details.
- **Suppliers** — vendor directory with contact person and opening payables.
- **Auto-numbering** — `SKU-0001`, `CUS-0001`, `SUP-0001` issued by database counters.

### Purchasing & inventory (Phase 3)

- **Purchase vouchers** — supplier-wise drafts, VAT-aware totals, goods receiving that posts stock,
  cancellation before receipt, dues per voucher.
- **Supplier payments** — payments against a voucher or unrecorded advances, with a live supplier ledger.
- **Purchase returns** — credit goods back to a supplier and reduce the payable.
- **Stock on hand** — branch-wise quantity, weighted-average cost and value, low-stock and out-of-stock
  states, and reasoned adjustments.
- **Stock transfers** — move stock between outlets and the warehouse at source average cost.
- **Damage entry** — write off unsellable stock with a mandatory reason.
- **Stock counts** — count sheets with live variance review; posted variances adjust the ledger.
- **One ledger** — every quantity is derived from append-only `stock_movements`; documents are written
  only through guarded Postgres functions, never directly by the client.

### Sales & POS (Phase 4)

- **POS terminal** — barcode-first selling, category browsing, live stock badges, wholesale repricing,
  invoice discount/VAT, split tenders, change, hold/resume bills, keyboard shortcuts.
- **Invoices** — searchable ledger with paid/due/voided states, printable 80 mm receipts, due collection.
- **Returns & exchanges** — against an invoice or unlinked, refund/exchange/wastage, restock control,
  due-offset before refund.
- **Due collection** — customer balances, credit limits, advances, receipts and invoice allocation.
- **Cash shifts** — open with a float, sell, close against counted cash; expected drawer vs difference.
- **Voiding** — admin/manager only, with stock restoration and a reason on the audit trail.

### Accounts & finance (Phase 5)

- **Chart of accounts** — 22 seeded heads across asset/liability/equity/income/expense, live debit and
  credit totals, admin-managed heads, system heads wired to documents and locked from edits.
- **Automatic double entry** — sales, purchases, supplier payments, customer receipts, returns, damages
  and stock counts each post a balanced voucher; deferrable triggers mean the whole document posts once.
- **Manual journals** — multi-line vouchers with a live Dr/Cr check, expandable legs, and reversal by
  mirror entry (admin/manager, once per voucher).
- **Expenses & other income** — `EXP-…` / `INC-…` documents against a head and a cash or bank account.
- **Bank & cash** — drawers and bank accounts with running balances, transfers between them and a
  movement ledger.
- **Statements** — trial balance, income statement, balance sheet, general ledger per account and
  receivable/payable ageing (0–30 / 31–60 / 61–90 / 90+), all with date presets.

### Reports & statements (Phase 6)

- **Sales report** — day-by-day takings, payment mix, cashier performance, top products with margin,
  returns and the period VAT position.
- **Purchase report** — supplier-wise purchases, input VAT, returns, payments and outstanding.
- **Stock report** — valuation at weighted average cost, low/out-of-stock lists, movement by type,
  busiest products and slow movers (60+ days without a sale).
- **Cash & shifts** — drawer and bank balances, every movement, shift reconciliation variances,
  expenses paid and other income.
- **Party statements** — running customer and supplier statements that tie exactly to the ledgers.
- Every report prints through the A4 stylesheet and exports CSV (UTF-8 with BOM, Excel-safe).

### Public website, messaging & backups (Phase 7)

- **Public site** (`/site`) — a real shop website: noticeboard with categories and search, events with
  dates and venues, photo galleries, team profiles and a working contact form. No sign-in, mobile first.
- **Content studio** (`/website`) — publish and pin notices, schedule expiry, create events, upload gallery
  photos, and write public team cards. Admin and manager only.
- **Contact inbox** (`/website/messages`) — every form submission with new/read/replied/archived states,
  search, and reply by email or phone.
- **Notifications** (`/website/notifications`) — editable message templates and an outbox that prepares due
  reminders from live customer balances and low stock summaries from the stock ledger.
- **Backup & exports** (`/backup`) — one-click JSON snapshots per dataset or everything, CSV export per
  table, recurring export schedules with due reminders, and a safe website-content restore.
- **Public data boundary** — visitors read dedicated `public_*` views; base tables stay behind RLS.

All seven phases are shipped; every navigation entry now opens a working module. The phase badge on each
nav item records which phase delivered it.

---

## Delivery roadmap

| Phase | Theme | Status |
|---|---|---|
| 1 | Foundation & access control | ✅ Live |
| 2 | Catalogue & partners (products, categories, barcodes, customers, suppliers) | ✅ Live |
| 3 | Purchasing & inventory (purchases, payments, returns, stock, transfers, damages, counts) | ✅ Live |
| 4 | Sales & POS terminal (terminal, invoices, returns, dues, shifts) | ✅ Live |
| 5 | Accounts & finance (COA, journals, expenses, banks, statements) | ✅ Live |
| 6 | Reports & statements (sales, purchase, stock, cash, statements) | ✅ Live |
| 7 | Public website, messaging & backups (site, CMS, inbox, outbox, snapshots) | ✅ Live |

Full detail: [`docs/ROADMAP.md`](docs/ROADMAP.md) · Phase notes:
[`docs/phases/PHASE-1.md`](docs/phases/PHASE-1.md) · [`docs/phases/PHASE-2.md`](docs/phases/PHASE-2.md) ·
[`docs/phases/PHASE-3.md`](docs/phases/PHASE-3.md) · [`docs/phases/PHASE-4.md`](docs/phases/PHASE-4.md) ·
[`docs/phases/PHASE-5.md`](docs/phases/PHASE-5.md) · [`docs/phases/PHASE-6.md`](docs/phases/PHASE-6.md) ·
[`docs/phases/PHASE-7.md`](docs/phases/PHASE-7.md)

Troubleshooting (sign-in, database grants, verifying RLS): [`docs/OPERATIONS.md`](docs/OPERATIONS.md)

---

## Project structure

```
src/
├── components/
│   ├── catalog/    ProductModal, ProductAvatar
│   ├── finance/    shared expense/income entry workspace
│   ├── layout/     AppShell, Sidebar, Topbar, AuthLayout, PageHeader
│   └── ui/         Button, Input, Select, Textarea, Card, Badge, Modal, Switch, Avatar…
├── context/        AuthProvider (session + profile), SettingsProvider (business + branch)
├── lib/            supabase client, permissions + write matrix, ledger maths (finance.ts),
│                   report maths + CSV export (reports.ts), barcode helpers, types, formatters
├── modules/        navigation registry (the single source of truth for modules & phases)
└── pages/          Dashboard, Products, Categories, BarcodeStudio, Customers, Suppliers,
                    Settings, Branches, Team, Profile, Activity, Roadmap, ComingSoon,
                    ChartOfAccounts, JournalVouchers, Expenses, OtherIncome, BankAndCash,
                    FinancialReports, reports/ (Sales, Purchase, Stock, Cash, Statements)…
docs/               roadmap and per-phase delivery notes
```

### Adding a module later

1. Build the tables + RLS in a Supabase migration under `supabase/migrations` style naming.
2. Add the route in `src/App.tsx` and flip the item's `status` from `soon` to `live` in
   `src/modules/navigation.ts`.
3. Gate access with the existing `RequireModule` component and the `ModuleKey` matrix.

---

## Database (Phases 1–2)

| Table | Purpose |
|---|---|
| `app_settings` | Single-row business profile: identity, currency, VAT, numbering, fiscal year |
| `branches` | Outlets / warehouses / head office, one flagged `is_main` |
| `profiles` | Staff profile linked to `auth.users`, carrying role, branch and status |
| `audit_logs` | Append-only activity trail (`action`, `entity`, `details` JSONB) |
| `product_categories` | Hierarchical product groups |
| `brands` | Brand master |
| `units` | Units of measure with decimal-quantity flag |
| `products` | Product master: SKU, EAN-13, pricing, VAT, reorder level, image |
| `customers` | Retail/wholesale profiles, credit limits, opening dues |
| `suppliers` | Vendor directory with opening payables |
| `code_counters` | Sequence source for `next_code()` document numbering |

Helper functions: `current_role()`, `is_admin()`, `is_staff()`, `staff_exists()`,
`business_summary()`, `next_code()`, `ean13_check()`, plus triggers `handle_new_user`
(auto-provisions a profile), `guard_profile_fields` (blocks self-service privilege escalation),
`set_entity_code` / `set_product_sku` (document numbering) and `touch_updated_at`.

### Security model

- RLS is enabled on every table; the anon key alone can read nothing.
- Staff can read the directory, update only their own profile, and cannot change their role, branch,
  employee code or active flag — a database trigger rejects it even if the API is called directly.
- Only administrators can write settings and branches; only admins/managers can read the audit log.
- Catalogue writes are limited to admin/manager/storekeeper, customer writes to admin/manager/cashier and
  supplier writes to admin/manager/storekeeper — mirrored exactly in the UI (`canWrite`) and in RLS.
- Every write from the UI is recorded with the acting user's email.

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Vite dev server on `0.0.0.0:5173` |
| `npm run build` | Type-check and produce a production build |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | TypeScript only |

---

## Known limitations (as delivered)

- Staff self-register through the invite link and start as **Cashier**; an admin then assigns the role.
  Email invitations are still manual.
- Single business per workspace (branches, not tenants). Multi-tenancy can be layered on later.
- Products are single-SKU (no size/colour variants yet) and CSV import/export is deferred.
- Opening stock is not loaded here — Phase 3 introduces the branch stock ledger.
- Notifications are prepared in the outbox and marked sent by hand: no SMS/email gateway is connected yet.
- Backup schedules remind and download in one click; a cron-driven automatic export needs a server process.
- Restoring a snapshot from the browser covers website content only; operational and financial data needs a
  database administrator.
