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

**Exit criteria:** every operational voucher produces a balanced double entry. ✅ — trial balance agrees
to the penny, and receivables/payables/inventory equal their operational views.

---

## Phase 6 — Reports & statements ✅ Live

- Daily sales and purchase summaries with period pickers
- Stock valuation, low-stock alerts, movement by type and slow movers
- Cash report with shift reconciliation, expenses paid and other income
- Customer and supplier statements with running balances
- Sales, purchase, return and damage analysis, payment mix and cashier performance
- Profit & loss and balance sheet live under Financial Reports; CSV exports on every report
  (PDF via the browser print stylesheet)

**Exit criteria:** an accountant can produce month-end statements from the app alone. ✅ — all five
reports share one period picker, print, export CSV, and tie to the ledger to the paisa.

---

## Phase 7 — Public website, messaging & backups ✅ Live

- Public site at `/site`: noticeboard, events, gallery, team profiles and a contact form
- Content studio at `/website`: publish, pin, schedule expiry, manage albums and team cards
- Contact inbox with read/replied/archived states and reply-by-email
- Notification templates plus an outbox for due reminders, receipts and low stock alerts
- Backup & exports at `/backup`: per-dataset JSON snapshots, CSV export, schedules and website restore
- Anonymous visitors read public views only; no base table is exposed

**Exit criteria:** the business can publish content and notify customers without a developer. ✅ — the
noticeboard, events, gallery, team page and contact form are live, the inbox tracks replies, and the outbox
renders real balances. **Deferred:** an SMS/email gateway (messages are prepared and marked sent by hand),
cron-driven schedules, WordPress mirroring, and restoration of operational data.

---

## Working agreement

1. **Schema first** — migration applied and verified before UI work starts.
2. **Permissions in the database** — every table ships with RLS, not just UI guards.
3. **Audit everything** — each mutation writes an activity entry.
4. **Preview before claiming done** — the app is run and exercised after each phase.
