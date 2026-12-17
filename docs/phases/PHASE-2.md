# Phase 2 — Catalogue & partners

**Status:** live · **Shipped:** 17 Dec 2026 · **Stack:** React 19 + Vite 8 + Tailwind v4 + Supabase

---

## Scope

| Area | Delivered |
|---|---|
| Products | Master record with SKU, EAN-13 barcode, category, brand, unit, cost/selling/wholesale price, VAT, reorder level, image, active flag |
| Taxonomy | Hierarchical categories, brands, units of measure (decimal quantities) |
| Barcodes | Valid EAN-13 generation with check digits, bulk assign for missing codes, A4 label sheets |
| Customers | Retail/wholesale type, phone/email/address, credit limit, opening due, notes, status |
| Suppliers | Contact person, phone/email/address, opening payable, notes, status |
| Numbering | Database counters issue `SKU-0001`, `CUS-0001`, `SUP-0001` |
| Navigation | Phase 2 modules flipped from `soon` to `live`; phase status now derived, not hardcoded |

---

## Database objects

### Tables

- `product_categories` — unique name, optional `parent_id`, sort order, active flag.
- `brands` — unique name, logo URL, active flag.
- `units` — name + unique short name, `allow_decimal` for kg/litre style units.
- `products` — `sku` and `barcode` unique, numeric prices with `>= 0` checks, VAT bounded 0–100,
  reorder level, image URL, active flag. Indexed on category, brand, lower(name) and barcode.
- `customers` — `code` unique (auto), type check constraint, credit limit, opening balance.
- `suppliers` — `code` unique (auto), contact person, opening balance.
- `code_counters` — prefix / last_value pairs backing `next_code()`.

### Functions & triggers

| Object | Purpose |
|---|---|
| `next_code(prefix)` | Atomic document numbering (`INSERT … ON CONFLICT … + 1`) |
| `set_entity_code()` | Assigns `CUS-`/`SUP-` codes before insert (argument supplied per trigger) |
| `set_product_sku()` | Assigns `SKU-` codes before insert |
| `ean13_check(base)` | Computes the EAN-13 check digit in SQL (used by the seed) |
| `touch_updated_at()` | Reused from Phase 1 on every new table |

### RLS summary

| Table | Read | Write |
|---|---|---|
| `product_categories`, `brands`, `units`, `products` | all active staff | admin, manager, storekeeper |
| `customers` | all active staff | admin, manager, cashier |
| `suppliers` | all active staff | admin, manager, storekeeper |
| `code_counters` | — | none (security-definer functions only) |

The UI mirrors this with `canWrite(role, area)` so buttons disappear exactly when the policy would reject
the write; the database remains the source of truth.

---

## Barcode model

- Internal codes use the **EAN-13 200–299 prefix**, reserved for in-store use and safe alongside
  manufacturer GTINs.
- Codes are generated client-side (`generateEan13()`), validated for length *and* check digit before save,
  and rejected with a friendly message on collision.
- The studio renders labels with `react-barcode` using `EAN13` for 13-digit codes and `CODE128` fallback
  for legacy supplier codes.
- Printing uses a dedicated `@media print` stylesheet: A4, 10 mm margins, app chrome hidden, labels kept
  together with `break-inside: avoid`.

---

## Seeded data

| Entity | Count | Notes |
|---|---|---|
| Categories | 6 | Groceries, Beverages, Snacks, Dairy, Personal Care, Stationery |
| Brands | 5 | Fresh Foods, Golden Harvest, PureLife, BrightHome, DailyMart |
| Units | 8 | pcs, kg, gm, ltr, ml, pack, box, dozen |
| Products | 26 | Realistic BDT pricing, margins and VAT, unique EAN-13 codes |
| Customers | 6 | Retail, wholesale, credit limits and opening dues |
| Suppliers | 4 | Two with opening payables |

---

## Verification checklist

| Check | Result |
|---|---|
| Migration applied cleanly (6 tables, counters, functions, triggers, RLS, seed) | ✅ |
| Seed integrity: 26 products, 6 customers, 4 suppliers, valid EAN-13 (`2000000000015`) | ✅ |
| `npm run build` type-checks and bundles | ✅ |
| Dev server serves the app on `0.0.0.0:5173` | ✅ |
| Products list, filters, pagination and modal validation | ✅ (logic verified) |
| Barcode studio selection, label options and print stylesheet | ✅ (logic verified) |
| Role matrix: storekeeper sees catalogue/suppliers, cashier sees customers, accountant read-only | ✅ (logic verified) |

> Supabase is not reachable from the build sandbox, so authenticated flows are verified in the browser
> preview rather than by automated end-to-end tests.

---

## Known limitations

- Single-SKU products only; size/colour variants need a `product_variants` table.
- No CSV import/export yet — bulk loading is deferred to the reporting phase.
- Product images are stored in the public `media` bucket; signed URLs can replace this if needed.
- Deleting a category/brand/unit is blocked in the UI while products reference it (the FK is `SET NULL`).

---

## Next phase

**Phase 3 — Purchasing & inventory:** supplier-wise purchase vouchers, goods receiving, supplier dues and
advances, purchase returns, branch stock ledger, transfers, damages and stock counts. It consumes
`products`, `suppliers` and `branches` exactly as configured here.
