# Security & privacy model

> This document describes what the system enforces. It is **not** a legal compliance statement.
> APL HR/Legal must review the privacy notice, consent wording and retention period
> (`TODO(APL)`).

## 1. Invariants

1. **RLS is the source of truth.** Every `public` table has `ENABLE ROW LEVEL SECURITY`; `anon`
   has no table grants and no policies. The UI never decides access.
2. **Live location is visible only to trip members.** Employee/tracker/driver of that exact trip,
   plus in-scope admins, and only while the trip is `scheduled`, `in_progress` or `paused`
   (admins can also review completed trips).
3. **One validated write path.** `report_location` / `report_location_batch` are the only ways a
   position enters the database. Clients have no INSERT/UPDATE on `trip_live_state` or
   `trip_location_history`.
4. **Realtime is receive-only for clients.** DB triggers publish to private topic
   `trip:<uuid>`; clients have a SELECT policy gated by `can_receive_trip_topic` and **no INSERT
   policy** on `realtime.messages`.
5. **Only vehicle location.** Collected from the driver/tracker device during an active trip.
   Passenger locations are never requested or stored.
6. **Minimum data.** Employees read their own profile, own assignment, their trip/stops/route,
   driver name/phone for their trip, and their own passenger row. They never read other
   employees’ profiles or seats.
7. **No self-privilege changes.** Role, active flag, employee code, office and seat/route
   assignments cannot be changed by the subject. Column grants + RLS + trigger.
8. **Service-role key is server-only.** `import "server-only"`; never `NEXT_PUBLIC_*`; used for
   `auth.admin.*`, jobs and account provisioning only.
9. **No trip-ID probing.** Unknown trip and unauthorised trip return the identical `forbidden`
   error (`42501`).
10. **Audit.** Admin-managed tables write `audit_logs` with actor, action, entity and before/after.

## 2. Roles

| Capability | super_admin | transport_admin | driver | tracker | employee |
|---|:-:|:-:|:-:|:-:|:-:|
| Manage offices/settings/roles | ✅ | ❌ | ❌ | ❌ | ❌ |
| Manage vehicles/drivers/employees | ✅ | ✅ in scope | ❌ | ❌ | ❌ |
| Manage routes/stops/schedules/seats | ✅ | ✅ in scope | ❌ | ❌ | ❌ |
| View all live trips | ✅ | ✅ in scope | ❌ | ❌ | ❌ |
| View own trip live | ✅ | ✅ | ✅ | ✅ | ✅ passenger |
| Start/pause/end trip | ✅ | ✅ in scope | ✅ own | ✅ granted | ❌ |
| Submit location | ❌ | ❌ | ✅ own active | ✅ granted active | ❌ |
| Passenger manifest | ✅ | ✅ in scope | ✅ own trip | ❌ | ❌ |
| Driver name + phone | ✅ | ✅ | self | ✅ own trip | ✅ own trip |
| GPS history / reports / audit | ✅ | ✅ in scope | ❌ | ❌ | ❌ |
| Edit own phone/language | ✅ | ✅ | ✅ | ✅ | ✅ |
| Change own role/route/seat | ❌ | ❌ | ❌ | ❌ | ❌ |

Only `super_admin` may create/modify `super_admin` or `transport_admin` (trigger +
`admin_set_role` RPC). A transport admin cannot escalate themselves or others.

## 3. RLS matrix

`R` = SELECT, `W` = INSERT/UPDATE/DELETE. “scope” = `admin_can_access_office/route`.

| Table | super_admin | transport_admin | driver | tracker | employee | anon |
|---|---|---|---|---|---|---|
| `offices` | R/W | R | R | R | R | – |
| `profiles` | R/W | R/W scope | self R + safe fields W | self R + safe fields W | self R + safe fields W | – |
| `admin_office_scopes` | R/W | own R | – | – | – | – |
| `vehicles` | R/W | R/W | R (assigned) | – | – | – |
| `drivers` | R/W | R/W scope | self R | – | – | – |
| `routes` | R/W | R/W scope | R (own trips) | R (granted trips) | R (own trips) | – |
| `stops` | R/W | R/W scope | R (own trips) | R (granted) | R (own trips) | – |
| `route_schedules` | R/W | R/W scope | R own | – | – | – |
| `route_assignments` | R/W | R/W scope | – | – | own R | – |
| `holidays` | R/W | R | R | R | R | – |
| `trips` | R (all) | R scope | R own | R granted | R own passenger | – |
| `trip_stops` | R | R scope | R own | R granted | R own | – |
| `trip_passengers` | R/W | R/W scope | R manifest own trip | – | own row | – |
| `trip_trackers` | R/W | R/W scope | – | own R | – | – |
| `trip_live_state` | R | R scope | R own | R granted | R own active | – |
| `trip_location_history` | R | R scope | – | – | – | – |
| `notifications` | own | own | own | own | own | – |
| `audit_logs` | R all | R scope | – | – | – | – |
| `app_settings` | R/W | R | R | R | R | – |
| `realtime.messages` | receive | receive | receive topic | receive topic | receive topic | – |

Writes to `trips`, `trip_stops`, `trip_passengers`, `trip_trackers` and all live tables happen only
through `SECURITY DEFINER` RPCs; direct client DML is revoked/denied. `offices` writes are
super-admin only even though transport admins can read them.

## 4. Helper functions

All are `SECURITY DEFINER STABLE`, `set search_path = ''`, fully qualified objects, and use
`(select auth.uid())` in policies for initPlan caching:

