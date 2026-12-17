# Phase 4 — Sales & POS terminal

**Status:** ✅ Live · migrations `phase4_sales_schema_v2`, `phase4_sales_functions`,
`phase4_due_net_of_return_credits`, `phase4_seed_demo_sales`, `tighten_phase4_table_grants`.

The shop can now trade: scan, price, split payment, hold a bill, return it, collect a due and reconcile
the drawer. Selling writes to the same `stock_movements` ledger as purchasing, so one number explains
stock everywhere.

---

## What shipped

### Database

| Object | Purpose |
|---|---|
| `sales` | Invoice header: number, branch, customer, cashier, shift, totals, void state |
| `sale_items` | Lines with price, cost snapshot (weighted average at sale time) and line totals |
| `sale_payments` | Split tenders per invoice — cash, card, mobile, bank, cheque |
| `sales_returns` / `sales_return_items` | Refund, exchange and wastage returns with restock control |
| `customer_payments` | Receipts against dues or unallocated advances |
| `cash_shifts` | Shift open/close with float, counted cash, expected cash and difference |
| `held_bills` | Parked carts (JSONB lines) — the only table the client writes directly |
| `sale_balances` (view) | Total, paid, credited and due per invoice |
| `customer_balances` (view) | Opening + net invoice dues − receipts, per customer |
| `cash_shift_summary` (view) | Cash sales, cash receipts, cash refunds, expected drawer |

Numbering: invoices use `app_settings.invoice_prefix` (default `INV`), returns `SRT`, receipts `RCP`,
shifts `CSH`, all through `next_code()` counters.

### Posting functions (SECURITY DEFINER, RPC-only)

| Function | Effect |
|---|---|
| `finalize_sale(branch, customer, items, payments, discount, vat%, note, sold_at)` | Validates stock, prices the basket, writes invoice + lines + tenders + `sale` movements, enforces credit limit |
| `create_sale_return(sale, branch, customer, type, restock, refund method, note, items)` | Credits the invoice due first, refunds the remainder; restocks as `sale_return` unless wastage/no-restock |
| `record_customer_payment(customer, branch, amount, method, reference, date, note, sale)` | Receipt against a due or as an advance; stamped with the open shift |
| `open_shift(branch, float)` / `close_shift(shift, counted, note)` | Drawer lifecycle with expected-vs-counted difference |
| `void_sale(sale, reason)` | Admin/manager only; restores stock, marks invoice voided, removes it from dues |

### Pricing and money rules

- **Wholesale pricing** — selecting a wholesale customer reprices the basket to `wholesale_price`
  (falling back to `selling_price`), and the server applies the same rule if the client omits a price.
- **VAT** applies to `subtotal − discount`; every figure is rounded to 2 decimals at the line and header.
- **Credit** — a short payment is only allowed with a customer attached; `credit_limit = 0` means unlimited;
  otherwise `current balance + new due ≤ limit` is enforced server-side.
- **Returns** — value is offset against the invoice's outstanding due first (`applied_to_due`), the rest is
  a refund. Return credits reduce invoice due, and `customer_balances` does not double-subtract them.
- **Wastage** never re-enters sellable stock; a restocked return posts `sale_return` at the original cost.
- **Voids** are blocked when returns exist, and blocked twice over (status check + role guard).
- **Shift reconciliation** — expected cash = float + cash sales + cash receipts − cash refunds.

### Guards and grants

- `require_pos_role()` → admin, manager, cashier. `require_sales_manager()` → admin, manager (voids).
- Same context logic as Phase 3: no JWT = database console (allowed), `service_role` allowed, `anon`
  rejected, `authenticated` checked against `profiles.role`.
- `EXECUTE` on all sales functions is revoked from `PUBLIC`/`anon`; documents and views are `SELECT`-only
  for `authenticated`. Only `held_bills` accepts client inserts/updates/deletes, guarded by `is_staff()`.

### UI

