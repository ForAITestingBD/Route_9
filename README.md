# Aristo Route

Employee transport and live bus tracking for **Aristopharma Ltd. (APL)**: routes, stops, seat
allocations, dated trips, a driver/tracker GPS app and a passenger live map with ETA.

Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind CSS v4 · Supabase (Postgres,
Auth, Realtime, RLS) · Leaflet · next-intl (English/Bangla) · PWA.

> **Status: pilot scaffold.** The core flow (Phases 0–7) is implemented and all automated checks
> that can run without a hosted Supabase project pass. Before go-live APL must supply the brand
> assets, Head Office coordinates and reviewed privacy/consent text, and the RLS suite plus a
> restore rehearsal must run against the real project. See [`docs/PROGRESS.md`](docs/PROGRESS.md)
> for the canonical todo list and known limitations.

## What it does

| Role                 | Capabilities                                                                                                                                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Employee**         | Next trip card, seat and pickup stop, live bus map, ETA with confidence, planned vs live time, my route, profile and language (EN/BN), password change.                                                                                                                                 |
| **Driver / tracker** | Consent screen, start/pause/resume/end trip, high-accuracy vehicle GPS only while a trip is active, adaptive interval, wake lock, offline queue, passenger manifest and stop progress.                                                                                                  |
| **Transport admin**  | Offices, vehicles with drag-and-drop seat plans, employees (single + CSV import), routes and stops with cached road geometry, schedules, standing seat allocations, trip generation, vehicle/driver substitution, tracker grants, live map, reports/CSV export, audit log and settings. |
| **Super admin**      | Everything above across all offices, plus admin account creation and settings writes.                                                                                                                                                                                                   |

### Privacy by design

- Access control lives in **Postgres RLS**, not only in the UI; every table in `public` has RLS.
- Only the **vehicle** location is collected, by the driver/tracker device, and only during an active
  trip. Passenger locations are never collected.
- Location writes go through `report_location` / `report_location_batch`; clients cannot write
  `trip_live_state`, `trip_location_history` or `realtime.messages`.
- Realtime is database-triggered private Broadcast on `trip:<id>`; only passengers, the driver and
  trackers of that trip (and in-scope admins) can receive it.
- `end_trip` removes the live state immediately.
- The service-role/secret key is server-only and never exposed as `NEXT_PUBLIC_*`.

See [`docs/SECURITY.md`](docs/SECURITY.md) for the threat model and RLS matrix.

## Quick start

Requirements: Node.js ≥ 20.9, pnpm 12, and either a hosted Supabase project or Docker + the
Supabase CLI for a local stack.

```bash
pnpm install
cp .env.example .env.local     # fill in Supabase URL/keys and the employee email domain
pnpm dev                       # http://localhost:3000
```

The app redirects `/` to `/en` (or `/bn`) and then to the login screen. Users sign in with their
**Employee ID** and password; the app maps the ID to an internal email
`<code>@EMPLOYEE_LOGIN_EMAIL_DOMAIN`. No email is sent.

### First super admin

Create the auth user and profile once, following
[`docs/OPERATIONS.md` §3](docs/OPERATIONS.md#first-super-admin). Then sign in, change the temporary
password, and create offices, vehicles, employees, routes, schedules and seat allocations in that
order.

## Environment

Copy [`.env.example`](.env.example). The important variables:

| Variable                                                  | Purpose                                                                                                                       |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                                | Supabase project URL.                                                                                                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`                    | Browser-safe publishable key (legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` also accepted).                                          |
| `SUPABASE_SECRET_KEY`                                     | **Server-only** secret key for `auth.admin.*`; legacy `SUPABASE_SERVICE_ROLE_KEY` accepted. Never prefix with `NEXT_PUBLIC_`. |
| `EMPLOYEE_LOGIN_EMAIL_DOMAIN`                             | Domain used to map Employee ID → auth email. Must stay stable after accounts exist.                                           |
| `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` | Map tiles and mandatory attribution. Defaults are public OSM tiles for the pilot.                                             |
| `OSRM_BASE_URL`, `ROUTING_PROVIDER`                       | Routing provider used when route geometry is calculated/saved. Public OSRM demo is dev/pilot only.                            |
| `TRACKING_TRANSPORT` / `NEXT_PUBLIC_TRACKING_TRANSPORT`   | `realtime` (default) or quota-safe `polling`.                                                                                 |
| `APP_TIMEZONE`                                            | Display timezone; defaults to `Asia/Dhaka`.                                                                                   |

Project secrets belong in `.env.local` locally and in the server environment (or GitHub Actions
secrets) in CI. Never commit real credentials.

## Database

```bash
supabase link --project-ref <ref>
supabase db push                 # review migrations first
psql "$DATABASE_URL" -f supabase/seed.sql   # production-safe: Head Office + settings
pnpm db:types                    # regenerate types/database.ts after schema changes
```

- `supabase/migrations/` — ordered, one concern per file.
- `supabase/seed.sql` — production-safe seed (Head Office, settings); **no demo data**.
- `supabase/seed.demo.sql` — fake vehicles/routes/employees for local development only.
- `supabase/tests/` — pgTAP authorization/RLS suite.