- `current_role_name()`, `is_super_admin()`, `is_admin()`
- `admin_can_access_office(uuid)`, `admin_can_access_route(uuid)`
- `can_view_trip(uuid)`, `can_view_trip_live(uuid)`
- `can_receive_trip_topic(text)` (validates `trip:<uuid>`, delegates to `can_view_trip_live`)
- `can_view_audit_log(entity_type, entity_id, actor_id)`
- `is_trip_driver_or_tracker(uuid)`

`auth.uid()`-based checks are never taken from `user_metadata`.

## 5. Realtime privacy

- Topic: `trip:<trip_id>`.
- Publish: `realtime.send(payload, 'location'|'status', topic, private => true)` from DB triggers.
- Subscribe: `supabase.channel(topic, { config: { private: true } })`, after
  `supabase.realtime.setAuth()`.
- RLS: `for select to authenticated using (extension = 'broadcast' and can_receive_trip_topic(realtime.topic()))`.
- **No INSERT policy** exists for clients, so a compromised client cannot publish.
- Access decisions are cached at channel join and refreshed when a new JWT is sent (official
  Supabase behaviour). Consequences and mitigations:
  - `end_trip` deletes `trip_live_state` and publishes a `status` event; clients unsubscribe.
  - The JWT lifetime should stay short (Supabase default 1 h). An already-joined rogue client
    could keep receiving until token refresh, but after `end_trip` there is no location to
    receive. Do not resume a trip after ending it — start a new trip.
  - Removed passengers: revoke access server-side, let the token refresh; the client also
    unsubscribes when the tracking screen is hidden. Test `can_receive_trip_topic` directly.
- Enable **private-only channels** in Supabase Realtime settings (recommended hardening).

## 6. Location write validation

`report_location`:

1. Requires `auth.uid()`.
2. Coordinates finite and in range; `recorded_at` clamped to `now()`.
3. Caller is the trip’s driver or an active (non-revoked) tracker; trip must be `in_progress`.
   Unknown/unauthorised both raise `42501 forbidden`.
4. Out-of-order points are dropped (`recorded_at <= live.recorded_at`).
5. Upsert one live row; append a breadcrumb only if ≥30 s since the last breadcrumb.
6. Broadcast happens once per live-state write.

`report_location_batch` (offline queue):

- Max 500 points; validates every point; ignores out-of-order/duplicate timestamps.
- Inserts at most one breadcrumb per 30 s interval, in chronological order.
- Updates live state only with the newest valid point (one broadcast).
- Rejects the whole batch with `42501` if the caller/trip is not authorised.

## 7. Application layer

- `requireSession()` / `requireRole()` in every protected layout, server action and route handler.
  Proxy only refreshes cookies and performs coarse redirects.
- Zod validation on every server boundary; typed errors; raw SQL errors never returned.
- CSV import and account creation: admin-only, ≤500 rows, dry-run first, temporary passwords shown
  once and never logged. Supabase Auth rate limits + a per-process limiter apply.
- Security headers: strict CSP (Supabase URL, tile host, self), HSTS, nosniff,
  `Referrer-Policy: strict-origin-when-cross-origin` (OSM tiles need a Referer),
  `Permissions-Policy: geolocation=(self)`.
- CSP note: Next.js needs `'unsafe-inline'` for styles; scripts use nonces only where practical.
  Leaflet tile images are allowed from the configured tile host. Adjust `connect-src` when
  pointing at a self-hosted Supabase/OSRM.
- No coordinates, passwords or tokens in logs. `/api/health` reports only booleans/latency.

## 8. Retention

| Data | Retention |
|---|---|
| `trip_live_state` | deleted on end/cancel |
| `trip_location_history` | 30 days (configurable), purged nightly |
| `trips`/`trip_passengers` | kept for reporting; admin can archive |
| `audit_logs` | longer (no automatic purge; operator policy) |
| Notifications | 90 days (manual/optional purge) |

## 9. CI security gates

- Meta-test: every table in `public` has RLS enabled and no `anon` grants.
- Role escalation tests.
- `report_location` authz tests (wrong driver, revoked tracker, wrong status, bad coords, ordering).
- Realtime topic authz test.
- Cross-route denial tests.
- Grep check: secret key names must not appear in client bundles/source outside the admin module.

## 10. Threat model (abridged)

| Threat | Mitigation |
|---|---|
| Employee guesses another trip ID | Same `forbidden` error; RLS + `can_view_trip` deny |
| Employee subscribes to another trip topic | `can_receive_trip_topic` false; private channel join denied |
| Driver spoofs another driver’s location | RPC checks driver/tracker identity; same error |
| Client publishes fake realtime messages | No INSERT policy on `realtime.messages` |
| Stolen publishable key | RLS still applies; no secrets in bundle |
| Stolen service key | Server-only, rotate; never in client bundle |
| Role escalation via profile update | Trigger + grants; only super_admin can set admin roles |
| Seat/route tampering | No self-write policies; assignments admin-only |
| SQL injection | Parameterised Supabase client + RPC args; no string-built SQL |
| XSS | React escaping, CSP, no `dangerouslySetInnerHTML` with user input |
| CSV formula injection | Credential/export CSV escapes cells starting with `= + - @` |
| Excess location retention | Purge job + DB default 30 days |
| Trip-ID enumeration via timing | Identical error path; rate limits at Auth/API layer |

## 11. Before go-live (APL)

- [ ] Legal review of privacy notice + consent (English & Bangla)
- [ ] Set real retention period and inform employees
- [ ] Confirm who may act as tracker and how consent is recorded
- [ ] Enable private-only Realtime channels
- [ ] Set JWT expiry to a short interval
- [ ] Configure SMTP only if password-reset emails are desired; otherwise admin resets
- [ ] Run pgTAP against the hosted project
- [ ] Review Supabase Security Advisor findings
