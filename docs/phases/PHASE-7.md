# Phase 7 — Public website, messaging & backups

**Status:** ✅ Live · migrations `phase7_website_schema_v2`, `phase7_public_views_v2`, `phase7_notifications`,
`phase7_notification_rpcs`, `phase7_reminder_dedupe`, `phase7_reminder_dedupe_v2`, `phase7_seed_content`,
`phase7_export_schedules`.

The shop now has a public face and an outbox. Customers can read the noticeboard, see what is coming up,
browse photos, meet the team and send a message without signing in; staff publish all of it from the same
app they sell with. Payment reminders and low stock alerts are written from live balances, and the business
can take a complete off-site copy of its data whenever it likes.

---

## What shipped

### Database

| Table | Purpose |
|---|---|
| `notices` | Noticeboard posts: category, summary, body, cover image, pinned, published, expiry date |
| `events` | Market days and workshops with venue, start/end and publishing switch |
| `gallery_albums` / `gallery_photos` | Albums with covers, ordering and per-photo publishing |
| `website_team` | Public team cards, optionally linked to a staff profile |
| `contact_messages` | Contact form submissions with status (`new / read / replied / archived`) and handler |
| `notification_templates` | Editable wording for due reminders, receipts and low stock alerts |
| `notification_queue` | The outbox: channel, recipient, rendered body, status, sent timestamp |
| `export_schedules` | Routine backup reminders: dataset, frequency, format, last run and row count |

Every table carries RLS: public content is world-readable, writes are admin/manager, contact messages are
admin/manager only, and the notification outbox is readable by admin/manager alone. `anon` has **no**
privileges on the base tables.

**Public views** (`security definer`, granted to `anon` + `authenticated`) are the only public surface:

| View | Exposes |
|---|---|
| `public_site_profile` | Business name, logo, currency, address, phone, email, website |
| `public_notices` | Published, unexpired notices |
| `public_events` | Published events |
| `public_gallery_albums` / `public_gallery_photos` | Published albums and their photos, with counts |
| `public_team` | Published team cards (name, role, bio, photo) |
| `public_products` | Active products with price and image — the shop window |

Verified boundary: as `anon`, `select count(*) from public.notices` is refused while
`select count(*) from public.public_notices` succeeds.

**Server-side helpers**

- `set_site_slug()` — slugifies titles and de-duplicates (`…-2`, `…-3`), so URLs are readable and stable.
- `submit_contact_message(name, email, phone, subject, message)` — validates, rejects floods (max three in
  ten minutes per email/phone) and inserts as `security definer`; the only write an anonymous visitor can make.
- `queue_due_reminders(channel)` — one reminder per customer with a balance **and** a phone/email on file,
  with the amount and shop name already rendered. Anyone reminded in the last 24 hours is skipped, so
  pressing Prepare twice does not spam the customer.
- `queue_low_stock_alerts(channel)` — one email listing products at or below reorder level.
- `mark_notification(id, status, error)` — updates the outbox after a message is sent by hand.
- `render_template(body, vars)` — fills `{{name}}`, `{{amount}}`, `{{symbol}}`, `{{business}}`, `{{date}}`,
  `{{count}}`, `{{items}}`.

### UI

| Route | Page |
|---|---|
| `/site` | Public home: hero, latest notice/next event banner, notices, events, gallery strip, team, contact band |
| `/site/notices`, `/site/notices/:slug` | Noticeboard with category filters and search, and the full notice |
| `/site/events`, `/site/events/:slug` | Upcoming and past events, with time range and venue |
| `/site/gallery`, `/site/gallery/:slug` | Albums with photo counts, then the album grid |
| `/site/team` | Team cards with photo or initials |
| `/site/contact` | Contact form (name, email, phone, subject, message) with success state |
| `/website` | Content studio: noticeboard, events, gallery and team tabs with publish toggles |
| `/website/messages` | Contact inbox with status counts, filters, search and reply-by-email |
| `/website/notifications` | Due reminders, stock alert, template editor and the outbox |
| `/backup` | Full snapshots, per-dataset snapshots, CSV export, schedules and website restore |

The public site is a separate shell (its own header, footer, mobile menu) served from the same app, so it
deploys with the existing Vercel SPA rewrite. The staff shell links to it from the sidebar, the dashboard
card and the sign-in page. Every page on the site is responsive and reads the public views directly, so a
notice published at the counter is visible on a phone in seconds.

---

## Workflows

**Publish a notice** — Website content → Noticeboard → New notice → headline, type, summary, body, cover
image (upload or link), publish switch. Pinned notices sit at the top; an expiry date hides it automatically.

**Announce an event** — Events tab → New event → date, time, venue, details. It appears under "coming up" on
the site and drops into "past events" afterwards.

**Refresh the gallery** — Gallery tab → pick or create an album → upload several photos at once (2 MB each)
or paste links, add captions, hide individual photos.

**Answer a customer** — Contact inbox → open the message (it flips to *read*) → reply by email or call →
mark answered or archive.

**Chase dues** — Notifications → pick SMS or email → Prepare. The outbox fills with one message per customer,
already addressed and filled in. Copy each into your phone or mail app, then mark it sent.

**Monthly backup** — Backup & exports → Full snapshot (downloads JSON), or keep the schedules list honest by
pressing Run on anything marked "Due now".

---

## Verification

- **Seeded content**: 4 notices (all published, one pinned offer), 3 events, 2 albums with 5 photos,
  3 team profiles, 26 public products and 3 message templates — all visible through the public views.
- **Anonymous read boundary**: `anon` reads every `public_*` view and **no** base table.
- **Write boundary**: a manager insert into `notices` succeeded (`probe-notice-from-manager`); a cashier
  insert raised `42501` (row-level security). `export_schedules` is visible to admin (2 rows) and hidden
  from a cashier (0 rows).
- **Contact form**: `submit_contact_message` returned a message id when called as `anon`.
- **Messaging**: `queue_due_reminders('sms')` queued **3** reminders and `queue_low_stock_alerts('email')`
  queued **1** summary; a second Prepare returned **0** because all three customers had been reminded; a rendered body read *"Dear Karim Store, your outstanding balance with Nexus Retail
  is ৳ 1500.00. Please settle it at your convenience."* `mark_notification(..., 'sent')` stamped the row.
  (All messaging probes ran inside a rolled-back transaction, so the outbox starts empty.)
- **Slugs**: title `Winter pantry offer — 10% off staples` produced
  `winter-pantry-offer-10-off-staples`; a repeat title would become `…-2`.
- `npm run build` green; `/site`, `/site/notices`, `/site/events`, `/site/gallery`, `/site/team`,
  `/site/contact`, `/website`, `/website/messages`, `/website/notifications` and `/backup` all serve 200.

---

## Deliberately deferred

- **SMS / email gateway.** No provider is wired, so the outbox is "prepare, copy, mark sent". The queue,
  templates and statuses are already in place, so adding a provider means one edge function plus a webhook.
- **Automatic sending from a schedule.** Schedules remind and download in one click; a real cron needs a
  server process.
- **Restore beyond website content.** Operational and financial tables would need a DBA-run import; the app
  only restores notices, events, albums, photos and team profiles from a snapshot, with a preview first.
- **Scheduled report delivery (email/PDF)** and a saved report builder.
- **WordPress publishing bridge.** The site is served by this app; mirroring content into an external
  WordPress install was not part of the delivered scope.
- Newsletter signup, comments, multi-language content and per-branch websites.
