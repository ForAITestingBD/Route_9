# Aristo Route — setup, endpoints, demo accounts and tutorial

This is the practical developer/tester guide. It covers:

1. what the app does;
2. the demo accounts and what each can test;
3. every app/API/Supabase endpoint;
4. how to run locally or against a separate hosted dev project;
5. a step-by-step tutorial for the full trip flow;
6. security rules for keys and connection strings.

> **Read this first:** the real database password/connection string must **never** be committed,
> pasted into documentation, screenshots or chat. Keep it in `.env.local` (gitignored) or a local
> shell variable. If a connection string has been shared anywhere, rotate the database password in
> the Supabase dashboard before using it.

---

## 1. Features

| Role                | What you can do                                                                                                                                                                                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Employee**        | Sign in with Employee ID, see the next trip/seat/pickup stop, open the live map, watch the bus and ETA (planned vs live, confidence), see my route, update phone/language and change password.                                                                                                                       |
| **Driver**          | See today's trips, accept the location-sharing consent, start/pause/resume/end a trip, share the vehicle GPS only while active, see GPS/queue status, mark stop arrival/departure, view the passenger manifest and mark boarded/no-show.                                                                             |
| **Tracker**         | The same vehicle-sharing flow for a specific trip after an admin grants tracker permission. Shares the vehicle location, not their own.                                                                                                                                                                              |
| **Transport admin** | Manage offices, vehicles with drag-and-drop seat plans, employees (single + CSV import), routes/stops/geometry, schedules/holidays, standing seat allocations, trips, vehicle/driver substitution, tracker grants, live map, reports/CSV export, audit log and view settings. Settings writes require a super admin. |
| **Super admin**     | Everything above across all offices, plus admin account creation/role changes and settings writes.                                                                                                                                                                                                                   |

Privacy invariants: only the **vehicle** location is collected, only during an active trip. Passenger
locations are never collected. Access is enforced by Postgres RLS and validated RPCs, not only by
the UI. See [`SECURITY.md`](SECURITY.md).

---

## 2. Demo accounts

These accounts come from [`supabase/seed.demo.sql`](../supabase/seed.demo.sql). All data and
credentials are **fake**. Never load this file into a production project.

**Password for every demo account: `DemoPass123!`**

| Employee ID | Role                    | Name                 | Best for testing                                                              |
| ----------- | ----------------------- | -------------------- | ----------------------------------------------------------------------------- |
| `APL1000`   | Super admin             | Demo Super Admin     | All admin screens, settings, role changes, cross-office access                |
| `APL1001`   | Transport admin         | Demo Transport Admin | Same admin flow but limited to the demo office scope                          |
| `APL2001`   | Driver                  | Demo Driver One      | Start/pause/end trip, GPS sharing, manifest, stop progress                    |
| `APL3001`   | Employee                | Demo Employee One    | Employee dashboard, seat 5, live tracking and ETA                             |
| `APL3002`   | Employee                | Demo Employee Two    | Second passenger (seat 6) for manifest/live-map checks                        |
| `APL3003`   | Employee                | Demo Employee Three  | Third passenger (seat 7)                                                      |
| `APL3004`   | Employee (trip tracker) | Demo Tracker         | Tracker sharing for the demo schedule's trip; lands on the employee dashboard |

Demo setup also creates:

- office `DEMO` — “Demo Branch Office”;
- vehicles `DEMO-BUS-01` (40 seats, seats 1–2 blocked) and `DEMO-BUS-02` (24 seats, seat 1 blocked);
- route `DEMO-01` — five stops from Mirpur to the Head Office;
- schedule “Demo Morning 07:30”, Saturday–Thursday;
- generated trips for the current date range;
- standing seat allocations for `APL3001`, `APL3002` and `APL3003`.

Demo accounts require `EMPLOYEE_LOGIN_EMAIL_DOMAIN=demo.local` and
`must_change_password = false` (the seed sets this). If today is Friday or a configured holiday,
there may be no demo trip for today — open **Admin → Trips → Generate trips** and generate today.

When you run `pnpm dev` with `EMPLOYEE_LOGIN_EMAIL_DOMAIN=demo.local`, the login page also shows a
**Demo account** dropdown. Selecting an entry fills the Employee ID and `DemoPass123!` for you. The
dropdown is hidden in a production build and is only a testing shortcut; it never creates accounts
and does not bypass authentication.