| Route | Page |
|---|---|
| `/pos` | Full terminal: barcode-first search, category chips, product grid with live stock, cart with quantity steppers, wholesale repricing, discount/VAT, split tenders, change, hold/resume, shift open/close, printable 80 mm receipt |
| `/sales` | Invoice ledger with date range, status filter (paid/due/voided), receipt view/print, collect due, void; live cash-shift panel |
| `/sales/returns` | Returns against an invoice (quantity-capped by what was sold) or unlinked, refund/exchange/wastage, restock toggle, due-offset preview |
| `/sales/collections` | Customer balances, credit limits, advances, receipt history, receive payment applied to a chosen invoice |

Receipts print through a dedicated 80 mm window so the app's A4 barcode print styles stay untouched.

Keyboard: `F2` focus scan/search, `F4` pay, `F8` hold.

Dashboard now shows **today's sales** in the stat row, unlocks the "Ring up the first sale" and
"Reconcile a cash shift" checklist items, and links the Phase 4 workspaces.

---

## Workflows

**Ring a sale**

1. POS → scan a barcode (Enter adds it) or tap products. Stock badges come from the branch ledger.
2. Pick a customer for wholesale pricing or credit; walk-in otherwise.
3. Adjust discount/VAT if needed, press **Pay** (F4).
4. Cash, card, mobile or split tenders; change is calculated live. Short payment with a customer becomes
   due; without one the sale is refused.
5. Complete → receipt prints; stock decreases; the invoice lands in Sales.

**Hold and resume** — `F8` parks the cart in `held_bills`. Resume from the **Held** button; the row is
deleted once loaded.

**Return** — Returns → choose the invoice, type the quantities, pick refund/exchange/wastage. The preview
shows how much offsets the due and how much is refunded. Restock is on unless wastage.

**Close the day** — POS header → **Close** on the shift. Expected cash is computed from the shift's cash
sales, cash receipts and cash refunds; enter the counted amount and the difference is stored.

---

## Verification

- **Cash sale** (rolled-back run): 2 × 78 + 1 × 100 with 5% VAT → 268.80, fully paid by a 5,000 tender;
  stock 40 → 38; drawer expected 2,290.80 (2,000 float + 268.80 cash + 100 receipt − 78 refund).
- **Wholesale pricing**: the same rice priced at 74 for a wholesale customer → credit invoice due 77.70
  on a single unit before VAT, 155.40 for two.
- **Return against due**: 155.40 due → 74 credited → 81.40 due, customer balance 12,655.40 → 12,581.40.
- **Guards**: cashier void rejected (`Only an admin or manager can void an invoice`); storekeeper selling
  rejected (`Your role cannot sell or record receipts`); `anon` has no EXECUTE and no table reads.
- **Void**: manager void flips status to `voided` and returns stock 38 → 39; a second void is refused;
  voiding an invoice with returns is refused.
- **Grants**: `authenticated` can read documents and views, cannot insert/update/delete them; only
  `held_bills` is client-writable.
- `npx tsc --noEmit` and `npm run build` green; every new route/module transforms in the dev server.

**Demo data:** 24 invoices over the last 12 days (36 lines, 21 tenders, 3 credit sales), 2 returns,
gross 6,485.85, outstanding due 381.15, average ticket 270.24 — enough for the dashboard and the Phase 6
reports to look real.

---

## Deliberately deferred

- Offline/PWA selling with background sync.
- Direct ESC/POS thermal printing (current printing is the browser's 80 mm print dialog).
- Gift vouchers, layaway, partial invoice payments through the POS screen (dues are collected from Sales).
- Line-level discount UI (the columns and RPC support it; the terminal applies invoice-level discounts).
- Cashier branch locking (a cashier can switch branches; RLS limits nothing by branch yet).
- Shift-level petty cash in/out and cash drops.
- FIFO/batch costing — sales snapshot the branch weighted average, which suits retail pricing now.
