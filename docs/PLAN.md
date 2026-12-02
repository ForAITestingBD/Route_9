# Aristo Route — Plan

**Aristopharma Ltd. (APL) employee transport & live bus tracking**
Tagline: *“Your ride, on track.”* · Bangla: **অ্যারিস্টো পথিক**

> Status: living document. The canonical todo list is `docs/PROGRESS.md`; non-obvious choices are in
> `docs/DECISIONS.md`; the privacy model is in `docs/SECURITY.md`.

## 1. Goal & core promise

Employees see **only their own** trip: route, stop, seat, planned time, live bus position and ETA.
Drivers/trackers share the **vehicle’s** GPS only while a trip is active. Admins manage master data
and monitor trips in their office scope. No passenger location is ever collected.

The promise is enforced in Postgres (RLS + validated RPCs + DB-triggered private Realtime), not in
the UI.

## 2. System context

```mermaid
flowchart LR
  E[Employee PWA] -- "RLS SELECT (own trip only)" --> DB[(Supabase Postgres)]
  A[Admin PWA] -- "RLS SELECT/CRUD (office scope)" --> DB
  D[Driver/Tracker PWA] -- "RPC report_location(_batch)" --> DB
  DB -- "trigger realtime.send()" --> RT[Supabase Realtime private topic trip:id]
  RT -- "RLS can_receive_trip_topic" --> E
  RT --> A
  R[RoutingProvider / OSRM] -- "geometry + leg durations (on save)" --> DB
  CRON[pg_cron: generate / purge / close stale] --> DB
```

Trust boundaries:

- Browser is untrusted. Every browser data path is `authenticated` + RLS.
- The service-role/secret key exists only in server code (`lib/supabase/admin.ts`, `import "server-only"`).
- Realtime topics are private; clients have no INSERT policy on `realtime.messages`.
- Background jobs authenticate as `postgres`/`service_role`, never as a browser.

## 3. Domain model (ERD)

```mermaid
erDiagram
  offices ||--o{ profiles : "home office"
  offices ||--o{ routes : "destination"
  offices ||--o{ admin_office_scopes : "scope"
  profiles ||--o| drivers : "driver record"
  profiles ||--o{ admin_office_scopes : "admin"
  vehicles ||--o{ route_schedules : "default"
  profiles ||--o{ route_schedules : "default driver"
  profiles ||--o{ route_schedules : "default tracker"
  routes ||--o{ stops : "ordered stops"
  routes ||--o{ route_schedules : "recurring"
  routes ||--o{ trips : "dated instance"
  route_schedules ||--o{ trips : "generated"
  route_schedules ||--o{ route_assignments : "standing seats"
  profiles ||--o{ route_assignments : "employee"
  stops ||--o{ route_assignments : "pickup"
  trips ||--o{ trip_stops : "snapshot"
  stops ||--o{ trip_stops : "ref"
  trips ||--o{ trip_passengers : "snapshot"
  profiles ||--o{ trip_passengers : "employee"
  trips ||--o{ trip_trackers : "granted"
  trips ||--|| trip_live_state : "one row while active"
  trips ||--o{ trip_location_history : "breadcrumbs"
  profiles ||--o{ notifications : "recipient"
  profiles ||--o{ audit_logs : "actor"
  app_settings
  holidays
```

Key model decisions:

- **Route → Schedule → Trip.** A schedule is recurring (weekday set, departure time, default
  vehicle/driver/tracker, validity). A trip is a dated instance and the only thing that has live
  state.
- **Standing allocation per schedule** (`route_assignments`) is snapshotted into
  `trip_passengers` at generation. Per-trip overrides are allowed for admins.
- **One live row per trip** (`trip_live_state`), deleted on end/cancel. Breadcrumbs are sparse
  (≥30 s), admin-read-only, retained 30 days by default.

## 4. Data flow: one location update

1. Driver PWA `watchPosition` gets a fix.
2. Adaptive throttle: moving → 5–10 s / ≥20 m; stationary → 20–30 s.
3. Online: `rpc('report_location', …)`. Offline/failed: append to IndexedDB queue (max 500).
4. `report_location` validates caller, trip status, coordinates, ordering; upserts
   `trip_live_state`; inserts a breadcrumb if ≥30 s since the last one.