`seed.demo.sql` refuses to run if the database already contains a non-`@demo.local` auth user, so it
cannot accidentally add fake accounts to a real project.

---

## 3. Endpoints

Locales are `en` and `bn`. Every app page is under `/{locale}/…`; the root `/` returns a 307
redirect to the detected locale.

### 3.1 App pages

| Method | Path                                  | Access                        | Purpose                                                 |
| ------ | ------------------------------------- | ----------------------------- | ------------------------------------------------------- |
| GET    | `/`                                   | public                        | Redirect to `/{locale}`                                 |
| GET    | `/{locale}`                           | public                        | Redirect to login or the role home page                 |
| GET    | `/{locale}/login`                     | public                        | Employee ID + password sign-in                          |
| GET    | `/{locale}/change-password`           | signed-in                     | Forced/first-login password change                      |
| GET    | `/{locale}/offline`                   | public                        | PWA offline fallback                                    |
| GET    | `/manifest.webmanifest`               | public                        | PWA manifest                                            |
| GET    | `/robots.txt`                         | public                        | Crawler rules (no indexing of the app)                  |
| GET    | `/{locale}/admin`                     | admin                         | Transport dashboard, alerts and counts                  |
| GET    | `/{locale}/admin/offices`             | admin                         | Offices CRUD                                            |
| GET    | `/{locale}/admin/vehicles`            | admin                         | Vehicles, capacity and blocked seats                    |
| GET    | `/{locale}/admin/vehicles/[id]/seats` | admin                         | Drag-and-drop seat plan builder                         |
| GET    | `/{locale}/admin/employees`           | admin                         | Employee list, create, CSV import, reset password       |
| GET    | `/{locale}/admin/employees/[id]`      | admin                         | Employee details and driver licence info                |
| GET    | `/{locale}/admin/routes`              | admin                         | Routes list                                             |
| GET    | `/{locale}/admin/routes/[id]`         | admin                         | Stops, route map, geometry recalculation, reverse clone |
| GET    | `/{locale}/admin/schedules`           | admin                         | Schedules and holidays                                  |
| GET    | `/{locale}/admin/allocations`         | admin                         | Standing seat allocation per schedule                   |
| GET    | `/{locale}/admin/trips`               | admin                         | Generate/filter trips                                   |
| GET    | `/{locale}/admin/trips/[id]`          | admin                         | Trip detail, manifest, reassignment, trackers, cancel   |
| GET    | `/{locale}/admin/tracking`            | admin                         | Live map of active trips in scope (10 s polling)        |
| GET    | `/{locale}/admin/reports`             | admin                         | Trip history, utilisation, on-time summary              |
| GET    | `/{locale}/admin/audit`               | admin                         | Scoped audit log                                        |
| GET    | `/{locale}/admin/settings`            | admin (write: super admin)    | Operational thresholds                                  |
| GET    | `/{locale}/employee`                  | employee                      | Next trip, today's trips, seat and pickup               |
| GET    | `/{locale}/employee/trips/[id]`       | trip passenger/driver/tracker | Live map, ETA, vehicle status                           |
| GET    | `/{locale}/employee/my-route`         | employee                      | Standing route, stops and pickup stop                   |
| GET    | `/{locale}/employee/profile`          | signed-in                     | Phone, language, password, privacy notice               |
| GET    | `/{locale}/driver`                    | driver/tracker                | Today's trips and active trip                           |
| GET    | `/{locale}/driver/trips/[id]`         | trip driver/tracker/admin     | Start/pause/end, GPS, manifest, stop progress           |
| GET    | `/{locale}/driver/history`            | driver                        | Last 60 trips assigned to the driver                    |
| GET    | `/{locale}/driver/profile`            | signed-in                     | Profile, language, password                             |
| GET    | `/{locale}/anything-else`             | public                        | Localized 404 (`app/[locale]/[...rest]`), HTTP 404      |

### 3.2 HTTP API routes

