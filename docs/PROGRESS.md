# Aristo Route — Progress & Todo Tracker

> **This is the canonical todo list.** Update it whenever work is completed, deferred, or a decision changes.
> Future agents: read this file first, then `docs/PLAN.md`, `docs/DECISIONS.md` and `docs/SECURITY.md`.
>
> Legend: `[x]` done · `[~]` partial / needs follow-up · `[ ]` not started · `[!]` blocked (reason stated)

**Last updated:** 2026-12-02
**Current phase:** Phase 6 complete for the core flow; Phase 7 partial; Phase 8 docs/deploy scaffold in place. See limitations below.

---

## Phase 0 — Plan & scaffold

- [x] Verify official docs (Next.js 16 proxy, `@supabase/ssr`, API key naming, Realtime Authorization, Broadcast-from-DB, next-intl, Leaflet SSR)
- [x] Record decisions and doc deviations in `docs/DECISIONS.md`
- [x] Write `docs/PLAN.md` (architecture, ERD, phases, risks)
- [x] Initialise git repository, `.gitignore`, `.editorconfig`, `.env.example`
- [x] Next.js 16 App Router + TypeScript strict + Tailwind CSS v4 scaffold
- [x] Brand tokens (`lib/brand.ts`, CSS variables) — placeholder palette + text wordmark, `TODO(APL)`
- [x] i18n (`next-intl`, `en` + `bn`), locale-prefixed routes, language switcher
- [x] PWA shell (manifest, hand-written service worker, offline fallback) — icons are placeholders
- [x] UI primitives (button, card, input, label, badge, alert, table, skeleton)
- [x] CI workflow (lint, typecheck, unit tests, build) + separate RLS job
- [x] Keep-alive + nightly backup workflows (placeholders for secrets)

## Phase 1 — Auth, roles, RLS foundation

- [x] Enums, profiles, `admin_office_scopes`, helper functions
- [x] RLS enabled on every `public` table (meta-test included)
- [x] Employee-ID login mapped to internal email; no outbound email dependency
- [x] Forced password change on first login
- [x] Role-based redirects + `requireSession` / `requireRole` server helpers
- [x] Supabase SSR clients (browser, server, admin server-only)
- [x] Next.js 16 `proxy.ts` session refresh + coarse route gate
- [x] Audit trigger on admin-managed tables
- [x] Role escalation / self-edit protection trigger
- [x] Realtime private-topic authorization (`can_receive_trip_topic`) + pgTAP test
- [ ] Live spike against a hosted Supabase project (requires project credentials) — documented in `docs/OPERATIONS.md`

## Phase 2 — Master data

- [x] Offices CRUD (map coordinates optional; seeded only Head Office “Aristo Tower”)
- [x] Vehicles CRUD (capacity, blocked seats, drag-and-drop seat-layout builder)
- [x] Employees list + single create + reset password + activate/deactivate
- [x] CSV import with dry-run preview, per-row errors, idempotent by `employee_code`, one-time credentials CSV
- [x] Drivers (license info managed on profile/driver record)
- [x] Visual seat-layout editor (drag/swap seats, rows/columns/aisle, renumber/reset; allocation renders it)
- [!] Excel (.xlsx) import — CSV only; `.xlsx` users must export to CSV (no extra dependency)

## Phase 3 — Routes, schedules, seats

- [x] Routes CRUD, stops (lat/lng, sequence, offset, dwell), map preview
- [x] `RoutingProvider` + OSRM adapter, cached geometry + per-leg distance/duration, straight-line fallback
- [x] “Clone as reverse route” action
- [x] Schedules CRUD (weekdays ISO 1–7, departure time, vehicle/driver/tracker, validity)
- [x] Holidays CRUD
- [x] Standing seat allocations + DB integrity rules (capacity, blocked seats, duplicate seat, wrong-route stop)
- [ ] Drag-and-drop stop reordering (currently numeric sequence editing)
- [ ] Bulk allocation grid (single assign + unassigned list implemented)

## Phase 4 — Trips

