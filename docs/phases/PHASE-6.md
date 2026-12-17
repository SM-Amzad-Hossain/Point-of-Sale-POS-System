# Phase 6 — Reports & statements

**Status:** ✅ Live · migrations `phase6_seed_demo_operations`, `phase6_purchase_discount_account`,
`phase6_repost_purchases`, `phase6_reporting_views`.

The shop can now answer its own questions: what sold today, what it bought, what is left on the shelf,
what is in the drawer and what each customer or supplier owes. Every report reads the same operational
tables the rest of the app writes, and the finance numbers tie back to the ledger.

---

## What shipped

### Database

| View | Purpose |
|---|---|
| `report_daily_sales` | Per trading day: invoices, items, gross, discount, VAT, net, collected, due |
| `report_daily_purchases` | Per day: received vouchers, gross, discount, input VAT, total, paid, due |
| `report_stock_valuation` | Branch × product: quantity, weighted average cost, value, reorder level, `ok/low/out` state |
| `report_product_performance` | Product-wise quantity sold, revenue, cost, returns, last sold date and current stock value |
| `report_customer_ledger` | Invoices (debit), sales returns and receipts (credit) per customer — the statement backbone |
| `report_supplier_ledger` | Purchases (credit), purchase returns and payments (debit) per supplier |

All six are `security_invoker` views, `SELECT`-only for `authenticated`, with `anon` revoked — the same
shape as the Phase 5 finance views, so RLS on the underlying tables still decides what a user sees.

### Accounting fix found by the reports

Purchase vouchers can carry a header discount. The poster was debiting inventory **net of the discount**
while the stock ledger capitalised goods at **full cost**, so inventory in the ledger drifted from
`stock_on_hand` (a 50.00 gap on one voucher). Now:

- inventory is debited at gross `subtotal` (what actually entered stock),
- payable is credited at the voucher total,
- the discount credits a new income head **`4950 · Purchase discounts`** (`system_key = purchase_discount`).

Existing purchase vouchers were re-posted, and inventory now equals the stock ledger to the paisa.

### UI

| Route | Page |
|---|---|
| `/reports` | Sales report: day-by-day table, payment mix, cashier performance, top products with margin, returns, VAT position |
| `/reports/purchases` | Purchases: day-by-day, supplier summary, top purchased products, returns, payments, input VAT |
| `/reports/stock` | Stock: valuation with low/out badges, low-stock list, movement by type, busiest products, slow movers (60+ days) |
| `/reports/cash` | Cash & shifts: drawer and bank cards, every movement, shift reconciliation, expenses paid, other income |
| `/reports/statements` | Party statements: pick customer or supplier, opening → running balance → closing, mirrors the ledger |

Every report shares the same period picker (*this month / last month / this quarter / this year / all
time*, plus custom dates), has a **Print** button (the existing A4 print stylesheet hides the shell) and
**Export CSV** with a UTF-8 BOM so Excel opens the taka figures correctly. The Insights navigation group
is live; the dashboard's "New in Phase 6" card links all five reports.

---

## Workflows

**Month-end sales review** — Reports → pick *This month* → read net sales, collections and outstanding;
switch to the payment mix to see how much came in cash vs bank; export the daily table for the accountant.

**Restock run** — Reports → Stock → filter a branch → read the low-stock list, then raise purchase
vouchers in Purchasing.

**Cash reconciliation** — Reports → Cash & shifts → compare expected vs counted per shift, then scan the
movement table for anything that did not come from a sale.

**Send a statement** — Reports → Statements → choose Customer or Supplier → set the period → Print or
Export CSV. Opening balance includes everything before the period, so the closing figure matches the
party's ledger balance exactly.

---

## Verification

- **Sales**: 26 completed invoices across 14 trading days, net **7,222.85**, output VAT **335.85**.
- **Purchases**: 2 received vouchers worth **8,941.80**, **2,000.00** paid, **6,941.80** due; one 50.00
  header discount now posts to *Purchase discounts*.
- **Returns**: sales returns **475.00**, purchase return **264.00**.
- **Stock**: 52 branch-product rows, value **407,393.00** — equal to ledger inventory to the paisa;
  two low-stock products (Mineral Water 1L 35, Ball Pen Blue 38).
- **Statements tie to the books**: every customer's statement closing equals `customer_balances`, and
  every supplier's equals `supplier_balances` (e.g. Fresh Foods 5,207.80, BrightHome 10,970.00).
- **Ledger**: 43 vouchers / 174 lines, debits = credits = **520,602.65**, difference `0.00`.
- **Posting coverage**: the demo run exercised purchase, supplier payment, purchase return, damage,
  stock count and stock transfer posters for the first time — all balanced.
- `npm run build` green; all five report routes transform in the dev server.

**Demo operations data:** 2 purchase vouchers (Fresh Foods, BrightHome), 1 supplier payment, 1 purchase
return, 1 damage write-off, 1 stock transfer MAIN → WH-01, 1 posted cycle count.

---

## Deliberately deferred

- Scheduled/emailed report delivery and saved report presets.
- PDF rendering (printing goes through the browser's print dialog today).
- Multi-period comparisons (this month vs last) and chart visualisations.
- Custom report builder, column chooser and pivot exports.
- Branch-level P&L (statements are business-wide).
- Barcode/QR scanning of stock counts from a phone.
- Tax return packs (VAT-return worksheet, withholding) beyond the period summaries here.