| Method | Path                 | Auth   | Query / response                                                                                                                                                                                                                                             |
| ------ | -------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/health`        | public | Liveness probe. Returns `{ ok, status, supabase, timestamp }`; `200` when healthy or not configured, `503` when configured but unreachable. Never returns keys, project refs, coordinates or PII.                                                            |
| GET    | `/api/admin/reports` | admin  | CSV export. Query: `from=YYYY-MM-DD`, `to=YYYY-MM-DD`, optional `route=<route-uuid>`. Response: `text/csv`, `content-disposition: attachment`. Errors: `401` unauthenticated, `403` not an active admin, `500` query failure, `503` Supabase not configured. |

Example:

```bash
curl -sS -b cookies.txt \
  "http://localhost:3000/api/admin/reports?from=2026-12-01&to=2026-12-03" \
  -o report.csv
```

### 3.3 Next.js server actions (form submissions)

These are not curl-able public endpoints; they are invoked by the forms in the UI and protected by
`requireSession` / `requireAdminAction` plus RLS. Groups:

| Area             | Actions                                                                                                                                                                                                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Master data      | `saveOfficeAction`, `toggleOfficeAction`, `saveVehicleAction`, `toggleVehicleAction`, `saveRouteAction`, `setRouteStatusAction`, `recalcRouteAction`, `cloneReverseRouteAction`, `saveStopAction`, `deleteStopAction`, `saveScheduleAction`, `toggleScheduleAction`, `saveHolidayAction`, `deleteHolidayAction` |
| Employees        | `createEmployeeAction`, `updateEmployeeAction`, `setEmployeeActiveAction`, `setEmployeeRoleAction`, `resetEmployeePasswordAction`, `setAdminScopesAction`, `previewEmployeeImport`, `importEmployeeRows`, `saveDriverDetailsAction`                                                                             |
| Seats            | `assignSeatAction`, `removeAssignmentAction`                                                                                                                                                                                                                                                                    |
| Trips            | `generateTripsAction`, `cancelTripAction`, `reassignTripAction`, `grantTrackerAction`, `revokeTrackerAction`, `upsertTripPassengerAction`, `setPassengerStatusAction`                                                                                                                                           |
| Settings/profile | `saveSettingsAction`, `updateProfileAction`                                                                                                                                                                                                                                                                     |

### 3.4 Supabase endpoints used by the app

Replace `<project-ref>` with the project reference. Local Supabase uses the same paths on
`http://127.0.0.1:54321`.

| Service   | Endpoint                                                     | Used for                                                                |
| --------- | ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Auth      | `POST /auth/v1/token?grant_type=password`                    | Employee-ID login after mapping to internal email                       |
| Auth      | `GET /auth/v1/user` (or JWT claims verification server-side) | Session/profile checks                                                  |
| Auth      | `POST /auth/v1/logout`                                       | Sign out                                                                |
| Auth      | `GET /auth/v1/health`                                        | `/api/health` Supabase probe                                            |
| PostgREST | `GET/POST/PATCH/DELETE /rest/v1/<table>`                     | CRUD subject to RLS/grants                                              |
| PostgREST | `POST /rest/v1/rpc/<function>`                               | All business operations below                                           |
| Realtime  | `wss://<project-ref>.supabase.co/realtime/v1/websocket`      | Private Broadcast subscribe                                             |
| Database  | `postgresql://…@db.<project-ref>.supabase.co:5432/postgres`  | `psql`, migrations, `pg_dump` only — **not** used by the app at runtime |

### 3.5 Database RPCs

All are in `public` and called through `/rest/v1/rpc/<name>`.