5. Trigger `trg_broadcast_location` calls
   `realtime.send(payload, 'location', 'trip:<uuid>', private => true)`.
6. Realtime checks `can_receive_trip_topic(topic)` for each subscriber (cached at join/refresh).
7. Passenger UI updates the marker, recomputes ETA locally (no DB writes).
8. On `end_trip`, the live row is deleted; a status event tells clients to stop; passengers lose
   live access by `can_view_trip_live`.

## 5. ETA

- Geometry and per-leg distance/duration are computed **once on route save** through the
  `RoutingProvider` and cached (`routes.geometry`, `stops.leg_*`).
- Live position is projected onto the cached line (`@turf/nearest-point-on-line`).
- Remaining base time = remaining legs × `traffic_factor` + intermediate dwell.
- Correction ratio = observed speed / expected speed, clamped 0.4–2.0, smoothed with an EMA.
- ETA never moves backwards faster than real time.
- Confidence: high/medium/low from GPS age, accuracy, off-route (>150 m), geometry source.
- No `distance ÷ constant speed`, and no claim of live-traffic awareness.

## 6. Security model (summary; details in SECURITY.md)

| Concern | Mechanism |
|---|---|
| Row visibility | RLS on every `public` table; helper functions `SECURITY DEFINER STABLE` |
| Trip visibility | `can_view_trip` (admin scope, driver, active tracker, non-cancelled passenger) |
| Live visibility | `can_view_trip_live` (admin always; others only scheduled/in_progress/paused) |
| Location writes | only `report_location` / `report_location_batch`; no client grants on live/history |
| Realtime receive | private topic + RLS on `realtime.messages`; no client INSERT policy |
| Role escalation | trigger + column grants + RLS; only `super_admin` creates admins |
| Service key | server-only module; used for `auth.admin.*` + cron only |
| Audit | generic trigger on admin-managed tables |
| Probing | identical `forbidden` error for unknown trip and unauthorised trip |

## 7. Release phases

| Phase | Outcome | Gate |
|---|---|---|
| 0 | Plan, scaffold, CI, tokens, i18n, PWA shell | `pnpm dev`, build, lint, typecheck |
| 1 | Auth, roles, helper functions, RLS, audit, realtime spike | RLS meta-test + role tests |
| 2 | Offices, vehicles, drivers, employees, CSV import | 150-employee dry-run + import |
| 3 | Routes/stops, routing cache, schedules, holidays, seats | integrity tests green |
| 4 | Trip generation + lifecycle + trackers + cron | illegal transitions rejected |
| 5 | Driver/tracker UI, watcher, queue, broadcast, simulator | simulated trip end-to-end |
| 6 | Employee app, map, ETA, polling fallback | cross-route denial UI/API/realtime |
| 7 | Admin live map, alerts, reports, audit, settings | scope-filtered, reports match fixtures |
| 8 | Hardening, docs, Docker, backups, go-live | checklist complete |
| 9 | Optional push/native/self-hosted routing | each behind a flag |

## 8. Risks & mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Supabase Free pauses after ~7 days idle | App offline over Eid | GitHub Action keep-alive every 2–3 days + documented upgrade |
| No automatic backups on Free | Data loss | Nightly `pg_dump`, encrypted storage, restore rehearsal |
| Realtime message quota (~2 M/mo) | Live tracking degrades | Visible-screen-only subscription, 5–10 s moving interval, polling fallback, usage panel |
| OSM tile policy / OSRM demo | Blocking, slow routes | Configurable providers, self-host path documented, attribution always shown |
| PWA background GPS limits (iOS) | Tracking gaps | Wake Lock + explicit copy; Phase 9 native tracker |
| Dhaka traffic | Bad ETAs | Cached legs × traffic factor + observed-speed correction + confidence label |
| Admin mistakes (seat/vehicle) | Blocked boarding | DB constraints + conflict list on substitution |
| Free-tier project pause during pilot | Loss of trust | Keep-alive + health endpoint + ops runbook |
| Legal/privacy review missing | Compliance risk | `TODO(APL)` flags; no compliance claims in code/docs |

## 9. Definition of done (project)

See `ARISTO_PATHIK_AGENT_PROMPT.md` §19. A single simulated trip must work end-to-end:
start → live map → ETA → arrive → end → access revoked, including offline flush.