- [x] `generate_trips(from,to)` idempotent, weekday + holiday aware, Asia/Dhaka times, snapshots passengers + trackers
- [x] Lifecycle RPCs `start_trip`, `pause_trip`, `resume_trip`, `end_trip`, `cancel_trip`
- [x] Stop progress RPC (`set_trip_stop_status`)
- [x] Vehicle/driver substitution guard (capacity/blocked-seat conflict list)
- [x] Tracker grant/revoke (admin UI on trip page)
- [x] Passenger notifications on start/cancel/end (in-app)
- [x] `pg_cron` jobs guarded (generate next 3 days, purge locations, close stale trips)
- [ ] Skip-stop UI (RPC supports `skipped`; dedicated button deferred)

## Phase 5 — Driver app + tracking pipeline

- [x] Driver dashboard + consent screen (en/bn)
- [x] Start/pause/resume/end with confirmation, visible sharing banner
- [x] High-accuracy `watchPosition`, adaptive interval, accuracy filter, weak-GPS state
- [x] Screen Wake Lock + re-acquire on visibility change
- [x] IndexedDB offline queue, capped at 500, ordered flush via `report_location_batch`
- [x] `report_location` / `report_location_batch` (single validated write path)
- [x] DB-triggered private Broadcast (`trip:<id>`, events `location`, `status`)
- [x] Simulator (`pnpm simulate`) — signs in as driver and replays route geometry
- [x] Tracker support (employee with active `trip_trackers` row)
- [ ] Native Android background tracker (Phase 9, explicitly deferred — PWA cannot guarantee background GPS)

## Phase 6 — Employee app + live map + ETA

- [x] Employee dashboard (next trip card, today’s trips, notices placeholder)
- [x] Live tracking screen: route line, numbered stops, highlighted my stop, bus marker with heading
- [x] Live ETA with confidence, planned vs live time, last-updated, signal-lost, delayed status
- [x] Realtime subscription only while visible + polling fallback (`TRACKING_TRANSPORT`)
- [x] Cross-route denial in RLS, RPCs, UI and realtime topic
- [x] My route + profile (language, phone, change password, privacy notice)
- [x] Works at 360 px (manual review; responsive classes throughout)
- [ ] In-app notification bell / unread badge (table + triggers exist; list UI deferred)

## Phase 7 — Admin monitoring & reports

- [x] Live map of active trips (scope-filtered, polling every 10 s, click panel)
- [x] Dashboard counts + alerts (delayed trips, GPS lost, unassigned employees, overcapacity)
- [x] Reports: trip history, seat utilisation, on-time summary, CSV export
- [x] Audit log viewer (scoped)
- [x] Settings viewer/editor (thresholds, retention, intervals)
- [ ] History replay animation for completed trips (data exists; player deferred)
- [ ] Usage/quota panel (estimate helper exists in `lib/config.ts`, UI deferred)

## Phase 8 — Hardening & release

- [x] RLS pgTAP suite covering the Section 15 matrix
- [x] Unit tests for ETA, seat validation, CSV parsing, time helpers, offline queue behaviour
- [x] Security headers (CSP, HSTS, nosniff, referrer policy, permissions policy)
- [x] `docs/SECURITY.md` threat model + RLS matrix
- [x] `docs/OPERATIONS.md` hosting, backups, keep-alive, restore, quotas
- [x] Dockerfile (standalone), docker-compose, Caddyfile, README
- [x] User guides (admin, driver, employee)
- [x] Playwright e2e — public smoke verified in dev and production builds (desktop + Pixel 7). Authenticated employee/driver/admin flows and the all-pages render audit pass against the seeded hosted dev project (12 desktop + 8 mobile).
- [ ] Lighthouse/PWA audit on real hardware (cannot run in this environment)
- [ ] Legal/privacy text review by APL HR/Legal — `TODO(APL)`
- [ ] Hosted load test (`pnpm loadtest` requires project credentials + real user tokens)

## Phase 9 — Optional (not started)

- [ ] Web Push notifications
- [ ] Native Android background tracker (Expo/Capacitor)
- [ ] Self-hosted OSRM + vector tiles
- [ ] Historical per-leg ETA learning

---

## Known limitations / flags for APL

