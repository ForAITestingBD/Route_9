---
name: aristo-Route
description: Project rules, conventions and guardrails for Aristo Route, Aristopharma Ltd's (APL) employee transport and live bus-tracking app (Next.js + Supabase + Leaflet PWA, offices include Head Office Aristo Tower). Use this skill whenever you write, change, review or debug anything in this repository — database migrations, RLS policies, Realtime/GPS tracking, ETA logic, admin/employee/driver screens, CSV import, seat allocation, trips and schedules, seeds, tests, CI or deployment — and whenever the user mentions Aristo Route, APL transport, shuttle or bus routes, stops, seats, trip tracking, driver app, or route-based location privacy, even if they don't name the project.
---

# Aristo Route — project instructions

Aristo Route lets APL staff see **their own** bus, stop, seat, ETA and live location, lets drivers share the vehicle's GPS during a trip, and lets admins manage fleets, routes, stops, schedules and seat allocation. The full specification is in `docs/AGENT_PROMPT.md`; this file is the short, always-on rulebook. When the two disagree, the spec wins unless official docs prove it outdated — then record the deviation in `docs/DECISIONS.md`.

## 1. The privacy invariants (never violate)

These exist because the product's whole value is employees trusting that nobody can watch a bus that isn't theirs, and drivers trusting that nobody watches them outside a trip.

1. **Access control lives in Postgres RLS**, never only in the UI. A hidden button is not a permission.
2. **An employee may see a trip's live data only if** they are a passenger/tracker/driver of that exact trip *and* the trip is `scheduled`, `in_progress` or `paused`. Admins see only trips in their office scope.
3. **Location enters the DB only through `report_location` / `report_location_batch`** (validated, `SECURITY DEFINER`, `search_path = ''`). No direct inserts/updates on `trip_live_state` or `trip_location_history` from any client role.
4. **Realtime is database-triggered** (`realtime.send` to private topic `trip:<trip_id>`). Clients have **no INSERT policy** on `realtime.messages`; they can only receive, and only where `can_receive_trip_topic` allows.
5. **Only the vehicle's location is collected**, from the driver/tracker device, during an active trip. Never collect passengers' locations.
6. **Service-role key is server-only** (`import "server-only"`, never `NEXT_PUBLIC_*`). Use the user-scoped client for normal CRUD so `auth.uid()`, RLS and audit logs work. Service role: `auth.admin.*` and background jobs only.
7. **Users can't change their own role, active flag, route or seat.** Enforce with column-level `GRANT UPDATE`, RLS `WITH CHECK`, and a trigger blocking role escalation (only `super_admin` creates admins).
8. **Never use `user_metadata` for authorization** (users can edit it). Roles come from `public.profiles.role`.
9. Don't rely on Next.js middleware/proxy alone for authz; server code calls `requireRole()` and RLS backs it up.
10. Return the **same error** for "trip doesn't exist" and "not yours" to avoid trip-ID probing.

## 2. Repo map

```text
app/[locale]/(auth) | admin | employee | driver | api
components/ ui, maps, tracking, dashboard, forms
lib/ supabase(browser,server,admin) auth permissions tracking eta routing validation brand.ts config.ts
supabase/ migrations  seed.sql(prod-safe)  seed.demo.sql(FAKE, dev only)  tests/(pgTAP)
scripts/ simulate-trip.ts  load-test.ts  backup.sh  keepalive.sh
e2e/  docs/  messages/(en.json, bn.json)
```

Domain chain: **Route** (stops + cached road geometry) → **Schedule** (weekdays, time, default vehicle/driver/tracker) → **Trip** (dated instance) → `trip_passengers` (snapshot of seat assignments). Seats are *standing allocations per schedule*, copied to the trip when generated.

## 3. Workflow for any change

