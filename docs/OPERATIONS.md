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

> **Careful with the routine grants.** `grant all on all routines` and the matching
> `alter default privileges` line hand `anon` and `authenticated` EXECUTE on *every* function, which is
> exactly what the Supabase linter warns about. Table and sequence grants are safe to re-apply wholesale.
> After re-running the routine lines, re-apply the function hardening described in
> [Supabase security linter](#supabase-security-linter) below.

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

## Finance ledger checks

Every operational voucher posts a balanced double entry, so these two queries should always agree. Run
them after any change to posting functions or cut-over data:

```sql
-- 1. the ledger must balance, and tie to the operational views
select
  (select sum(debit) - sum(credit) from public.journal_lines)                       as trial_balance_diff,
  (select sum(balance) from public.account_balances where system_key = 'receivable')
    - (select sum(balance) from public.customer_balances)                           as ar_diff,
  (select sum(balance) from public.account_balances where system_key = 'payable')
    - (select sum(balance) from public.supplier_balances)                           as ap_diff,
  (select sum(balance) from public.account_balances where system_key = 'inventory')
    - (select sum(stock_value) from public.stock_on_hand)                           as inventory_diff;

-- 2. every posted voucher balances on its own
select e.entry_no, sum(l.debit) dr, sum(l.credit) cr
from public.journal_entries e join public.journal_lines l on l.entry_id = e.id
group by e.id, e.entry_no
having sum(l.debit) <> sum(l.credit);
```

Both results must be empty / zero. `post_journal()` refuses unbalanced vouchers, so a non-zero value means
someone edited lines directly — restore from an `opening` re-post or reverse the affected voucher.

Role boundaries can be checked the same way as other modules (see above): a cashier calling
`create_expense`, `create_journal_entry` or `transfer_funds` must get
*“Your role cannot post to the ledger”*, and `void_journal_entry` is admin/manager only.

---

## Report definitions

Reports never store totals of their own — each one is derived, so a correction in the source document
flows through immediately.

| Report | Reads | Notes |
|---|---|---|
| Sales | `report_daily_sales`, `sale_payments`, `sale_items`, `sales_returns` | Completed invoices only; voided invoices are excluded everywhere |
| Purchases | `report_daily_purchases`, `purchase_order_items`, `purchase_returns`, `supplier_payments` | Received vouchers only |
| Stock | `report_stock_valuation`, `stock_movements`, `report_product_performance` | Valuation = quantity × branch weighted average cost |
| Cash | `bank_ledger`, `cash_shifts`, `expenses`, `incomes` | In = debits to a cash/bank head, out = credits |
| Statements | `report_customer_ledger`, `report_supplier_ledger` | Closing must equal `customer_balances` / `supplier_balances` |

Purchase discounts post to **4950 · Purchase discounts**, so inventory is capitalised at gross cost and
the discount shows up as income. If inventory ever drifts from `stock_on_hand`, run the finance ledger
check above — the difference is always a posting rule, never rounding.

---

## Website, messaging & backups

### What is public

The public site reads **views**, never tables: `public_site_profile`, `public_notices`, `public_events`,
`public_gallery_albums`, `public_gallery_photos`, `public_team`, `public_products`.

Every one of those views is declared `security_invoker = on`, so it runs with the caller's rights and the
row level security policies on the base tables, not with the privileges of the view owner. `anon` therefore
needs table access, and gets it in the narrowest form that keeps the site working:

- content tables (`notices`, `events`, `gallery_albums`, `gallery_photos`, `website_team`): `select` is
  granted, and the read policy returns **published rows only** (`is_published`, plus `expires_at` for
  notices). Drafts are invisible to visitors but still visible to staff through `is_staff()`.
- `products`: column level `select` on the shop columns only. `cost_price` and `reorder_level` are not
  granted.
- `app_settings`: column level `select` on the business identity columns only. Tax, numbering and
  appearance settings are not granted.
- `product_categories`: `id` and `name` only.

```sql
-- as an anonymous visitor: published rows only, no drafts, no cost price
begin;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select count(*) from public.public_notices;                          -- published notices
select count(*) from public.notices where not is_published;          -- 0
select count(*) from public.public_products;                         -- shop catalogue
select cost_price from public.products limit 1;                      -- permission denied
rollback;
```

If a view is ever recreated without `security_invoker = on`, the Supabase linter reports
`security_definer_view` and the view starts bypassing RLS. Re-run
`alter view public.<name> set (security_invoker = on);` to fix it.

Rules of thumb:

- Promoting a notice, event, album, photo or team card = the publish switch in **Website content**.
- Slugs come from the title and are de-duplicated automatically (`winter-pantry-offer`, `…-2`). Editing a
  title rewrites the slug, so older links stop working — check the URL after renaming.
- Contact form submissions are the only anonymous write. `submit_contact_message` validates, rate-limits
  (three per email/phone per ten minutes) and stores into `contact_messages`, which only admin/manager can
  read.

### The outbox

`notification_templates` holds the wording; `notification_queue` holds prepared messages with
`queued / sent / failed`. Preparing reminders is idempotent for 24 hours per customer, so a double click is
safe.

```sql
-- outbox health
select status, count(*) from public.notification_queue group by status;
select key, channel, is_active from public.notification_templates order by key;
```

No SMS or email gateway is connected. The page is explicit about it: copy the message, send it from your
phone or mail app, then press the tick to mark it sent. When a provider is added later, only the sending
step changes — the queue, templates and statuses stay.

### Backups

- **Full snapshot** on `/backup` writes every table to one JSON file in dependency order.
- **Schedules** (`export_schedules`) track when a copy is next due; pressing Run downloads it and stamps
  `last_run_at` and `last_rows`. They are reminders, not a server cron.
- **CSV export** writes one table at a time (UTF-8 with BOM, so Excel reads taka correctly).
- **Restore** from a snapshot covers website content only (albums, photos, notices, events, team cards).
  It upserts by id and never deletes. Operational and financial data needs a DBA-run import.

Keep the full snapshot off-site: it contains customer contacts and the complete ledger.

---

## Supabase security linter

The dashboard linter (Database -> Linter) runs the SECURITY checks below against this project.
Migration `security_linter_hardening` in the project's migration history carries the SQL.

| Lint | Status | What was done |
|---|---|---|
| `security_definer_view` (ERROR) | fixed | All seven `public_*` views run with `security_invoker = on`. Anonymous reads go through published-only policies and column level grants. |
| `function_search_path_mutable` | fixed | `touch_updated_at`, `ean13_check`, `slugify`, `set_site_slug` and `render_template` are pinned with `set search_path = public`. |
| `rls_policy_always_true` | fixed | `audit_logs.audit_insert` now has `with check (user_id = auth.uid() or user_id is null)`, so an audit row can no longer claim to belong to another user. |
| `public_bucket_allows_listing` | fixed | The anonymous SELECT policy on the `media` bucket became `media_staff_read` (`to authenticated`). Files still load from known public URLs; anonymous clients can no longer list the bucket. |
| `anon_security_definer_function_executable` | reduced to 4 keepers | See below. |
| `authenticated_security_definer_function_executable` | reduced to 27 keepers | See below. |
| `auth_leaked_password_protection` | needs the dashboard | Not settable from SQL or the management API. Turn it on at Authentication -> Password -> "Prevent use of leaked passwords". |

### Function execute grants

SECURITY DEFINER functions in `public` are executable only by the roles that need them. Everything
else was revoked from `public`, `anon` and `authenticated`, and new functions no longer inherit an
open grant (the default privileges for `postgres` grant execute to `service_role` only):

- `anon`: `staff_exists` (login page check), `submit_contact_message` (public contact form),
  `is_staff` and `current_role` (both appear in row level security policies, which run as the caller).
- `authenticated`: the 23 RPCs the app calls (`finalize_sale`, `create_*`, `record_*`, `void_*`,
  `open_shift`/`close_shift`, `queue_due_reminders`, `queue_low_stock_alerts`, `mark_notification`,
  `transfer_funds`), plus `submit_contact_message`, `is_staff`, `is_admin` and `current_role` for the
  same policy reason.
- `service_role` keeps execute on everything.

Everything else is internal: trigger functions (`trg_*`, `set_document_number`, `set_invoice_number`,
`set_product_sku`, `set_entity_code`, `guard_profile_fields`, `handle_new_user`) and helpers
(`require_*`, `post_*`, `next_code`, `queue_message`, `stock_avg_cost`, `business_summary`, ...).
Trigger functions do not check EXECUTE when they fire (verified with a probe as `authenticated` with
the PUBLIC grant stripped), and calls made from inside a SECURITY DEFINER function run as the function
owner, which keeps its grant.

**When you add a new RPC**, grant it explicitly in the same migration:

```sql
grant execute on function public.my_new_rpc(<args>) to authenticated;
```

The linter will keep listing the app RPCs and the three policy helpers as WARN rows. Those are
intentional: they are the app's API surface, every write RPC checks the caller's role inside the
function through `require_*`, and the helpers are needed by policies that execute as the caller.
Re-running the revoke block after a schema change is safe; it only ever removes execute from roles
that are not in the keep lists.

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