1. **Supabase credentials required** to run anything data-backed. `.env.local` (gitignored) holds the hosted dev project's publishable key and ops-only session-pooler URL; `.env.example` documents the variable names (new publishable/secret keys and legacy names are both supported).
2. **No local Supabase CLI/Docker in the build environment** — migrations/pgTAP were authored and statically reviewed, but `pnpm db:test` must be run by CI or a machine with Docker before go-live.
3. **Public OSM tiles + OSRM demo** are pilot-only; swap via env. Attribution is always rendered.
4. **Background GPS** is not guaranteed by any PWA; the driver UI explicitly says to keep the screen on. Phase 9 offers a native tracker.
5. **ETA has no live traffic feed**; it uses cached routing + observed-speed correction and says so.
6. **Service worker** is hand-written to avoid Serwist/Next 16 compatibility risk; caches app shell + last visited map shell, never API responses containing personal data.
7. **Brand assets, office coordinates, legal text** are placeholders (`TODO(APL)`).
8. **Realtime access is cached at channel join / token refresh** (official Supabase behaviour). Ending a trip triggers a status event and clients unsubscribe; a rogue client may retain receive access until token refresh. Mitigation: short JWT lifetime (Supabase default 1 h), client unsubscribes, and `end_trip` deletes live state so no further location is published. Documented in `docs/SECURITY.md`.
9. **Employee login email domain** must be set and stable (`EMPLOYEE_LOGIN_EMAIL_DOMAIN`). Changing it after accounts exist breaks login.
10. **Hand-written database types** (`types/database.ts`) mirror the migrations; regenerate with `pnpm db:types` once a project is linked to eliminate drift.

---

## Change log

| Date       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-01 | Phase 0–6 core implemented; Phase 7 partial; docs, RLS suite, CI, Docker scaffold added.                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-01 | Added README + admin/driver/employee guides (previously marked done but absent). Fixed localized 404 hydration + status (catch-all route, per-area loading boundaries). Installed Playwright Chromium and verified the public smoke suite in dev and production on desktop + mobile (16/16).                                                                                                                                                                   |
| 2026-12-01 | Added `docs/TUTORIAL.md` (all app/API/Supabase endpoints, demo accounts, local/hosted setup, end-to-end test flow) and documented `SUPABASE_DB_URL` as an ops-only env var.                                                                                                                                                                                                                                                                                    |
| 2026-12-01 | Added a dev-only demo account picker to the login screen; hardened `seed.demo.sql` (refuses non-demo users, creates auth identities); updated `supabase/config.toml` for Supabase CLI 3.4 (`[local_smtp]`, email provider); fixed empty new-style Supabase keys shadowing legacy keys (with unit tests).                                                                                                                                                       |
| 2026-12-01 | Pushed all 11 migrations and both seeds to the hosted dev project (session pooler), verified all 7 demo logins at the Auth API, fixed missing `common.viewDetails` and `driver.tripNotStarted` translations, and passed the full audit: typecheck, 0 lint errors, 31 unit tests, production build, 20 Playwright tests (12 desktop incl. signed-in roles + 8 mobile) and a 24-page signed-in render sweep with no console errors.                              |
| 2026-12-02 | Fixed `useVehicleSharing` re-render loop (inline `intervals` object in the geolocation effect deps; thresholds now read from a ref) and a hydration mismatch (`navigator.onLine` was read during render; online status now syncs after mount). Verified on an in-progress driver trip with 0 console errors; 20/20 Playwright, 31 unit tests, typecheck, lint and build pass.                                                                                  |
| 2026-12-02 | Fixed the Leaflet crash on the driver trip page: `Recenter` called `useMap()` while rendered outside `<MapContainer>`. It now lives inside the map, blocks click/drag propagation, and sits above map panes. Verified with geolocation emulation on an in-progress trip: map, bus marker and “Center on bus” button render and click with no console errors. Marked the 12-page admin e2e test `slow()` so cold dev compilation cannot exhaust its 30s budget. |
| 2026-12-02 | Added a per-vehicle drag-and-drop **seat builder** backed by the existing `vehicles.seat_layout` JSON: versioned schema, move/swap, row/column/aisle resizing, renumber, reset to default 2+2, and server-side validation against the vehicle capacity. The allocation seat map now renders the saved plan position-wise and falls back to the original 4/6-column grid when no valid plan exists. Added unit tests and an admin Playwright drag/swap test.    |
| 2026-12-02 | Changed **Apply grid** to re-flow seats in reading order instead of rejecting a smaller grid: extra positions stay empty and rows grow automatically when the chosen columns cannot fit every seat. Vehicle capacity changes now clear the saved plan and revalidate the builder route so the builder cannot keep a stale seat count.                                                                                                                          |