1. Read the relevant spec section and existing code before writing.
2. **Schema change?** → new migration file (one concern, ordered). Enable RLS on any new table, add policies, indexes on FK and policy columns, audit trigger if it's admin-managed data. Regenerate types (`pnpm db:types`).
3. **Policy/function change?** → add or update a pgTAP test in `supabase/tests/`. A new access rule without a test is not done.
4. **UI change?** → add strings to **both** `messages/en.json` and `messages/bn.json`; check at 360 px width; add loading/empty/error/offline states.
5. **Server boundary?** → Zod-validate input, call `requireRole()`, return typed errors (never raw SQL errors).
6. Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm db:test` (plus `pnpm e2e` for flows). Fix before reporting done.
7. Update `docs/PROGRESS.md` / `docs/DECISIONS.md` when you made a non-obvious choice. Commit with conventional messages (`feat(rls): …`).

## 4. Database conventions

- `uuid` PKs, `created_at`/`updated_at`, soft delete via `is_active` for master data, snake_case, explicit `on delete`.
- Timestamps in UTC; display in `Asia/Dhaka`. `pg_cron` runs in UTC — convert.
- RLS helpers are `SECURITY DEFINER STABLE` with `set search_path = ''` and fully-qualified names; policies use `(select auth.uid())` so Postgres caches it.
- Every table in `public` has RLS enabled; `anon` has no grants and no policies. A CI meta-test fails the build otherwise.
- Integrity lives in the DB: seat ≤ capacity and not blocked; no duplicate active seat per schedule; pickup stop belongs to the route; one active assignment per employee per direction/date range; trip status transitions only via RPCs (`start_trip`, `pause_trip`, `resume_trip`, `end_trip`, `cancel_trip`).
- Employees read minimal data through `security_invoker` views or RPCs (e.g. `get_my_trip_card`), never raw `profiles`.

## 5. Tracking and Realtime rules

- Driver client: `watchPosition` (high accuracy), adaptive interval (moving 5–10 s, stationary 20–30 s), Screen Wake Lock, IndexedDB offline queue flushed via `report_location_batch`, consent screen, visible "Sharing location" banner, stop on End Trip.
- Consumers: fetch the last known state once, then subscribe to the private topic **only while the tracking screen is visible**; unsubscribe on hide/unmount; `supabase.realtime.setAuth()` before `subscribe()`; channel `config: { private: true }`.
- Keep `TRACKING_TRANSPORT=realtime|polling`; polling is the quota-safe fallback.
- `end_trip` deletes the `trip_live_state` row. Breadcrumbs (≥30 s apart) are admin-only and purged after the retention period (default 30 days).
- A PWA cannot guarantee background GPS. Don't promise it in UI copy; tell drivers to keep the screen on.

## 6. ETA rules

- Pure functions in `lib/eta`, unit-tested. Project the GPS point onto the cached route line, compute remaining distance along the route, sum remaining leg durations × traffic factor + stop dwell, correct by observed-speed ratio (clamped 0.4–2.0), smooth with an EMA, never move ETA backwards faster than real time.
- Off-route (> ~150 m) or straight-line geometry ⇒ confidence **low**, say so in the UI.
- **Never** use `distance ÷ constant speed`. Always show planned time and live ETA side by side.

## 7. Frontend conventions

- Next.js App Router, TypeScript strict, Tailwind + shadcn/ui, TanStack Query, React Hook Form + Zod, `next-intl` (en, bn).
- Leaflet only via `dynamic(() => import(...), { ssr: false })`; tile URL and attribution from env; **always show attribution**; keep `Referrer-Policy: strict-origin-when-cross-origin` (OSM tiles require a Referer).
- Never call Nominatim for autocomplete or bulk geocoding. Routing goes through the `RoutingProvider` interface and results are cached on save.
- Mobile-first, tap targets ≥ 48 px, `aria-live="polite"` for ETA updates, color never the only signal, Bengali-capable font.
- Branding: neutral placeholder palette + text wordmark. **Do not invent APL logos, colors, coordinates, phone numbers or addresses**; mark gaps `TODO(APL): …`.

## 8. Free-tier guardrails

Target $0 for the pilot, but know the traps (verify current limits before relying on them):

- Supabase Free: ~200 concurrent Realtime connections, ~100 msgs/s, ~2 M Realtime msgs/month, 500 MB DB, 5 GB egress, **pauses after a week idle** (Eid!), **no automatic backups** → keep-alive workflow + nightly `pg_dump`.
- Message budgeting: 10 s updates × 90 min × ~30 listeners adds up fast. Publish only when moved ≥ 20 m or ≥ 15 s; subscribe only while the map is visible.
- **Vercel Hobby is non-commercial only** — don't deploy the company app there. Default hosting: company server with Docker + Caddy (HTTPS is required for geolocation).
- Public OSM tiles and the public OSRM demo are for pilot/dev. Keep providers swappable by env.
- Don't add a paid dependency without noting it in `docs/DECISIONS.md`.

## 9. Testing expectations

- **pgTAP RLS suite** with fixtures: super admin, in-scope admin, out-of-scope admin, drivers A/B, tracker A, employees A1/A2/B1, unassigned employee, anon. Cover: cross-route denial, role/seat self-edit denial, `report_location` authz (driver, tracker, revoked tracker, wrong trip, wrong status, bad coords), realtime topic authz, post-trip access removal, seat/capacity constraints, RLS-enabled meta-test.
- Vitest for ETA, seat validation, CSV parsing, time helpers, offline queue.
- Playwright with mocked geolocation for the end-to-end trip flow.
- `pnpm simulate` replays a route as a driver (speed, noise, dropouts) — use it instead of guessing how tracking behaves.

## 10. Things to never do

- Never put the service-role key, JWT secrets or real credentials in the repo, logs, client code or screenshots.
- Never log coordinates, passwords (including temporary ones) or tokens.
- Never add a client-writable path to location data or `realtime.messages`.
- Never weaken or disable RLS "temporarily" — write a test-friendly fixture instead.
- Never hard-code office names (other than the seeded Head Office), timezone, tile URLs, or the app name; use config.
- Never ship demo/fake data in `seed.sql` (use `seed.demo.sql`).
- Never claim legal compliance; flag the privacy notice and retention period for APL HR/Legal review.

## 11. Definition of done

A change is done when: tests (incl. RLS tests for any access rule) pass; types regenerated; both languages updated; works at 360 px; no secrets or PII in logs; docs updated; and you can state what a *different* user (another route's employee, an out-of-scope admin, an unauthenticated visitor) can and cannot do with it.

## 12. When to ask the human

Only when blocked on something with no safe default: real office coordinates, official brand assets, the production hosting choice, or consent/privacy legal text. Otherwise use the defaults in `docs/AGENT_PROMPT.md` §18, proceed, and flag the assumption.
