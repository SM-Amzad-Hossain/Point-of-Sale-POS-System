# Nexus POS — Point of Sale System

A multi-branch retail operating suite: barcode point of sale, purchasing, inventory, customer and
supplier ledgers, double-entry accounts, financial reporting and a public-facing website.

Built in **seven deliberate phases** so each module is exercised end to end before the next one lands.
**Phase 1 (foundation & access control) is live** in this repository.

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

## What is live today (Phase 1)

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

Everything that belongs to a later phase is visible in the navigation with its phase badge and opens a
"coming next" page that explains exactly what that phase delivers.

---

## Delivery roadmap

| Phase | Theme | Status |
|---|---|---|
| 1 | Foundation & access control | ✅ Live |
| 2 | Catalogue & partners (products, categories, barcodes, customers, suppliers) | Next |
| 3 | Purchasing & inventory | Planned |
| 4 | Sales & POS terminal | Planned |
| 5 | Accounts & finance | Planned |
| 6 | Reports & statements | Planned |
| 7 | Public website & messaging | Planned |

Full detail: [`docs/ROADMAP.md`](docs/ROADMAP.md) · Phase 1 notes:
[`docs/phases/PHASE-1.md`](docs/phases/PHASE-1.md)

---

## Project structure

```
src/
├── components/
│   ├── layout/     AppShell, Sidebar, Topbar, AuthLayout, PageHeader
│   └── ui/         Button, Input, Select, Textarea, Card, Badge, Modal, Switch, Avatar…
├── context/        AuthProvider (session + profile), SettingsProvider (business + branch)
├── lib/            supabase client, permissions matrix, types, formatters
├── modules/        navigation registry (the single source of truth for modules & phases)
└── pages/          Dashboard, Settings, Branches, Team, Profile, Activity, Roadmap, ComingSoon…
docs/               roadmap and per-phase delivery notes
```

### Adding a module later

1. Build the tables + RLS in a Supabase migration under `supabase/migrations` style naming.
2. Add the route in `src/App.tsx` and flip the item's `status` from `soon` to `live` in
   `src/modules/navigation.ts`.
3. Gate access with the existing `RequireModule` component and the `ModuleKey` matrix.

---

## Database (Phase 1)

| Table | Purpose |
|---|---|
| `app_settings` | Single-row business profile: identity, currency, VAT, numbering, fiscal year |
| `branches` | Outlets / warehouses / head office, one flagged `is_main` |
| `profiles` | Staff profile linked to `auth.users`, carrying role, branch and status |
| `audit_logs` | Append-only activity trail (`action`, `entity`, `details` JSONB) |

Helper functions: `current_role()`, `is_admin()`, `is_staff()`, `staff_exists()`,
`business_summary()`, plus triggers `handle_new_user` (auto-provisions a profile) and
`guard_profile_fields` (blocks self-service privilege escalation).

### Security model

- RLS is enabled on every table; the anon key alone can read nothing.
- Staff can read the directory, update only their own profile, and cannot change their role, branch,
  employee code or active flag — a database trigger rejects it even if the API is called directly.
- Only administrators can write settings and branches; only admins/managers can read the audit log.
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

## Known limitations (Phase 1)

- Staff self-register through the invite link and start as **Cashier**; an admin then assigns the role.
  Email-based invitations arrive with the messaging work in Phase 7.
- Single business per workspace (branches, not tenants). Multi-tenancy can be layered on later.
- The dashboard intentionally reports foundation metrics; sales/stock KPIs arrive with Phases 3–4.
