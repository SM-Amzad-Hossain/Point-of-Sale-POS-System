# Phase 1 — Foundation & access control

**Status:** live · **Shipped:** 17 Dec 2026 · **Stack:** React 19 + Vite 8 + Tailwind v4 + Supabase

---

## Scope

| Area | Delivered |
|---|---|
| Authentication | Email/password sign-in, persisted session, auto-refresh, password change |
| Authorisation | 5 roles × 14 modules, UI gating plus Postgres RLS |
| Organisation | Branches (outlet / warehouse / head office), main branch, active flag |
| Configuration | Business identity, logo, currency, VAT, invoice & purchase prefixes, fiscal year, receipt footer |
| Team | Directory, role/branch assignment, suspension, invite link, last sign-in |
| Governance | Append-only audit log with filters and JSON detail viewer |
| Shell | Collapsible sidebar, branch switcher, role-aware nav, roadmap, 404, access denied |

---

## Database objects

### Tables

- `app_settings` — single row (`id boolean primary key check (id)`), seeded on migration.
- `branches` — unique `code`, `kind` check constraint, one `is_main` row maintained by the UI.
- `profiles` — 1:1 with `auth.users`, `role public.user_role`, optional `branch_id`, `employee_code`.
- `audit_logs` — bigserial id, actor (`user_id`, `user_email`), `action`, `entity`, `details jsonb`.

### Functions & triggers

| Object | Purpose |
|---|---|
| `current_role()` | Role of the calling user (security definer, bypasses RLS) |
| `is_admin()` / `is_staff()` | Policy helpers |
| `staff_exists()` | Lets the login page detect first-run setup without exposing profiles |
| `business_summary()` | Public-safe branding (name, logo, counts) |
| `handle_new_user()` | Auto-creates a profile on signup; first ever account becomes admin |
| `guard_profile_fields()` | Blocks non-admin changes to role, branch, employee code, status |
| `touch_updated_at()` | `updated_at` maintenance |

### RLS summary

| Table | Read | Write |
|---|---|---|
| `app_settings` | any authenticated staff | admin only |
| `branches` | any authenticated staff | admin only |
| `profiles` | active staff | own row (guarded fields locked) or admin |
| `audit_logs` | admin, manager | any authenticated (insert only) |
| `storage.objects` (`media` bucket) | public read | authenticated write |

---

## Application structure

- `src/modules/navigation.ts` — the module registry. Each entry declares icon, module key, phase and
  `live`/`soon`. The sidebar, roadmap, coming-soon pages and route table are all generated from it.
- `src/lib/permissions.ts` — `ModuleKey` matrix per role; `can(role, module)` is used by nav and routes.
- `src/context/AuthProvider.tsx` — session + profile lifecycle, sign in/up/out, profile updates.
- `src/context/SettingsProvider.tsx` — business settings, branch list, active branch (localStorage),
  currency formatter.
- `src/pages/*` — Dashboard, SettingsBusiness, Branches, Team, Profile, Activity, Roadmap, ComingSoon.

---

## Screens

1. **Login / Signup** — split-screen brand panel, inline error mapping for auth failures, first-run
   detection via `staff_exists()`.
2. **Dashboard** — greeting, business/branch/role chips, four foundation KPIs, setup checklist with
   phase locks, delivery roadmap, business snapshot, team preview, recent activity.
3. **Business Settings** — identity, contact, logo upload to Supabase Storage, VAT/numbering, regional,
   receipt footer, with validation and audit write.
4. **Branches** — card grid with kind/status badges, create/edit modal, activate toggle, guarded delete.
5. **Team & Staff** — filterable table, inline role and branch changes (admin), status toggle, invite
   modal with copyable signup link.
6. **Profile** — own details, avatar upload, password change, permission summary, account facts.
7. **Activity Log** — searchable audit trail with action filters and JSON payload viewer.
8. **Roadmap / Coming Soon** — phase status, module list and per-phase deliverables.

---

## Verification checklist

| Check | Result |
|---|---|
| Migration applied cleanly (4 tables, enums, RLS, triggers, storage bucket) | ✅ |
| Seed data: 2 branches, 1 business profile, 4 staff accounts | ✅ |
| `npm run build` type-checks and bundles | ✅ |
| Dev server serves the app on `0.0.0.0:5173` | ✅ |
| Role matrix filters navigation per role | ✅ (logic verified) |
| Demo sign-in with seeded admin | ⚠️ verify in browser — Supabase is not reachable from the build sandbox |

---

## Known limitations

- Public signup is enabled so teammates can self-register; every new account is a **Cashier** until an
  admin assigns a role. Tighten with email invitations in Phase 7.
- Deleting a branch is blocked in the UI for the main branch; later phases add referential guards once
  sales/stock reference branches.
- Single business per workspace; a `tenant_id` can be introduced without breaking the current schema.

---

## Next phase

**Phase 2 — Catalogue & partners:** products, categories, brands, units, barcode generation, customers
and suppliers. It consumes `branches` (per-branch stock) and `app_settings` (VAT, currency, numbering)
exactly as configured in Phase 1.
