# Delivery roadmap

Seven phases, shipped in order. A phase is only marked **live** once its schema, UI, permissions and
audit trail have been exercised end to end.

---

## Phase 1 — Foundation & access control ✅ Live

- Email/password auth with persisted sessions and password change
- Five roles enforced in UI + RLS (admin, manager, accountant, cashier, storekeeper)
- Branches: outlets, warehouses, head office, main-branch rules
- Business identity, logo, currency, VAT, document numbering, fiscal year
- Team directory with role/branch assignment and suspension
- Append-only audit trail with a detail viewer
- App shell: collapsible branch-aware navigation, profile, roadmap, access denied, 404

**Exit criteria:** a new workspace can be configured, staffed and audited without touching SQL.

---

## Phase 2 — Catalogue & partners ✅ Live

- Product master: SKU, EAN-13 barcode, category, brand, unit, cost, selling price, wholesale price,
  VAT, reorder level, image, active flag
- Categories (hierarchical), brands, units of measure with decimal quantities
- Barcode generation and A4 label printing (38×25 / 50×30 / 60×40 mm, 2–4 columns)
- Customer profiles: contact, credit limit, opening due, retail/wholesale type
- Supplier directory: contact person, opening payables
- Auto-numbering: `SKU-0001`, `CUS-0001`, `SUP-0001`
- Product search by name, SKU or barcode

**Exit criteria:** a shop's full product and partner data can be loaded and searched. ✅

**Deferred to a later pass:** CSV import/export, product variants, the global `⌘K` palette.

---

## Phase 3 — Purchasing & inventory ✅ Live

- Supplier-wise purchase vouchers, approval and goods receiving
- Supplier due, advance payments and purchase returns
- Branch stock ledger, transfers between outlets and warehouse
- Damage entry, physical stock counts and variance approval
- Weighted-average valuation, reorder alerts

**Exit criteria:** stock on hand reconciles with purchases, transfers, damages and counts. ✅

**Deferred to a later pass:** partial receiving, PO approval workflow, per-product movement history,
reorder suggestions, document attachments, CSV opening-stock import.

---

## Phase 4 — Sales & POS terminal ✅ Live

- Full-screen POS terminal with barcode scanning and keyboard shortcuts
- Hold/resume bills, split payments, line and invoice discounts
- Sales invoices with due balance and advance collection
- Returns: exchange, wastage exchange, refunds, wastage
- Thermal receipt printing and reprint from history
- Cashier shift open/close and cash drawer reconciliation

**Exit criteria:** a complete trading day can be rung, refunded and closed on one terminal. ✅

**Deferred to a later pass:** offline selling, direct ESC/POS printing, gift vouchers, layaway,
line-level discount UI, cashier branch locking, petty cash in/out.

---

## Phase 5 — Accounts & finance ✅ Live

- Chart of accounts with groups, system heads and live balances
- Journal, contra, payment and receipt vouchers, with reversal by mirror entry
- Expenses and other income documents against a head and a paying account
- Bank and cash accounts with running balances and funds transfers
- Automatic posting from sales, purchases, payments, returns, damages and stock counts
- Trial balance, income statement, balance sheet, general ledger and party ageing

**Exit criteria:** every operational voucher produces a balanced double entry. ✅ — trial balance totals
agrees to the penny (`505,890.85` both sides), and receivables/payables/inventory equal their operational
views.

---

## Phase 6 — Reports & statements ⏭ Next

- Daily sales and purchase summaries
- Product-wise and supplier-wise stock reports
- Cash report, due report, customer and supplier statements
- Low-stock and product-movement alerts
- Sales, purchase, return and damage reports
- Profit & loss, balance sheet, tax-ready exports (CSV/PDF)

**Exit criteria:** an accountant can produce month-end statements from the app alone.

---

## Phase 7 — Public website & messaging

- Public site: noticeboard, events, gallery, employee profiles, contact form
- SMS and email notifications for dues, receipts and low stock
- Backup, restore and scheduled exports
- Custom report builder and saved report views

**Exit criteria:** the business can publish content and notify customers without a developer.

---

## Working agreement

1. **Schema first** — migration applied and verified before UI work starts.
2. **Permissions in the database** — every table ships with RLS, not just UI guards.
3. **Audit everything** — each mutation writes an activity entry.
4. **Preview before claiming done** — the app is run and exercised after each phase.