| RPC                                                                                       | Caller                               | Purpose                                                                                                                                                    |
| ----------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `report_location(p_trip_id, p_lat, p_lng, p_speed, p_heading, p_accuracy, p_recorded_at)` | assigned driver/tracker, active trip | The only single-point location write path; validates identity, trip status and coordinates, upserts live state and writes a breadcrumb at most every 30 s. |
| `report_location_batch(p_trip_id, p_points)`                                              | assigned driver/tracker, active trip | Flushes 1–100 queued offline points in order.                                                                                                              |
| `start_trip(p_trip_id)`                                                                   | driver/tracker or admin              | `scheduled` → `in_progress`; snapshots and notifies passengers.                                                                                            |
| `pause_trip(p_trip_id)`                                                                   | driver/tracker or admin              | `in_progress` → `paused`; stops accepting/sharing live points.                                                                                             |
| `resume_trip(p_trip_id)`                                                                  | driver/tracker or admin              | `paused` → `in_progress`.                                                                                                                                  |
| `end_trip(p_trip_id)`                                                                     | driver/tracker or admin              | Ends the trip, deletes `trip_live_state`, publishes a status event.                                                                                        |
| `cancel_trip(p_trip_id, p_reason)`                                                        | admin                                | Cancels with a reason and notifies passengers.                                                                                                             |
| `set_trip_stop_status(p_trip_id, p_stop_id, p_status)`                                    | driver/tracker or admin              | `arrived` / `departed` / `skipped` stop progress.                                                                                                          |
| `set_trip_passenger_status(p_trip_id, p_employee_id, p_status)`                           | driver/tracker or admin              | Boarded / expected / no-show.                                                                                                                              |
| `generate_trips(p_from, p_to)`                                                            | admin or `pg_cron`                   | Idempotent weekday/holiday-aware generation, max 32 days per call.                                                                                         |
| `reassign_trip_vehicle(p_trip_id, p_vehicle_id, p_driver_id)`                             | admin                                | Vehicle/driver substitution with capacity/blocked-seat checks.                                                                                             |
| `upsert_trip_passenger(p_trip_id, p_employee_id, p_stop_id, p_seat_number)`               | admin, before start                  | Add/change a passenger on one trip.                                                                                                                        |
| `grant_trip_tracker(p_trip_id, p_profile_id)`                                             | admin                                | Allow a second employee to share this trip's vehicle location.                                                                                             |
| `revoke_trip_tracker(p_trip_id, p_profile_id)`                                            | admin                                | Revoke tracker access immediately.                                                                                                                         |
| `assign_seat(p_schedule_id, p_employee_id, p_pickup_stop_id, p_seat_number)`              | admin                                | Standing allocation with capacity/blocked/duplicate/route-stop checks.                                                                                     |
| `remove_assignment(p_assignment_id)`                                                      | admin                                | Remove a standing allocation.                                                                                                                              |
| `admin_update_employee(...)`                                                              | admin                                | Update profile/driver fields in scope.                                                                                                                     |
| `admin_set_employee_role(p_profile_id, p_role)`                                           | super admin                          | Change a role without allowing self-escalation.                                                                                                            |
| `admin_set_employee_active(p_profile_id, p_active)`                                       | admin                                | Activate/deactivate an account.                                                                                                                            |
| `admin_require_password_change(p_profile_id)`                                             | admin                                | Force a password change (used after reset).                                                                                                                |
| `set_admin_office_scopes(p_profile_id, p_office_ids)`                                     | super admin                          | Set a transport admin's office scope.                                                                                                                      |
| `mark_password_changed()`                                                                 | signed-in user                       | Clears `must_change_password` for the caller only.                                                                                                         |
| `give_consent()`                                                                          | signed-in user                       | Records driver/tracker consent.                                                                                                                            |
| `get_my_today()`                                                                          | signed-in user                       | Employee's next/today trip card.                                                                                                                           |
| `get_my_trip(p_trip_id)`                                                                  | trip member/admin                    | Full trip card with route, stops, live state and manifest data.                                                                                            |
| `get_my_driver_trips()`                                                                   | driver/tracker                       | Driver/tracker's trips for today/history.                                                                                                                  |
| `get_trip_manifest(p_trip_id)`                                                            | driver/tracker/admin in scope        | Passenger manifest.                                                                                                                                        |
| `get_admin_live_trips()`                                                                  | admin                                | Active trips in the admin's office scope.                                                                                                                  |

### 3.6 Realtime channels and events

- Topic: **`trip:<trip_id>`** (private; `config: { private: true }`).
- Events:
  - `location` — `{ trip_id, latitude, longitude, speed_mps, heading_deg, accuracy_m, recorded_at }`;
  - `status` — `{ trip_id, status, started_at, ended_at }`.
- Authorization: `can_receive_trip_topic(trip_id)`; an employee must be a passenger, the driver or a
  tracker of that exact trip, and the trip must be `scheduled`, `in_progress` or `paused`. Admins are
  limited to their office scope.
- Clients have **no INSERT policy** on `realtime.messages`; only database triggers publish.
- `TRACKING_TRANSPORT=polling` disables the socket and uses 12 s polling instead.

---

## 4. Running the app

### 4.1 Prerequisites

