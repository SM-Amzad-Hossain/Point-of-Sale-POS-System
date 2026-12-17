# Phase 5 — Accounts & finance

**Status:** ✅ Live · migrations `phase5_accounting_schema`, `phase5_accounting_posting`,
`phase5_finance_guards_and_entry_rpc`, `phase5_transfer_and_reversal_rpc`, `phase5_fix_sale_return_posting`,
`phase5_ledger_catchup_v3`, `phase5_tighten_finance_grants`, `phase5_void_guard_already_reversed`,
`phase5_seed_demo_finance`, `phase5_seed_demo_capital`, `phase5_rescale_demo_finance`.
Phase 6 added `purchase_discount` (4950) and corrected the purchase posting — see `PHASE-6.md`.

Every operational document the shop already produces — invoice, purchase, supplier payment, customer
receipt, sale return, purchase return, damage, stock count, expense, other income, funds transfer — now
writes a **balanced double entry** into a real general ledger. The accounts module is the book of record;
the operational tables remain the source of truth for what happened.

---

## What shipped

### Database

| Object | Purpose |
|---|---|
| `accounts` | Chart of accounts: code, name, type (asset/liability/equity/income/expense), `system_key` for machine-wired heads, opening balance, active flag |
| `journal_entries` | Voucher header: number (`JV-…`), date, narration, `source_type`, `source_id`, status (`posted` / `reversal`), `reversal_of` |
| `journal_lines` | Debit/credit legs with memo; two or more per voucher |
| `bank_accounts` | Cash drawers and bank accounts, each linked to a ledger head |
| `expenses` / `incomes` | Expense `EXP-…` and receipt `INC-…` documents with head, paying account, method, reference |
| `account_balances` (view) | Opening + posted debits/credits and natural balance per account |
| `bank_balances` (view) | Running balance per drawer / bank account |
| `trial_balance` (view) | Per-account debit and credit columns |
| `bank_ledger` (view) | Every bank/cash movement with voucher, narration and source |

Seeded **22 accounts** with stable `system_key`s so posting never depends on names:
cash `1000`, bank `1010`, receivable `1100`, inventory `1200`, VAT input `1300`,
furniture & equipment `1500`, payable `2000`, VAT output `2100`, accrued `2200`, capital `3000`,
retained earnings `3100`, sales `4000`, sales returns `4100`, discount `4200`, other income `4900`,
COGS `5000`, purchase discounts `4950`, rent `5100`, salaries `5200`, utilities `5300`, transport `5400`,
office supplies `5500`, general expense `5900`. Two bank accounts are seeded: **Counter cash** (cash, main branch) and
**Main bank**.

### Posting rules

| Document | Debit | Credit |
|---|---|---|
| Sale | Cash/bank (tendered) · receivable (due) · COGS | Sales (net of discount) · VAT output · inventory |
| Sale return | Sales returns (net) · VAT output (reversed) · inventory (restocked) | Receivable (offset first) · cash/bank (refund) · COGS |
| Purchase (received) | Inventory (gross) · VAT input | Payable · purchase discounts (header discount) |
| Supplier payment | Payable | Cash / bank |
| Customer receipt | Cash / bank | Receivable |
| Purchase return | Payable | Inventory |
| Damage | General expense | Inventory |
| Stock count | Inventory (surplus) | Other income |
| Stock count | General expense (shortage) | Inventory |
| Expense | Chosen expense head | Chosen cash/bank account |
| Other income | Chosen cash/bank account | Chosen income head |
| Funds transfer | Destination account | Source account |
| Manual journal | Any debit legs | Any credit legs (must match) |
| Void | Mirror of the original | Mirror of the original |

Posting is attached with **deferrable constraint triggers** (`trg_*_accounting`) so a header row and its
items/payments commit together and the voucher sees the complete document. `post_journal()` refuses
anything that is not at least two lines, non-zero, and exactly balanced; `reverse_source()` builds the
mirror for voided documents.

### RPCs and guards

| Function | Who |
|---|---|
| `create_journal_entry(date, narration, lines)` | admin · manager · accountant |
| `create_expense(...)` / `create_income(...)` | admin · manager · accountant |
| `transfer_funds(from, to, amount, date, note)` | admin · manager · accountant |
| `void_journal_entry(entry)` | admin · manager — manual vouchers only, once, never a reversal |

`require_finance_role()` and `require_finance_manager()` follow the Phase 3/4 pattern: no JWT (database
console) and `service_role` pass, `anon` fails, `authenticated` is checked against `profiles.role`.
Journal documents are `SELECT`-only for the API roles; writes happen exclusively through the
`SECURITY DEFINER` functions. `PUBLIC`/`anon` lost `EXECUTE` and every insert/update/delete grant on the
finance tables and views.

