# Deploying Nexus POS

The app is a static Vite build (React Router, `BrowserRouter`). Two things must line up on the host:
the **build output** must be served from `dist`, and every unknown path must return `index.html` so the
router can take over. If the second part is missing you get a host-level 404 like:

```
This page doesn't exist
404 NOT_FOUND
bom1::…
```

That is **not** an app error — `/dashboard`, `/pos` or `/sales` refreshed directly never reached React,
because the host looked for a file with that name. `vercel.json` in the repo root now fixes it.

---

## Vercel (current setup)

Project settings → General:

| Setting | Value |
|---|---|
| Framework preset | Vite (or “Other”) |
| Root directory | repository root |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | `npm install` |
| Production branch | `main` |
| Node version | 20.x or newer |

The repo ships `vercel.json`:

- rewrites every non-asset path to `/index.html` (SPA deep links, refresh, direct URLs)
- keeps `index.html` revalidated and hashed `/assets/*` immutable, so a new deploy is picked up
  immediately instead of serving yesterday's bundle from cache
- adds `X-Content-Type-Options` and `Referrer-Policy`

Netlify works too: `public/_redirects` contains `/* /index.html 200`.

### Environment variables

`.env` is committed with the two **public** Supabase values, so a plain Vercel import builds without
extra configuration. If you prefer dashboard-managed settings, add these to Project → Settings →
Environment Variables (Production + Preview) — they must keep the `VITE_` prefix because Vite inlines
them at build time:

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_…
```

Changing them requires a **new deployment**; environment variables are baked into the bundle.

### Supabase Auth URLs

In Supabase → Authentication → URL Configuration set:

- **Site URL** — the production URL, e.g. `https://your-app.vercel.app`
- **Redirect URLs** — add `https://your-app.vercel.app/**`, the Vercel preview pattern
  `https://*-<team>.vercel.app/**`, and `http://localhost:5173/**` for local work

Password-reset and invite links point at the Site URL, so leaving it on `localhost` sends real users
to a dead localhost page even though sign-in itself still works.

### Deploying / forcing a refresh

1. Merge to `main` (or press **Redeploy** in Vercel).
2. Open the deployment and confirm its commit matches the latest `main` commit — this is the fastest
   way to tell whether the UI you are looking at is actually the new build.
3. Hard-refresh once (`Ctrl/Cmd + Shift + R`). The previous visit may still hold the old `index.html`.

Use **Redeploy → uncheck “Use existing build cache”** if a deploy looks stale after changing
dependencies or `vercel.json`.

### Post-deploy smoke test

| Check | Expected |
|---|---|
| `/` | redirects to `/login` (signed out) or `/dashboard` |
| `/login` refreshed directly | login form, not a host 404 |
| `/dashboard` refreshed directly | dashboard with Phase 4 cards |
| Sidebar footer | “Phase 4 live · Sales & POS terminal. Accounts & finance lands next.” |
| `/pos` | product grid + cart, stock badges |
| Sign in with a demo account | no “Account not active” error |

Anything still showing the old design almost always means the deployment is not the merged commit or
the browser served a cached `index.html` — check the commit hash first, then hard-refresh.

---

## Local

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production bundle in dist/
npm run preview    # serve dist exactly as a static host would (no SPA rewrite)
```

`npm run preview` does **not** apply `vercel.json`, so deep links 404 there. That is expected; the
deployed host handles the rewrite.