- Node.js ≥ 20.9 and pnpm 12 (`corepack enable` can provide pnpm).
- For the local backend: Docker + Docker Compose and Supabase CLI **3.4 or newer**
  (`npx supabase` works without a global install; the config uses the current `[local_smtp]`
  section).
- For a hosted backend: a Supabase project (a separate **dev** project is recommended).

### 4.2 Option A — fully local Supabase (no cloud)

```bash
pnpm install
npx supabase start          # starts Postgres, Auth, Realtime, Studio in Docker
npx supabase db reset       # applies supabase/migrations/*
```

Apply seeds in this order:

```bash
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/seed.sql
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/seed.demo.sql
```

`seed.sql` creates the Head Office and settings. `seed.demo.sql` creates the fake demo accounts,
vehicle, route, schedule and trips, and **requires** `seed.sql` first (it references office code
`HEAD`).

Create `.env.local` with the values printed by `npx supabase status`:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<local anon key>
SUPABASE_SERVICE_ROLE_KEY=<local service_role key>
EMPLOYEE_LOGIN_EMAIL_DOMAIN=demo.local
NEXT_PUBLIC_APP_URL=http://localhost:3000
TRACKING_TRANSPORT=realtime
```

Then:

```bash
pnpm dev
```

Open `http://localhost:3000`, sign in with `APL1000` / `DemoPass123!`.

Local service URLs:

| Service                 | URL                                                       |
| ----------------------- | --------------------------------------------------------- |
| App                     | `http://localhost:3000`                                   |
| Supabase API            | `http://127.0.0.1:54321`                                  |
| Postgres                | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Studio                  | `http://127.0.0.1:54323`                                  |
| Mailpit (test email UI) | `http://127.0.0.1:54324`                                  |

Stop the stack with `npx supabase stop` (add `--no-backup` to discard local data).

### 4.3 Option B — separate hosted Supabase dev project

Use a project that contains **only fake/demo data**. Do not run the demo seed on the production
project.

1. Create the project in the Supabase dashboard and wait for it to finish provisioning.
2. From **Project Settings → API**, copy:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`;
   - publishable/anon key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy
     `NEXT_PUBLIC_SUPABASE_ANON_KEY`);
   - secret/service_role key → `SUPABASE_SECRET_KEY` (server only; never `NEXT_PUBLIC_*`).
3. Link and push the schema, or paste the migration files into the SQL editor in order:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

If the direct host `db.<project-ref>.supabase.co` resolves only to IPv6 and your network has no IPv6
route, use the **Session pooler** connection string (IPv4) shown in **Project Settings → Database**.
It looks like
`postgresql://postgres.<project-ref>:<password>@aws-1-<region>.pooler.supabase.com:5432/postgres`.
You can push without linking or logging in by passing that URL:

```bash
npx supabase db push --remote='postgresql://postgres.<project-ref>:<password>@aws-1-<region>.pooler.supabase.com:5432/postgres'
```

Percent-encode reserved characters in the password (`@` → `%40`, `:` → `%3A`) or set
`SUPABASE_DB_PASSWORD` and omit it from the URL.

4. Apply seeds with `psql` (using the direct database connection string) or the SQL editor:

```bash
psql "$SUPABASE_DB_URL" -f supabase/seed.sql
psql "$SUPABASE_DB_URL" -f supabase/seed.demo.sql   # dev/demo only
```

5. Set `.env.local` and run `pnpm dev` as in Option A.

### 4.4 Option C — UI only (no backend)

```bash
pnpm install
pnpm dev
```

This renders the login/offline/404/PWA shell, but sign-in and all data-backed screens will not
work. It is useful only for visual checks. `pnpm test` and the public Playwright suite also run
without Supabase:

```bash
pnpm exec playwright install chromium
pnpm exec playwright test e2e/public.spec.ts
```

---

## 5. Environment variables