### UI

| Route | Page |
|---|---|
| `/accounts` | Chart of accounts grouped by type with debit/credit totals and natural balances; admin can add/edit heads and retire them (system heads are locked) |
| `/accounts/journal` | Voucher register with expandable legs, source filter, running totals; multi-line manual voucher with live Dr/Cr balance check; reversal with a mirror entry |
| `/accounts/expenses` | Expense log and entry form (head, paying account, method, reference) |
| `/accounts/income` | Other-income log and entry form |
| `/accounts/banks` | Cash and bank cards with live balances, transfers between accounts, movement ledger, admin can add accounts |
| `/accounts/reports` | Trial balance · income statement · balance sheet · general ledger · receivable and payable ageing, with date presets |

Navigation: the Finance group is live (Chart of Accounts, Journal Vouchers, Expenses, Other Income,
Bank & Cash, Financial Reports). Managers gained the `accounts` module; posting rights are
admin/manager/accountant, reversal is admin/manager — mirrored in `src/lib/permissions.ts` (`finance`,
`finance_admin`).

---

## Workflows

**Post a manual voucher** — Accounts → Journal Vouchers → New voucher. Pick a date and narration, choose
accounts, type debits and credits; the footer shows Dr/Cr totals and the difference. Posting is refused
until the two sides match. Expand any voucher to see its legs.

**Reverse a manual voucher** — expand the row (or use Reverse). A mirror voucher dated today is posted
and the original is labelled *Reversed*; nothing is deleted.

**Record an expense** — Accounts → Expenses. Choose the expense head, the drawer or bank it was paid from,
the amount and method. The ledger posts Dr expense / Cr cash-or-bank immediately.

**Transfer funds** — Accounts → Bank & Cash → Transfer funds. One balanced voucher moves the amount
between two accounts (`source_type = transfer`).

**Read the statements** — Accounts → Financial Reports. Pick *This month / Last month / This quarter /
This year / All time* or type a range; switch tabs for trial balance, income statement, balance sheet,
general ledger (any account, with opening and closing balances) and ageing buckets (0–30, 31–60, 61–90,
90+).

---

## Verification

- **Cut-over catch-up**: every existing document was posted, then a single `opening` voucher took
  receivables, inventory and payables to their operational values against owner's capital.
- **Trial balance balances**: total debits = total credits = **505,890.85** across **37 vouchers / 160
  legs**, difference `0.00`.
- **Ledger ties to operations**: receivable `22,781.15` = `customer_balances`; payable `31,500.00` =
  `supplier_balances`; inventory `402,477.00` = `stock_on_hand.stock_value`.
- **Sale return bug caught and fixed**: returns were crediting sales returns *and* the refund, so a
  restocked return could never balance (debit 210.00 vs credit 700.00). The poster now debits sales
  returns (VAT split back out) and passes `SRT-0001`: Dr sales returns 233.33 + Dr VAT 11.67 +
  Dr inventory 210.00 = Cr cash 245.00 + Cr COGS 210.00.
- **Capital plug direction bug caught**: the first cut-over entry double-counted the balancing side
  (debit 829,340 vs credit 31,500); the rebuilt entry derives the capital leg from the actual totals and
  refuses to post unless both sides match.
- **Guards**: a cashier calling `create_expense` gets *"Your role cannot post to the ledger"*; a second
  reversal of the same voucher gets *"This voucher has already been reversed"*; reversing a reversal is
  refused; reversing a document-sourced voucher is refused.
- **Demo ledger**: cash `33,809.70`, bank `32,207.00` after a 60,000 capital introduction, five expenses
  (900.00) and two receipts (550.00). This month: revenue `6,984.62`, expenses `6,443.00`, net profit
  `541.62`; assets `491,274.85` = liabilities `31,813.23` + equity `458,920.00` + profit `541.62`.
- `npx tsc --noEmit` and `npm run build` green.

**Demo finance data:** 5 expenses (rent, salaries, utilities, transport, supplies), 2 other-income
receipts, 1 capital introduction, 2 bank accounts, 22 heads.

---

## Deliberately deferred

- Multi-currency and exchange revaluation.
- Account-level budgets and variance reporting.
- Recurring vouchers (standing journals) and depreciation schedules.
- Party-level statements and dunning (Phase 6 reporting).
- Bank feeds and reconciliation against imported statements.
- Cost centres / branch-level P&L splitting (the ledger is business-wide).
- Attachments on vouchers (bill scans, cheque images).
- Tax filing packs (VAT return, withholding) — Phase 6 exports.