For local development with Docker:

```bash
pnpm db:start
pnpm db:reset      # applies migrations
psql "$DATABASE_URL" -f supabase/seed.sql   # Head Office + settings
pnpm db:test
pnpm db:stop
```

For a local stack, copy the database URL printed by `supabase status` into `DATABASE_URL`. Load
`supabase/seed.demo.sql` **only** in local/dev projects when you need fake vehicles, routes and
employees; never load it into production.

Enable **private-only Realtime channels** in the Supabase project, and keep the JWT lifetime short
(see [`docs/SECURITY.md`](docs/SECURITY.md) §5).

## Scripts

| Command                             | Description                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm dev`                          | Development server.                                                                   |
| `pnpm build` / `pnpm start`         | Production build / standalone server.                                                 |
| `pnpm lint` / `pnpm typecheck`      | ESLint / TypeScript.                                                                  |
| `pnpm test`                         | Vitest unit tests (ETA, seats, CSV, time helpers, offline queue).                     |
| `pnpm e2e`                          | Playwright specs. Install browsers once with `pnpm exec playwright install chromium`. |
| `pnpm db:test`                      | pgTAP RLS suite against a local/hosted Supabase DB.                                   |
| `pnpm simulate`                     | Replay a route as a driver (`SIM_*` env; dev only).                                   |
| `pnpm loadtest`                     | Hosted load test (`SIM_*` + real user tokens; dev only).                              |
| `pnpm format` / `pnpm format:check` | Prettier.                                                                             |

### End-to-end tests

The **public smoke** suite needs no credentials or database:

```bash
pnpm exec playwright install chromium
pnpm exec playwright test e2e/public.spec.ts --project=chromium
```

The **authenticated** specs (`e2e/auth.spec.ts`) skip themselves unless these are set:
`E2E_EMPLOYEE_CODE/PASSWORD`, `E2E_DRIVER_CODE/PASSWORD`, `E2E_ADMIN_CODE/PASSWORD`. Use demo data
or dedicated test accounts — never real employee credentials in the repo.

## Deployment

The default target is a company Linux server with Docker + Caddy (HTTPS is required for
geolocation). Public/Vercel **Hobby is non-commercial** and must not host this app.

```bash
cp .env.example .env            # production values; public NEXT_PUBLIC_* values are build args
docker compose up -d --build
```

Caddy obtains certificates automatically for `APP_DOMAIN`. `GET /api/health` is the liveness
probe and deliberately returns no secrets or coordinates. Follow the deployment checklist in
[`docs/OPERATIONS.md`](docs/OPERATIONS.md) §10, including keep-alive and nightly backups (Supabase
Free has no automatic backups and pauses after about a week idle).

## Free-tier guardrails

The pilot is designed to run at $0: Supabase Free, public OSM tiles and the public OSRM demo,
GitHub Actions for CI/keep-alive/backup. These are pilot-only defaults:

- swap in self-hosted tiles/routing (or another provider) for production load;
- budget Realtime messages (subscribe only while the map is visible; publish only when moved
  ≥ 20 m or ≥ 15 s; polling fallback is available);
- verify current Supabase limits before relying on them, and upgrade if the pilot exceeds them.

No paid dependency is added without recording it in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Documentation

| Document                                             | Contents                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------------------- |
| [`docs/AGENT_PROMPT.md`](docs/AGENT_PROMPT.md)       | Full product specification and requirements.                            |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)       | Stack, folder map, request lifecycle, DB modules, ETA, PWA.             |
| [`docs/DECISIONS.md`](docs/DECISIONS.md)             | Decisions and deviations from the spec.                                 |
| [`docs/SECURITY.md`](docs/SECURITY.md)               | Threat model, RLS matrix, realtime authorization.                       |
| [`docs/OPERATIONS.md`](docs/OPERATIONS.md)           | Hosting, environment, database setup, backups, quotas, troubleshooting. |
| [`docs/PROGRESS.md`](docs/PROGRESS.md)               | Canonical progress/todo tracker and known limitations.                  |
| [`docs/TUTORIAL.md`](docs/TUTORIAL.md)               | Endpoints, demo accounts, setup and end-to-end tutorial.                |
| [`docs/guides/admin.md`](docs/guides/admin.md)       | Admin user guide.                                                       |
| [`docs/guides/driver.md`](docs/guides/driver.md)     | Driver/tracker guide.                                                   |
| [`docs/guides/employee.md`](docs/guides/employee.md) | Employee guide.                                                         |

## Placeholders for APL

These are intentionally **not invented**; search for `TODO(APL)`:

- official logo, brand colours and confirmed Bangla app name;
- Head Office “Aristo Tower” coordinates and geofence;
- privacy notice, consent text and retention period reviewed by APL HR/Legal;
- production tile/routing providers and the public domain name;
- production hosting/backup destination choice.

## License

Internal APL pilot. No public license is granted unless APL adds one.