| Variable                                                                 | Required                 | Notes                                                                   |
| ------------------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                                               | yes                      | `http://127.0.0.1:54321` locally or `https://<ref>.supabase.co`.        |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes                      | Browser-safe key.                                                       |
| `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY`                      | for account provisioning | Server-only; bypasses RLS.                                              |
| `EMPLOYEE_LOGIN_EMAIL_DOMAIN`                                            | yes                      | Demo: `demo.local`. Must stay stable once accounts exist.               |
| `NEXT_PUBLIC_APP_URL`                                                    | recommended              | Public origin used for metadata.                                        |
| `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION`                | recommended              | OSM tiles for the pilot; attribution is mandatory.                      |
| `OSRM_BASE_URL`, `ROUTING_PROVIDER`                                      | optional                 | Route geometry provider. Public demo is dev/pilot only.                 |
| `TRACKING_TRANSPORT` / `NEXT_PUBLIC_TRACKING_TRANSPORT`                  | optional                 | `realtime` (default) or `polling`.                                      |
| `SUPABASE_DB_URL`                                                        | ops only                 | Direct Postgres URL for `psql`/`pg_dump`. Never exposed to the browser. |

### Connection strings and secrets

- The app uses the **URL + API keys**, not the Postgres connection string. The Postgres string is
  only for migrations, seeds, backups and psql.
- Store it in `.env.local` (already gitignored) or a shell export:

```bash
# Placeholders only — replace locally, never commit the real value.
export SUPABASE_DB_URL='postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres?sslmode=require'
```

- If the password contains URL-reserved characters (`@`, `:`, `/`, `#`, `?`, `%`), percent-encode
  them. In particular, `@` becomes `%40`. Alternatively use `PGPASSWORD`/`.pgpass` and omit the
  password from the URL.
- The hosted database requires SSL; add `?sslmode=require` when the client does not default to it.
- **Rotate the database password** in Supabase if it was ever pasted into chat, a ticket, a
  screenshot or a commit.
- Never put `SUPABASE_SECRET_KEY` in a `NEXT_PUBLIC_*` variable, client code or a markdown file.
  Never commit `.env.local`, `.env` or a dump.

---

## 6. Database setup notes

- Migrations are ordered and must be applied in filename order:
  `0001` extensions/enums → `0002` tables → `0003` helpers/triggers → `0004` RLS → `0005`
  location/realtime → `0006` trips → `0007` seats/admin → `0008` read RPCs → `0009` jobs → `0010`
  grants → `0011` boarding.
- `seed.sql` is production-safe: Head Office + settings only. It contains no fake employees,
  vehicles or coordinates.
- `seed.demo.sql` is fake demo data. Never run it on production.
- After schema changes, regenerate types with `pnpm db:types` (requires a linked project).
- Enable **private-only Realtime channels** in the Supabase project and keep JWT lifetime short.
- The `pg_cron` jobs are created defensively; if the extension is unavailable, generate trips and
  purge history manually.

### First real super admin (without demo seed)

