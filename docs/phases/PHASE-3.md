# Phase 3 — Purchasing & inventory

**Status:** ✅ Live · migrations `phase3_purchasing_inventory_schema`, `phase3_posting_functions`,
`harden_posting_function_guards`, `tighten_phase3_table_grants`.

The ledger is the product. Purchases, returns, transfers, damages, counts and manual adjustments all
write append-only rows to one table — `stock_movements` — and every quantity you see anywhere in the app
is derived from it. Nothing writes a stock figure directly.

---

## What shipped

### Database

| Object | Purpose |
|---|---|
| `stock_movements` | Append-only ledger: branch, product, signed quantity, unit cost, movement type, document reference |
| `purchase_orders` / `purchase_order_items` | Supplier purchase vouchers, `draft → received \| cancelled` |
| `supplier_payments` | Payments against a voucher, or unlinked advances |
| `purchase_returns` / `purchase_return_items` | Goods returned to a supplier |
| `stock_transfers` / `stock_transfer_items` | Branch-to-branch moves, posted immediately |
| `damage_entries` / `damage_entry_items` | Write-offs with a mandatory reason |
| `stock_counts` / `stock_count_items` | Physical counts with system vs counted variance |
| `stock_on_hand` (view) | Branch/product quantity, weighted average cost, stock value |
| `supplier_balances` (view) | Opening + purchases − payments − returns, per supplier |
| `purchase_order_balances` (view) | Voucher total, paid and due |

Document numbers come from triggers calling `set_document_number()` with prefixes
`PUR` (purchase), `PAY` (payment), `PRT` (return), `TRF` (transfer), `DMG` (damage), `CNT` (count).

Quantity is `numeric(14,3)` and cost is `numeric(14,4)`, so loose goods (kg, litre) and unit costs keep
their precision end to end.

### Posting functions (SECURITY DEFINER, RPC-only)

| Function | Effect |
|---|---|
| `create_purchase_order(supplier, branch, date, discount, vat%, notes, items)` | Creates a draft voucher; VAT applies to `subtotal − discount` |
| `receive_purchase_order(order)` | Draft → received, posts `purchase` movements at line cost |
| `cancel_purchase_order(order)` | Cancels a draft; nothing has hit stock yet, so no reversal is needed |
| `record_supplier_payment(...)` | Payment row; optional `purchase_order_id` ties it to a voucher's due |
| `create_purchase_return(...)` | Posts `purchase_return` movements at given cost and reduces supplier payable |
| `create_stock_transfer(from, to, date, note, items)` | Posts `transfer_out` + `transfer_in` at the source's average cost |
| `create_damage_entry(branch, date, reason, notes, items)` | Posts `damage` movements at average cost |
| `create_stock_count(branch, date, note, items)` | Posts one `adjustment` per counted variance, valued at average cost |
| `record_stock_adjustment(branch, product, qty, note, kind)` | Manual `opening`/`adjustment` movement; reason required |

Weighted average cost is computed by `stock_avg_cost(branch, product)` from the ledger.

### Guards and access

- `require_inventory_role()` allows **admin, manager, storekeeper** only.
- It distinguishes contexts properly: no JWT at all = database/sql console (allowed), `service_role`
  (allowed), `anon` (always rejected), `authenticated` (role checked against `profiles.role`).
- `EXECUTE` on every posting function was revoked from `PUBLIC`/`anon` and granted to
  `authenticated` + `service_role`, so an anonymous visitor cannot even reach the guard.
- Tables expose **SELECT only** to `authenticated` (`is_staff()`), and `anon` was revoked entirely.
  Document writes physically cannot bypass the RPCs from the API.

### UI

| Route | Page |
|---|---|
| `/purchases` | Purchase vouchers: list, create, receive, cancel, voucher detail, inline payment |
| `/purchases/payments` | Payments and advances, plus a live supplier ledger (dues and advances) |
| `/purchases/returns` | Returns with line costs and supplier credit |
| `/inventory` | Stock on hand per branch: value, average cost, low-stock and out-of-stock states, adjustments |
| `/inventory/transfers` | Transfers with live source-branch stock in the product picker |
| `/inventory/damages` | Damage entries with reason presets |
| `/inventory/counts` | Count sheet: system vs counted variance before posting, variance detail after |

Shared building blocks: a searchable `ProductSelect` (name, SKU or barcode) and a `LineItems` editor used
by every document form.

Dashboard now leads with **stock value**, **supplier payable** and low-stock counts, unlocks the
"Load opening stock" checklist item once stock exists, and links the Phase 3 workspaces. Every mutation
writes an audit entry (`purchase.created`, `purchase.received`, `supplier.payment`, `stock.transfer`,
`stock.damage`, `stock.count`, `stock.adjusted`).

---

## Workflows

**Buy stock**

1. Purchases → **New purchase**, choose supplier, receiving branch, lines and VAT.
2. Save as draft. The voucher is not stock yet and not payable.
3. **Receive goods** — posts one `purchase` movement per line at its cost, locks the voucher.
4. Pay from the row action or Supplier payments. Due = total − payments.

**Move stock between branches**

Stock transfers → **New transfer**. The picker shows what the source branch actually holds. Posting
writes an out and an in at the source's weighted average, so the receiving branch inherits a sensible cost.

**Reconcile the shelf**

Stock counts → **New count**, type only the products you physically checked. Each entered line becomes
an `adjustment` equal to `counted − system`, valued at average cost, and the count records the total
variance value. Blank rows are ignored.

**Write off damage**

Damage entry → reason preset (or your own), branch, products. Damage is costed at average cost and
removed immediately.

---

## Verification

- **Arithmetic** (rolled-back end-to-end run on `Miniket Rice 5kg`): purchase 10 × 68 + 5% VAT = 714.00;
  100 paid → due 614.00, supplier balance 614.00; stock 40 → 53 after +10 purchase, −5 transfer,
  −2 damage, +10 count variance; destination 75 → 80; transfer value 340.00; damage cost 136.00;
  variance value 680.00. Every figure reconciled.
- **UI payload replay** using the exact JSON the forms send: voucher total 228.38 for 3 × 72.50 + 5%,
  status `received`, count posted to 50 units on hand.
- **Guards:** cashier → `Your role cannot change purchasing or inventory`; storekeeper → allowed;
  `has_function_privilege('anon', …)` = false; anonymous table reads = false.
- **Grants:** `authenticated` can SELECT documents/views, cannot INSERT/UPDATE/DELETE them directly.
- `npx tsc --noEmit` and `npm run build` green; every new route and module transforms without error in
  the dev server.

---

## Deliberately deferred

- Partial receiving / over-receipt tolerance (receiving is all-or-nothing per voucher).
- Purchase-order approval workflow and backdated-voucher approval.
- Capping a return against the quantity actually purchased (the ledger allows it; the form does not
  yet warn).
- Per-product movement history drawer (the data is in `stock_movements`; the UI shows balances only).
- Automated reorder suggestions and purchase planning from sales velocity.
- Attachments (supplier invoices, damage photos) on documents.
- CSV import of opening stock.
