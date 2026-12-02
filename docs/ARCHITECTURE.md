# Architecture

## 1. Stack

| Layer | Technology |
|---|---|
| Web | Next.js 16 App Router, React 19, TypeScript strict |
| UI | Tailwind CSS v4, shadcn-style vendored primitives, lucide-react, sonner |
| State/data | TanStack Query (live polling), React Hook Form + Zod (forms/actions) |
| Backend | Supabase Postgres, Auth, Realtime private Broadcast, RLS, pg_cron |
| Maps | Leaflet + react-leaflet, client-only |
| Geo | `@turf/nearest-point-on-line`, `@turf/length` |
| Routing | `RoutingProvider` → OSRM adapter, cached on save |
| i18n | next-intl, `en` + `bn`, `Asia/Dhaka` |
| Tests | Vitest, pgTAP, Playwright |
| Deploy | Docker standalone + Caddy; GitHub Actions CI/backup/keep-alive |

## 2. Folder map

```text
app/
  [locale]/
    (auth)/login, change-password
    admin/…            dashboard, offices, vehicles, employees, routes, schedules,
                       allocations, trips, tracking, reports, audit, settings
    employee/…         dashboard, tracking/[tripId], my-route, profile
    driver/…           dashboard, active-trip/[tripId], history
  api/health/route.ts
  api/admin/employees/import/route.ts
components/
  ui/                  button, card, input, label, badge, alert, table, skeleton
  layout/              app shell, nav, language switcher, sign-out
  maps/                map-view (dynamic), leaflet-map
  tracking/            driver panel, employee live map, live badge
  dashboard/           stat cards, tables
  forms/               submit button, form message
hooks/                 use-trip-live, use-driver-tracking
lib/
  supabase/            client, server, admin (server-only), env, middleware
  auth/                session, requireRole, login helpers
  permissions/         role helpers / home path
  tracking/            watcher, queue, throttle
  eta/                 project, estimate, confidence
  routing/             provider interface, osrm, straight-line
  validation/          zod schemas
  brand.ts, config.ts, utils.ts, format.ts
messages/              en.json, bn.json
supabase/
  migrations/          ordered SQL, one concern per file
  seed.sql             production-safe (HO + settings)
  seed.demo.sql        fake demo data, dev only
  tests/               pgTAP RLS suite
scripts/               simulate-trip.ts, load-test.ts, backup.sh, keepalive.sh
e2e/                   Playwright specs
docs/                  this folder
public/                manifest, sw.js, icons (placeholders)
types/                 database.ts, domain.ts
```

## 3. Request lifecycle

### Authenticated page

1. `proxy.ts` refreshes the Supabase session (`getClaims()`), copies refreshed cookies to the
   response, applies next-intl locale routing, and does a coarse redirect for protected prefixes.
2. The page/layout calls `requireSession()` or `requireRole()`; this re-verifies the JWT and loads
   the profile through the user-scoped client. **Proxy is never the only check.**
3. If `must_change_password`, redirect to `/[locale]/change-password`.
4. Data is fetched with the user-scoped client → RLS applies.

### Server action / route handler

- `requireRole([...])`.
- Zod parse `FormData`/JSON.
- User-scoped client for normal writes (audit actor = `auth.uid()`).
- Service-role client only for `auth.admin.*`, with explicit app-layer authorization and a
  compensating delete if a follow-up profile insert fails.

### Live tracking

```
watchPosition → throttle → rpc report_location
                              │ validate identity/status/coords/order
                              ├─ upsert trip_live_state (one row)
                              ├─ breadcrumb if ≥30 s
                              └─ trigger → realtime.send(private topic)
                                            ↓
employee/admin channel  ← RLS can_receive_trip_topic
```

Consumers fetch a snapshot (`trip_live_state`) first, then subscribe only while visible.
`TRACKING_TRANSPORT=polling` or socket failure → 12 s polling. Admin all-trips map polls 10 s.

## 4. Auth

- Admin creates `auth.users` with internal email
  `<normalised employee code>@EMPLOYEE_LOGIN_EMAIL_DOMAIN` and a random temporary password.
- Profile row is inserted through the user-scoped client (RLS/trigger/audit see the admin).
- Login form accepts Employee ID + password, maps to email, calls `signInWithPassword`.
- `profiles.must_change_password` forces a password change; completion is cleared by RPC.
- Role comes only from `public.profiles.role` (never `user_metadata`).

## 5. Database modules

Migrations (order matters):

1. `0001_extensions_enums.sql` — extensions, enums.
2. `0002_core_tables.sql` — all tables, constraints, indexes.
3. `0003_functions.sql` — helpers, seat/trip validation, audit, `can_view_*`.
4. `0004_rls.sql` — grants, RLS enable, policies (no `realtime.messages` ALTER).
5. `0005_location.sql` — `report_location(_batch)`, broadcast triggers.
6. `0006_trips.sql` — generate/lifecycle/stop/tracker RPCs, notifications.
7. `0007_realtime.sql` — topic policy.
8. `0008_jobs.sql` — purge, close stale, cron schedule (guarded).
9. `0009_seed_settings.sql` — default settings (idempotent).
10. `0010_reports.sql` — read-only report/admin RPCs.
11. `0011_password.sql` — `mark_password_changed`, consent, admin role RPC guard.

`seed.sql` adds the HO office + settings, no fake data.
`seed.demo.sql` adds 3 vehicles/routes/20 fake employees for local testing only.

## 6. ETA module

`lib/eta/estimate.ts` exports pure functions:

- `projectOnRoute(point, line)` → snapped point, progress (m), off-route (m).
- `estimateEta(input)` → `{ eta, remainingMeters, confidence, delayMinutes, source }`.
- `smoothRatio(previous, observed)` and `clampRatio`.
- `etaConfidence(...)` based on GPS age/accuracy/off-route/geometry source.

Inputs: live fix, route line, ordered stops with cumulative leg distance/duration, target stop,
planned arrival, traffic factor, observed speed, previous ETA. Output never moves backwards by more
than elapsed time. Unit tests cover projection, off-route fallback, ratio clamp, smoothing,
confidence and monotonicity.

## 7. PWA

- `public/manifest.webmanifest` + placeholder SVG/PNG icons (`TODO(APL)`).
- Hand-written `public/sw.js`: precache app shell/login/offline page; network-first navigation with
  offline fallback; never cache `/api/*`, Supabase requests, or map tiles.
- Registered by a small client component; update on `controllerchange` prompt.
- Driver screen uses Screen Wake Lock; copy explicitly says background GPS is not guaranteed.

## 8. Configuration

- Env (`lib/config.ts`): app name, timezone, tracking intervals, transport mode, tile URL,
  attribution, OSRM base URL, email domain.
- DB (`app_settings`): working days, delay threshold, traffic factor, retention, intervals.
- Brand (`lib/brand.ts`): name, Bangla name, tagline, placeholder palette, logo slot.
  `TODO(APL)` for official assets and coordinates.