Follow [`OPERATIONS.md` §3](OPERATIONS.md#first-super-admin): create the auth user with email
`<employee-code>@<EMPLOYEE_LOGIN_EMAIL_DOMAIN>`, insert the `profiles` row with role `super_admin`,
sign in with the Employee ID, then change the temporary password.

---

## 7. Tutorial — test the full flow

Use the demo data from Option A or a seeded hosted dev project.

### 7.1 Admin setup check

1. Sign in as `APL1000` / `DemoPass123!`.
2. Open **Admin → Dashboard**. You should see counts and alerts.
3. Open **Routes → DEMO-01**; check the five stops and the map/geometry.
4. Open **Schedules**; confirm “Demo Morning 07:30” and its default vehicle/driver/tracker.
5. Open **Allocations**; confirm the three demo employees have seats 5, 6 and 7.
6. Open **Trips**; if there is no trip for today, choose today → generate.

### 7.2 Driver flow

1. In a private/incognito window, sign in as `APL2001` / `DemoPass123!`.
2. Open today's trip, read the consent screen and accept.
3. Tap **Start trip**. Allow location when the browser asks. Use `localhost` — geolocation works
   there without HTTPS.
4. Confirm the **Sharing location** banner and that the map/position updates.
5. Mark a stop **Arrived** / **Departed**; open the manifest and mark a passenger **Boarded**.
6. Try **Pause** (passengers should see “driver paused”), then **Resume**.
7. Tap **End trip**; the live location is removed and the trip becomes completed.

If you do not have GPS, use the simulator from the project root (dev only):

```bash
SIM_SUPABASE_URL=http://127.0.0.1:54321 \
SIM_SUPABASE_PUBLISHABLE_KEY=<local anon key> \
SIM_DRIVER_EMPLOYEE_CODE=APL2001 \
SIM_DRIVER_PASSWORD='DemoPass123!' \
SIM_TRIP_ID=<trip-uuid> \
pnpm simulate
```

### 7.3 Employee flow

1. In another incognito window, sign in as `APL3001` / `DemoPass123!`.
2. The dashboard shows the next trip, seat 5 and pickup stop.
3. Tap **Track live** while the driver is sharing: the route, numbered stops, your stop, bus marker
   and ETA should update. Check **Planned** vs **Live** and the confidence label.
4. Open **My route** and **Profile**; update the phone/language and change the password if desired.
5. When the driver ends/pauses, the screen should show completed/paused/signal-lost states — never
   another route's bus.

### 7.4 Tracker flow

1. Sign in as `APL3004` / `DemoPass123!` (the schedule's default tracker). This account has the
   employee role, so it lands on the employee dashboard; the trip appears in the tracker section.
2. Open the trip, accept consent and tap **Share bus location**; it shares the **vehicle** location.
3. As `APL1000`, revoke the tracker from **Admin → Trips → Trip**; confirm further reports are
   rejected.

### 7.5 Admin monitoring

1. As `APL1000`, open **Live map**; the active demo trip appears in scope.
2. Open **Reports** for today, then **Export CSV**.
3. Open **Audit log** and confirm the changes made above are recorded.
4. Try signing in as `APL1001` and confirm the same data is visible only within the demo office
   scope.

### 7.6 Automated checks

```bash
pnpm lint
pnpm typecheck
pnpm test                 # Vitest unit tests
npx supabase test db      # pgTAP RLS suite (local DB)
pnpm build                # production build
pnpm exec playwright install chromium
pnpm exec playwright test e2e/public.spec.ts
```

Authenticated Playwright specs (`e2e/auth.spec.ts`) skip unless these are set:

```bash
E2E_EMPLOYEE_CODE=APL3001 E2E_EMPLOYEE_PASSWORD='DemoPass123!'
E2E_DRIVER_CODE=APL2001 E2E_DRIVER_PASSWORD='DemoPass123!'
E2E_ADMIN_CODE=APL1000 E2E_ADMIN_PASSWORD='DemoPass123!'
E2E_BASE_URL=http://localhost:3000
```

---

## 8. Troubleshooting

| Symptom                                      | Check                                                                                                           |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Login page says “Supabase is not configured” | `NEXT_PUBLIC_SUPABASE_URL` + publishable/anon key are set in `.env.local`; restart `pnpm dev`.                  |
| Employee ID login fails                      | `EMPLOYEE_LOGIN_EMAIL_DOMAIN` matches the account email domain; account active; password correct.               |
| `npx supabase start` fails                   | Docker is installed and running; enough RAM/disk; ports 54321–54326 are free.                                   |
| `psql` cannot connect to hosted DB           | Correct project ref/password, `sslmode=require`, IPv6/pooler availability, password characters percent-encoded. |
| “must be owner of table messages”            | Remove any `alter table realtime.messages enable row level security` statement; policies only.                  |
| Map blank                                    | Tile URL/attribution, CSP, network; Leaflet loads client-side only.                                             |
| Driver GPS does not update                   | `http://localhost` or HTTPS, location permission, trip `in_progress`, screen on, Realtime/polling.              |
| No trips today                               | Friday/holiday or schedule validity; generate trips from the admin screen.                                      |
| Reports 403                                  | Signed-in user must be an active `transport_admin` or `super_admin`.                                            |
| Project paused                               | Restore in Supabase; keep-alive workflow; Free projects pause after ~7 idle days.                               |

---

## 9. Security checklist before sharing a demo

- [ ] No `.env`, `.env.local`, dump or connection string in git (`git status` clean of secrets).
- [ ] Demo seed only on a dev/local project; production uses `seed.sql`.
- [ ] `SUPABASE_SECRET_KEY`/service-role key is server-only.
- [ ] Database password rotated if it was exposed; keys rotated if leaked.
- [ ] Realtime private-only enabled; JWT lifetime reviewed.
- [ ] Privacy/consent text still flagged `TODO(APL)` until APL HR/Legal approves it.
- [ ] Demo accounts disabled or removed before production go-live.
