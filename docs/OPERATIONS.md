# Operations & troubleshooting

## Sign-in shows "Account not active" / "Could not load your staff profile"

The app resolves your staff row from `public.profiles` immediately after Supabase Auth signs you in. If that
read is rejected, the screen reports it instead of silently looping.

| Symptom | Cause | Fix |
|---|---|---|
| Banner shows `permission denied for table profiles` | The API roles (`anon`, `authenticated`) lack table grants — RLS only filters rows *after* privileges are granted | Re-apply the grants below |
| Banner shows `infinite recursion detected in policy` | A policy queries the table it protects without a `security definer` helper | Use `public.is_staff()` / `public.is_admin()` (already security definer) |
| No banner, "Account not active" | `profiles.is_active = false`, or the user has no profile row | Admin re-activates them in **Team & Staff**, or the signup trigger creates the row |

### Required grants

Supabase normally applies these automatically. Tables created through the Management API (as this project's
were) can miss them, which makes every table look empty or blocked to signed-in users:

```sql
grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;

alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on routines to anon, authenticated, service_role;
```

Grants are **not** a security hole: row level security is enabled on every table and still decides which
rows each role may read or write.

### Verify as the API roles

Run this in the SQL editor to confirm a staff account can see its data:

```sql
begin;
select set_config('request.jwt.claims',
  '{"sub":"<profile-uuid>","role":"authenticated"}', true);
set local role authenticated;
select public.is_staff(), public.is_admin(),
       (select count(*) from public.profiles)  as profiles,
       (select count(*) from public.products)  as products,
       (select count(*) from public.branches)  as branches;
rollback;
```

Expected for the seeded admin: `is_staff = true`, `is_admin = true`, `profiles = 4`, `products = 26`.

To prove the boundary, re-run with `{"role":"anon"}` and `set local role anon` — every count must be `0`.

---

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@nexusretail.com` | `Nexus@2026` |
| Manager | `farhana@nexusretail.com` | `Nexus@2026` |
| Cashier | `rakib@nexusretail.com` | `Nexus@2026` |
| Storekeeper | `sumon@nexusretail.com` | `Nexus@2026` |

Rotate or delete these before any real deployment (Supabase Auth → Users, or suspend them in Team & Staff).

---

## Adding a new module (checklist)

1. Apply a migration: tables, constraints, indexes, `touch_updated_at()` trigger.
2. `alter table … enable row level security` + read/write policies using `is_staff()` / `current_role()`.
3. Mirror the write rules in `src/lib/permissions.ts` (`ModuleKey` matrix and `canWrite`).
4. Register the nav entry in `src/modules/navigation.ts` and flip `status` to `live`.
5. Log mutations through `logActivity()` so the audit trail stays complete.
6. Run `npm run build` and exercise the flow in the preview before claiming the phase is done.
