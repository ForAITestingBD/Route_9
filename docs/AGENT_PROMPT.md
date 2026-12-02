# Aristo Route — AI Agent Build Prompt

### Employee Transport & Live Bus Tracking System for Aristopharma Ltd. (APL)

> **How to use:** Give this entire file to your coding agent (Claude Code, Cursor, Codex, etc.) as the first message, or save it as `docs/AGENT_PROMPT.md` and tell the agent: _"Read docs/AGENT_PROMPT.md fully and follow it."_
> Put the companion `SKILL.md` in the repo (`.claude/skills/aristo-Route/SKILL.md`, or copy its content into `AGENTS.md` / `CLAUDE.md` / `.cursor/rules`) so the rules stay in the agent's context for every later task.

---

## 0. Your role

You are a senior full-stack engineer with strong Postgres/RLS, realtime, and mobile-web experience. You will design and build **Aristo Route** end to end: a free-to-run, self-controlled web app (installable PWA) that lets APL manage staff transport and lets employees see **only their own** bus, stop, seat, ETA and live location.

Work autonomously, phase by phase (Section 17). Do not stop to ask for permission between phases. Ask the human only when a decision has no safe default (Section 18 lists defaults for everything you will need).

Before writing code, **verify current official documentation** for: Next.js (App Router, request-interception convention), `@supabase/ssr`, Supabase Realtime Authorization / Broadcast-from-database, Supabase API key naming, Leaflet + React on the server, and your chosen PWA/service-worker approach. If this prompt conflicts with current official docs, follow the docs and record the deviation in `docs/DECISIONS.md`.

---

## 1. Product brief

| Item          | Value                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Company       | **Aristopharma Ltd.** (short: **APL**)                                                                                                                             |
| Head office   | **Aristo Tower** (`HO`)                                                                                                                                            |
| Other offices | Multiple (branch / factory / depot / regional). Admin-configurable — never hard-code office names except the seeded Head Office                                    |
| App name      | **Aristo Route** (Bangla: অ্যারিস্টো পথিক — _Route_ = traveller). Tagline: _"Your ride, on track."_ Keep the name in one config file so it can be renamed in minutes |
| Users         | ~150–500 employees, 5–30 vehicles (buses/microbuses/cars), 5–30 drivers, a few admins                                                                              |
| Locale        | Dhaka, Bangladesh. Timezone `Asia/Dhaka` (UTC+6). Languages: **English + Bangla**. Currency not needed                                                             |
| Devices       | Mostly low-end Android phones on unreliable 4G; some iPhones; admins on desktop                                                                                    |

**What it does**

1. **Admin** creates offices, vehicles, drivers, employees, routes, stops (with planned times), recurring schedules, seat allocations, and watches all active trips live.
2. **Driver** (or an authorized employee acting as a tracker) opens the app, taps **Start Trip**, and the phone shares the _vehicle's_ GPS location until **End Trip**.
3. **Employee** opens the app and sees: my route, my bus, my seat, my pickup stop, planned pickup time, live bus on the map, live ETA to _my_ stop, last-update time, and trip status.

**The core promise (the thing that must never break):**

> An employee can see a vehicle's location **only** if they are a passenger on that exact trip, **only** while the trip is scheduled/active, and the **only** location ever collected is the _vehicle's_ (from the driver/tracker device) during an active trip. Passengers' own locations are never collected.

---

## 2. Non-negotiable rules

1. **Privacy is enforced in the database, not the UI.** Every table in `public` has RLS enabled. Hiding a button or route in the frontend is never an access control. See Section 7.
2. **No client can write a location broadcast.** Location reaches the database only through one validated RPC (`report_location`). Realtime delivery is triggered by the database. No `INSERT` policy on `realtime.messages` for clients.
3. **Service-role key is server-only.** Never in client bundles, never in `NEXT_PUBLIC_*`, guarded with `import "server-only"`. Use the user-scoped Supabase client for all normal admin CRUD (so `auth.uid()` and RLS apply and audit logs are accurate). Use service role only for `auth.admin.*` user management and background jobs.
   3a. **Do not rely on middleware/proxy alone for authorization.** It may refresh sessions and do coarse redirects; real checks happen in server code (`requireRole()`) **and** in RLS.
4. **Roles/seat/route data cannot be self-modified.** Users cannot change their own role, route, seat, or active status (column-level grants + RLS + trigger).
5. **Minimum data.** Employees see only: own profile, own assignment, their trip(s), the driver's name + phone for their trip, the route/stops of their trip. Never other employees' names, phones, seats or locations.
6. **Explicit consent + visible indicator** for anyone sharing location (driver/tracker). Sharing runs only during an active trip. Stops on End Trip.
7. **Retention:** live position row deleted when the trip ends; breadcrumb history kept 30 days (configurable) then purged by a scheduled job; audit logs kept longer.
8. **Everything is configurable, nothing is hard-coded:** office list, map tile URL, routing provider, timezone, working days, intervals, thresholds, app name, brand colors.
9. **Free by design:** every default must run at $0 for a pilot (Section 11), with documented upgrade paths. Don't add a paid dependency without recording it in `docs/DECISIONS.md`.
10. **Mobile-first, low-bandwidth:** works on a 360 px-wide low-end Android; map code is lazy-loaded; offline-tolerant driver client.
11. **Never fabricate real-world data.** No invented coordinates, phone numbers, addresses, logos, or brand colors for APL. Use clearly marked placeholders: `TODO(APL): …`.
12. **Quality gates:** TypeScript strict, Zod validation on every server boundary, tests for every access-control rule, no `any` without a comment.

---

## 3. Decisions already made (and why)

These correct or tighten the earlier draft plan. Follow them.

| Topic               | Decision                                                                                                                                                                                                                                                                                                                                                                                                        | Reason                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Hosting**         | **Do not use Vercel Hobby for production.** Vercel states Hobby is restricted to non-commercial personal use; a company transport app is commercial use. Use: (A) a company-owned server/VM with Docker + Caddy/Nginx + HTTPS (recommended, $0), (B) Cloudflare free tier via the current Next.js adapter, or (C) Vercel Pro if APL accepts the cost. Vercel Hobby is fine for a private developer preview only | Licence compliance. Also, browser geolocation **requires HTTPS**                               |
| **Entity model**    | `Route` (stops + geometry) → `Schedule` (recurring: weekdays, time, default vehicle/driver, shift) → `Trip` (dated instance). Evening = separate reverse route (provide "clone as reverse route")                                                                                                                                                                                                               | Shifts, substitutions, history                                                                 |
| **Seat allocation** | **Standing allocation per schedule** (fixed seat for an employee), snapshotted into `trip_passengers` when a trip is generated. Per-trip overrides allowed                                                                                                                                                                                                                                                      | Requirement is "fixed allocated seat"                                                          |
| **Realtime design** | Driver → RPC `report_location` → `trip_live_state` row → **DB trigger `realtime.send()`** to **private** topic `trip:<trip_id>`; access via RLS on `realtime.messages`. Initial snapshot via RLS-protected SELECT                                                                                                                                                                                               | No spoofing, one validation point, scales better than Postgres Changes with per-subscriber RLS |
| **Auth**            | Admin-created accounts; login with **Employee ID + password**. No dependence on email delivery (Supabase's built-in SMTP is for testing only and heavily rate-limited). Force password change on first login                                                                                                                                                                                                    | Many staff lack corporate email; avoids SMS cost                                               |
| **Maps**            | Leaflet + **configurable tile URL**. Public `tile.openstreetmap.org` only for pilot (best-effort, no SLA, must send Referer + visible attribution, may be blocked for heavy use). Plan: swap to self-hosted PMTiles/vector tiles or a free-tier tile provider                                                                                                                                                   | OSM tile usage policy                                                                          |
| **Routing**         | `RoutingProvider` interface; default OSRM. Geometry is computed **once when an admin saves a route** and cached in DB. Public OSRM demo = dev/pilot only; production = self-hosted OSRM with a Bangladesh extract, or another provider                                                                                                                                                                          | Demo server isn't for production load                                                          |
| **ETA**             | Route-projection + learned speed ratio (Section 10). Never `distance ÷ fixed speed`                                                                                                                                                                                                                                                                                                                             | Dhaka traffic; free routing has no live traffic                                                |
| **Free-tier traps** | Supabase Free: projects **pause after 1 week of inactivity** (Eid breaks can exceed that) and have **no automatic backups**. Mitigate with a keep-alive ping and nightly `pg_dump` (Section 16)                                                                                                                                                                                                                 | Operational safety                                                                             |
| **Background GPS**  | A PWA cannot guarantee tracking when the screen is locked/backgrounded (esp. iOS). Use Screen Wake Lock + "keep this screen open" UX now; Phase 9 offers a native Android tracker (Expo/Capacitor) if needed                                                                                                                                                                                                    | Platform limits                                                                                |

---

## 4. Tech stack

| Layer               | Choice                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Framework           | **Next.js (latest stable, App Router) + TypeScript strict**                                                                  |
| Styling / UI        | Tailwind CSS + shadcn/ui + lucide-react + sonner (toasts)                                                                    |
| Backend             | **Supabase**: Postgres, Auth, Realtime (private Broadcast), RLS, `pg_cron`, Edge Functions only if needed                    |
| Supabase clients    | `@supabase/supabase-js`, `@supabase/ssr`                                                                                     |
| Data fetching/state | TanStack Query; React Hook Form + Zod                                                                                        |
| Maps                | `leaflet` + `react-leaflet` (client-only, `dynamic(..., { ssr: false })`)                                                    |
| Geo math            | `@turf/*` modular packages (nearest-point-on-line, distance, length)                                                         |
| Routing             | OSRM via `RoutingProvider` adapter                                                                                           |
| i18n                | `next-intl` (en, bn); dates via `date-fns` + `date-fns-tz` (`Asia/Dhaka`)                                                    |
| Offline queue       | `idb-keyval` or Dexie (IndexedDB)                                                                                            |
| CSV import          | `papaparse` (server-side validation with Zod)                                                                                |
| Charts (reports)    | `recharts`                                                                                                                   |
| PWA                 | Web App Manifest + service worker (Serwist if compatible with the chosen Next.js bundler, otherwise a small hand-written SW) |
| Tests               | Vitest (unit), **pgTAP via `supabase test db`** (RLS), Playwright (e2e)                                                      |
| Tooling             | pnpm, ESLint, Prettier, Supabase CLI (local Docker dev), GitHub Actions CI                                                   |

Pin versions in lockfile. Do not add libraries beyond this list without a one-line justification in `docs/DECISIONS.md`.

---

## 5. Roles & permission matrix

Roles (enum `app_role`): `super_admin`, `transport_admin`, `driver`, `employee`.
Extra capability: **tracker** = any profile listed in `trip_trackers` for a trip (typically an employee, when the driver has no smartphone).
`transport_admin` is **office-scoped** via `admin_office_scopes` (can only manage routes whose destination office is in scope). `super_admin` sees everything.

| Capability                                       | super_admin | transport_admin |                            driver                             |    tracker (employee)    |      employee       |
| ------------------------------------------------ | :---------: | :-------------: | :-----------------------------------------------------------: | :----------------------: | :-----------------: |
| Manage offices, settings, roles                  |     ✅      |       ❌        |                              ❌                               |            ❌            |         ❌          |
| Manage vehicles/drivers/employees                |     ✅      |  ✅ (in scope)  |                              ❌                               |            ❌            |         ❌          |
| Manage routes/stops/schedules/seats              |     ✅      |  ✅ (in scope)  |                              ❌                               |            ❌            |         ❌          |
| View all live trips                              |     ✅      |  ✅ (in scope)  |                              ❌                               |            ❌            |         ❌          |
| View own trip(s) live                            |     ✅      |       ✅        |                              ✅                               |            ✅            | ✅ (passenger only) |
| Start/pause/end trip                             |     ✅      |       ✅        |                         ✅ (own trip)                         |    ✅ (granted trip)     |         ❌          |
| Submit location (`report_location`)              |     ❌      |       ❌        |                     ✅ (own active trip)                      | ✅ (granted active trip) |         ❌          |
| See passenger manifest                           |     ✅      |       ✅        | ✅ (own trip; name, code, stop, seat; phone optional/setting) |            ❌            |         ❌          |
| See driver name + phone                          |     ✅      |       ✅        |                             self                              |      ✅ (own trip)       |    ✅ (own trip)    |
| View GPS history/breadcrumbs, reports, audit log |     ✅      |  ✅ (in scope)  |                              ❌                               |            ❌            |         ❌          |
| Edit own phone / language                        |     ✅      |       ✅        |                              ✅                               |            ✅            |         ✅          |
| Change own role/route/seat                       |     ❌      |       ❌        |                              ❌                               |            ❌            |         ❌          |

Only `super_admin` can create/modify `super_admin`/`transport_admin` accounts (enforced by trigger, not UI).

---

## 6. Domain model

Conventions: `uuid` PKs (`gen_random_uuid()`), `created_at`/`updated_at` (`timestamptz`), `is_active` soft-delete instead of hard delete for master data, snake_case, FKs with explicit `on delete` behavior, indexes on every FK and on RLS-predicate columns. Timestamps stored in UTC; displayed in `Asia/Dhaka`.

### Enums

`app_role`, `office_type` (`head_office`,`branch`,`factory`,`depot`,`other`), `vehicle_type` (`bus`,`microbus`,`car`), `route_direction` (`to_office`,`from_office`), `route_status` (`draft`,`active`,`archived`), `assignment_status` (`active`,`suspended`,`ended`), `trip_status` (`scheduled`,`in_progress`,`paused`,`completed`,`cancelled`), `trip_stop_status` (`pending`,`arrived`,`departed`,`skipped`), `passenger_status` (`expected`,`boarded`,`no_show`,`cancelled`).

### Tables

| Table                   | Key columns / constraints                                                                                                                                                                                                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `offices`               | `code` unique, `name`, `type`, `address`, `latitude`, `longitude` (nullable until set), `geofence_radius_m` default 150, `is_active`. **Seed only** `HO` = "Aristo Tower" (Head Office) with `latitude/longitude = null` and `TODO(APL)`                                                                         |
| `profiles`              | `id` = `auth.users.id`, `employee_code` unique, `full_name`, `full_name_bn`, `phone`, `role` (default `employee`), `home_office_id`, `department`, `designation`, `preferred_language` (`en`/`bn`), `is_active`, `must_change_password`, `consent_at`                                                            |
| `admin_office_scopes`   | `profile_id`, `office_id`, PK(both)                                                                                                                                                                                                                                                                              |
| `vehicles`              | `registration_number` unique, `label`, `type`, `capacity` > 0, `seat_layout` jsonb (versioned drag-and-drop plan, e.g. `{"version":1,"rows":10,"columns":4,"aisleAfter":2,"seats":[{"number":1,"row":1,"column":1}]}`; `{}` means use the default grid), `blocked_seats` int[] (driver/crew/broken), `is_active` |
| `drivers`               | `profile_id` PK, `license_number`, `license_expiry`, `emergency_contact`                                                                                                                                                                                                                                         |
| `routes`                | `code` unique, `name`, `name_bn`, `destination_office_id`, `direction`, `status`, `geometry` jsonb (GeoJSON LineString), `distance_m`, `color`, `geometry_source` (`osrm`/`straight_line`/`manual`), `geometry_updated_at`                                                                                       |
| `stops`                 | `route_id`, `name`, `name_bn`, `latitude`, `longitude`, `sequence`, `offset_min` (planned minutes after trip start), `dwell_s` default 30, `leg_distance_m`, `leg_duration_s` (from previous stop, cached from routing). Unique(`route_id`,`sequence`). Last stop = destination office                           |
| `route_schedules`       | `route_id`, `label` (e.g. "Morning 8:00"), `days_of_week` smallint[], `departure_time` time, `default_vehicle_id`, `default_driver_id`, `default_tracker_id` (nullable), `valid_from`, `valid_to`, `is_active`                                                                                                   |
| `route_assignments`     | `employee_id`, `schedule_id`, `pickup_stop_id`, `seat_number`, `status`, `effective_from`, `effective_to`. **Partial unique** (`schedule_id`,`seat_number`) where active; (`employee_id`,`schedule_id`) where active                                                                                             |
| `holidays`              | `date` unique, `label` (trips are not generated on these)                                                                                                                                                                                                                                                        |
| `trips`                 | `schedule_id` (nullable for ad-hoc), `route_id`, `trip_date`, `vehicle_id`, `driver_id`, `status`, `planned_start`, `started_at`, `ended_at`, `cancel_reason`. Unique(`schedule_id`,`trip_date`)                                                                                                                 |
| `trip_stops`            | `trip_id`, `stop_id`, `sequence`, `planned_arrival`, `actual_arrival`, `actual_departure`, `status`                                                                                                                                                                                                              |
| `trip_passengers`       | `trip_id`, `employee_id`, `stop_id`, `seat_number`, `status`, `boarded_at`. Unique(`trip_id`,`employee_id`); unique(`trip_id`,`seat_number`) where status ≠ `cancelled`                                                                                                                                          |
| `trip_trackers`         | `trip_id`, `profile_id`, `granted_by`, `granted_at`, `revoked_at` (this is the `can_share_location` permission, scoped to a trip)                                                                                                                                                                                |
| `trip_live_state`       | `trip_id` PK, `latitude`, `longitude`, `speed_mps`, `heading_deg`, `accuracy_m`, `recorded_at`, `reported_by`, `last_breadcrumb_at`. **One row per trip, written only by RPC**                                                                                                                                   |
| `trip_location_history` | `id` bigint identity, `trip_id`, `latitude`, `longitude`, `speed_mps`, `recorded_at`. Sparse breadcrumbs (≥30 s apart). Admin-read only                                                                                                                                                                          |
| `notifications`         | `user_id`, `type`, `title`, `body`, `data` jsonb, `read_at`                                                                                                                                                                                                                                                      |
| `audit_logs`            | `actor_id`, `action`, `entity_type`, `entity_id`, `before` jsonb, `after` jsonb, `created_at` (written by generic trigger on key tables)                                                                                                                                                                         |
| `app_settings`          | `key`, `value` jsonb (working days, tracking intervals, retention days, delay threshold, traffic factor, tile/provider config shown read-only)                                                                                                                                                                   |
| `push_subscriptions`    | (Phase 9, optional)                                                                                                                                                                                                                                                                                              |

### Integrity rules (enforce in DB triggers/constraints, mirror in UI messages)

- Seat number must be between 1 and the schedule's default vehicle `capacity`, and not in `blocked_seats`.
- Active assignments for a schedule must not exceed vehicle capacity minus blocked seats.
- `pickup_stop_id` must belong to the schedule's route.
- An employee can have only one active assignment per **direction** with overlapping dates (warn on shift conflicts).
- Same seat cannot be given to two employees on the same schedule/trip.
- Substituting a vehicle on a trip: if the new capacity/blocked seats conflict with `trip_passengers`, block and return the conflict list; allow admin to remap seats **for that trip only**.
- Trip status transitions: `scheduled → in_progress ⇄ paused → completed`; `cancelled` from `scheduled/in_progress/paused` by admin. Enforce in RPCs (`start_trip`, `pause_trip`, `resume_trip`, `end_trip`, `cancel_trip`), not in the client.
- Deactivating a vehicle/driver/office with active schedules is blocked until reassigned.

### Functions / jobs

`generate_trips(from_date, to_date)` — idempotent; for each active schedule matching weekday, skipping `holidays`: create `trips`, `trip_stops` (`planned_arrival` = date + `departure_time` + `offset_min`, in `Asia/Dhaka`), `trip_passengers` (from active assignments valid on that date), and `trip_trackers` (from `default_tracker_id`). Run via `pg_cron` nightly (remember `pg_cron` uses UTC) for the next 3 days, and from an admin button.
`purge_old_locations()` nightly; `close_stale_trips()` every 10 min (in_progress with no location update for > N hours → auto-complete + notify admin).

---

## 7. Security architecture

### 7.1 Helper functions (`SECURITY DEFINER`, `STABLE`, `set search_path = ''`, fully qualified names)

```sql
create or replace function public.current_role_name()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and p.is_active
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.current_role_name()) = 'super_admin', false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.current_role_name()) in ('super_admin','transport_admin'), false)
$$;

create or replace function public.admin_can_access_office(p_office uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or (
    public.is_admin() and exists (
      select 1 from public.admin_office_scopes s
      where s.profile_id = (select auth.uid()) and s.office_id = p_office))
$$;

create or replace function public.admin_can_access_route(p_route uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.routes r
                 where r.id = p_route and public.admin_can_access_office(r.destination_office_id))
$$;

-- The single source of truth for "who may see this trip"
create or replace function public.can_view_trip(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip_id and (
      public.admin_can_access_route(t.route_id)
      or t.driver_id = (select auth.uid())
      or exists (select 1 from public.trip_trackers tt
                 where tt.trip_id = t.id and tt.profile_id = (select auth.uid()) and tt.revoked_at is null)
      or exists (select 1 from public.trip_passengers tp
                 where tp.trip_id = t.id and tp.employee_id = (select auth.uid()) and tp.status <> 'cancelled')
    )
  )
$$;

-- Live visibility: admins always; everyone else only while the trip is open
create or replace function public.can_view_trip_live(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_view_trip(p_trip_id)
     and (public.is_admin() or exists (
            select 1 from public.trips t
            where t.id = p_trip_id and t.status in ('scheduled','in_progress','paused')))
$$;
```

### 7.2 Table policies (pattern — write them for **every** table)

```sql
alter table public.trips enable row level security;

create policy trips_admin_write on public.trips for all to authenticated
  using (public.admin_can_access_route(route_id))
  with check (public.admin_can_access_route(route_id));

create policy trips_member_read on public.trips for select to authenticated
  using (public.can_view_trip(id));

alter table public.trip_live_state enable row level security;
create policy live_state_read on public.trip_live_state for select to authenticated
  using (public.can_view_trip_live(trip_id));
revoke insert, update, delete on public.trip_live_state from anon, authenticated;
-- GPS history: no client writes at all; reads only for in-scope admins
revoke all on public.trip_location_history from anon, authenticated;
grant select on public.trip_location_history to authenticated;
alter table public.trip_location_history enable row level security;
create policy history_admin_read on public.trip_location_history for select to authenticated
  using (exists (select 1 from public.trips t
                 where t.id = trip_id and public.admin_can_access_route(t.route_id)));

-- profiles: users can read/update only themselves, and only safe columns
alter table public.profiles enable row level security;
revoke update on public.profiles from authenticated;
grant  update (phone, preferred_language, consent_at) on public.profiles to authenticated;
create policy profiles_self_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- admin policies: scoped by home_office via public.admin_can_access_office(home_office_id)
```

Rules for all policies: use `(select auth.uid())` (initPlan caching), index every column used in predicates, **never** reference `user_metadata` for authorization (user-editable), `anon` gets no grants and no policies, and new tables must not auto-expose to `anon`. Employees read route/stops/driver info through RLS-protected views (`security_invoker = true`) or RPCs that return **only the minimum columns** (e.g. `get_my_trip_card()`), never raw `profiles`.

### 7.3 Location write path (the only way a position gets in)

```sql
create or replace function public.report_location(
  p_trip_id uuid, p_lat double precision, p_lng double precision,
  p_speed double precision default null, p_heading double precision default null,
  p_accuracy double precision default null, p_recorded_at timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_status public.trip_status; v_driver uuid;
  v_prev timestamptz; v_crumb timestamptz; v_do_crumb boolean;
begin
  if v_uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid coordinates' using errcode = '22023';
  end if;

  select t.status, t.driver_id into v_status, v_driver from public.trips t where t.id = p_trip_id;
  -- same error for "no such trip" and "not yours": prevents trip-id probing
  if not found or v_status <> 'in_progress' or not (
       v_driver = v_uid or exists (select 1 from public.trip_trackers tt
         where tt.trip_id = p_trip_id and tt.profile_id = v_uid and tt.revoked_at is null)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  p_recorded_at := least(coalesce(p_recorded_at, now()), now());
  select s.recorded_at, s.last_breadcrumb_at into v_prev, v_crumb
    from public.trip_live_state s where s.trip_id = p_trip_id;
  if v_prev is not null and p_recorded_at <= v_prev then return; end if;   -- drop out-of-order points

  v_do_crumb := v_crumb is null or p_recorded_at - v_crumb >= interval '30 seconds';

  insert into public.trip_live_state as s
    (trip_id, latitude, longitude, speed_mps, heading_deg, accuracy_m, recorded_at, reported_by, last_breadcrumb_at)
  values (p_trip_id, p_lat, p_lng, p_speed, p_heading, p_accuracy, p_recorded_at, v_uid,
          case when v_do_crumb then p_recorded_at end)
  on conflict (trip_id) do update set
    latitude = excluded.latitude, longitude = excluded.longitude, speed_mps = excluded.speed_mps,
    heading_deg = excluded.heading_deg, accuracy_m = excluded.accuracy_m,
    recorded_at = excluded.recorded_at, reported_by = excluded.reported_by,
    last_breadcrumb_at = case when v_do_crumb then excluded.recorded_at else s.last_breadcrumb_at end;
    -- breadcrumb flag is set in the same upsert so the broadcast trigger fires ONCE per report

  if v_do_crumb then
    insert into public.trip_location_history (trip_id, latitude, longitude, speed_mps, recorded_at)
    values (p_trip_id, p_lat, p_lng, p_speed, p_recorded_at);
  end if;
end $$;

revoke all on function public.report_location(uuid,double precision,double precision,double precision,double precision,double precision,timestamptz) from public, anon;
grant execute on function public.report_location(uuid,double precision,double precision,double precision,double precision,double precision,timestamptz) to authenticated;
```

Also build `report_location_batch(p_trip_id, p_points jsonb)` for the offline queue: validates the same way, inserts breadcrumbs for queued points (still ≥30 s apart), and updates live state **only with the newest point**.

### 7.4 Realtime delivery and authorization

```sql
-- DB-initiated broadcast to a PRIVATE topic; the client cannot publish to it
create or replace function public.broadcast_trip_location() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('trip_id', new.trip_id, 'lat', new.latitude, 'lng', new.longitude,
      'speed', new.speed_mps, 'heading', new.heading_deg, 'accuracy', new.accuracy_m,
      'recorded_at', new.recorded_at),
    'location', 'trip:' || new.trip_id::text, true);
  return null;
end $$;
create trigger trg_broadcast_location after insert or update on public.trip_live_state
  for each row execute function public.broadcast_trip_location();
-- also: trigger on trips status change -> realtime.send(..., 'status', 'trip:<id>', true)

create or replace function public.can_receive_trip_topic(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_topic is null or p_topic !~* '^trip:[0-9a-f-]{36}$' then return false; end if;
  return public.can_view_trip_live(substring(p_topic from 6)::uuid);
exception when others then return false;
end $$;

create policy trip_topic_receive on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast'
         and public.can_receive_trip_topic((select realtime.topic())));
-- NO insert policy for clients on realtime.messages.
```

Client rules: `supabase.channel('trip:'+id, { config: { private: true } })`, call `supabase.realtime.setAuth()` before `subscribe()`, unsubscribe/`removeChannel` on unmount and when the tab is hidden. The `is_private` flag in `realtime.send` must match the client's `private: true`. Channel authorization is checked at join/token refresh, so keep access-token lifetimes short and also verify with a test that a removed passenger cannot rejoin.

Optional hardening: in Realtime settings, enable **private-only channels**.

### 7.5 Application-layer security

- `requireRole()` / `requireSession()` server helpers used by every layout, server action, route handler.
- Zod-validate every input; return typed errors; never leak SQL errors to clients.
- Security headers: strict CSP (allow only the Supabase URL, the tile host, self), HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin` (OSM tiles need a Referer), `Permissions-Policy: geolocation=(self)`.
- Account creation, password reset, CSV import are server-only, admin-only, rate-limited, and audited. Temporary passwords are random, shown once, never logged, forced to change at first login.
- Audit triggers on: routes, stops, vehicles, schedules, route_assignments, trips, profiles (role/active changes), trip_trackers.
- CI check: fail the build if any table in `public` lacks RLS, or if the service-role key name appears in client code.

---

## 8. Feature specifications

### 8.1 Admin panel (desktop-first, usable on tablet)

| Module          | Must have                                                                                                                                                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard       | Counts (vehicles, active routes, employees, trips today, active trips now), alerts (delayed trips, GPS lost > 2 min, unassigned employees, overcapacity schedules)                                                                                                                  |
| Offices         | CRUD, map-pick coordinates, geofence radius, Head Office "Aristo Tower" preseeded (coordinates to be set)                                                                                                                                                                           |
| Vehicles        | CRUD, capacity, blocked seats, versioned drag-and-drop seat-layout builder                                                                                                                                                                                                          |
| Drivers         | Create driver account + license info, assign to schedules; license-expiry warning                                                                                                                                                                                                   |
| Employees       | CRUD, **CSV/Excel import with dry-run preview**, per-row errors, idempotent by `employee_code`, downloadable one-time credentials sheet, deactivate/reactivate, reset password                                                                                                      |
| Routes & stops  | Click-on-map stop placement (drag to adjust), reorder, planned offsets (auto-suggested from routing × traffic factor), planned times preview, "Recalculate road geometry", "Clone as reverse route", draft→active publish. Do **not** use Nominatim for autocomplete/bulk geocoding |
| Schedules       | Weekdays, departure time, default vehicle/driver/tracker, validity dates, holidays calendar                                                                                                                                                                                         |
| Seat allocation | Visual seat map per schedule, position-wise when the vehicle has a saved seat plan (default grid otherwise); click a seat → assign employee + pickup stop; capacity/duplicate validation; unassigned-employee list; bulk assign                                                     |
| Trips           | List/filter by date/route/status; generate trips; swap vehicle/driver for a date; skip a stop; cancel with reason (notifies passengers); add ad-hoc trip; grant/revoke tracker                                                                                                      |
| Live tracking   | Map of all active trips in scope, colored per route, filter by office/route, click vehicle → trip panel (driver, ETA to next stop, passenger count, last update), GPS-lost indicator, optional history replay for completed trips                                                   |
| Reports         | Trip history, on-time %, average delay per stop, seat utilization, no-shows, GPS gaps; CSV export                                                                                                                                                                                   |
| Audit log       | Searchable, read-only                                                                                                                                                                                                                                                               |
| Settings        | Company details, working days, tracking intervals, retention, delay threshold, traffic factor, quota/usage hints                                                                                                                                                                    |

### 8.2 Employee app (mobile-first PWA)

- **Home:** greeting; next trip card (route, bus number + type, seat, pickup stop, planned pickup time, driver name + call button, status badge); today's trips; notices.
- **Live tracking screen:** full-screen map with route line, all stops, **my stop highlighted**, bus marker (rotated by heading, smoothly animated between updates), "Center on bus" button; bottom sheet: live ETA to my stop (with confidence), distance remaining, next stop, planned vs live time, last updated "8 s ago", status (Not started / On the way / Delayed / Arrived / Completed / Cancelled / Paused). If no update for > 60 s: "Signal lost — last seen 3 min ago".
- **My route:** stop list with planned times, my stop marked.
- **Profile:** language (en/bn), phone, change password, privacy notice.
- **Never shown:** other routes, other buses, other employees' data. Cannot change route/seat (request-change form optional → admin notification).

### 8.3 Driver / tracker app

- **Dashboard:** today's trips (vehicle, route, schedule), stop list, passenger count per stop.
- **First-use consent screen** (en/bn) explaining that vehicle location is shared only while the trip is active.
- **Active trip screen:** huge Start button → permission prompt → big status card; next stop; "Arrived at stop" / "Departed" buttons; passenger manifest for the next stop; Pause / End (with confirmation); persistent "📍 Sharing location" banner; connectivity indicator; queued-points counter; "Keep this screen on" hint; Wake Lock re-acquired on visibility change.
- **Tracker (employee with permission):** sees a "Share bus location" card only for trips where they are an active `trip_trackers` row; same tracking screen as the driver.

---

## 9. Live tracking specification

**Client (driver/tracker):**

- `navigator.geolocation.watchPosition` with `enableHighAccuracy: true`, `maximumAge ≤ 5000`.
- Adaptive send interval: moving (speed > ~1.5 m/s or moved > 25 m) → every **5–10 s**; stationary → every **20–30 s**; ignore fixes with `accuracy` worse than a configurable threshold (default 100 m) but still show "weak GPS".
- Screen Wake Lock API while a trip is active; re-request on `visibilitychange`.
- **Offline queue** in IndexedDB: when offline or an RPC fails, store points; flush in order via `report_location_batch` with exponential backoff; cap queue size (e.g. 500 points, drop oldest, keep latest).
- Stop everything and clear timers on End Trip; show a warning if the page goes to background ("tracking may pause").
- Handle permission denied / GPS unavailable / insecure context with clear bilingual messages.

**Server:** all writes via `report_location` / `report_location_batch` (Section 7.3). Admin can see GPS-gap alerts (no update for N minutes during an in_progress trip).

**Consumers (employee/admin):**

1. Fetch `trip_live_state` once (last known position, RLS-protected).
2. Subscribe to private topic `trip:<id>` (events `location`, `status`) **only while the tracking screen is visible**; unsubscribe when hidden.
3. Interpolate marker movement between points; compute ETA client-side (Section 10).
4. Feature flag `TRACKING_TRANSPORT=realtime|polling`: polling mode fetches `trip_live_state` every 10–15 s (used automatically if Realtime quota is exceeded or the socket keeps failing).

**Trip start/end** go through RPCs (`start_trip`, `pause_trip`, `resume_trip`, `end_trip`), which validate caller + state transition, write `started_at/ended_at`, create notifications for passengers, and on end **delete the `trip_live_state` row**.

---

## 10. ETA specification

Two kinds of time — always show both:

- **Planned arrival:** from the schedule (`departure_time + stop.offset_min`).
- **Live ETA:** computed from live position.

**Algorithm (`lib/eta`, pure functions, unit-tested):**

1. On route save, call `RoutingProvider` with stops in order → store `geometry` (GeoJSON LineString), per-leg `leg_distance_m` and `leg_duration_s` on `stops`. If routing fails, fall back to straight lines and mark `geometry_source = 'straight_line'` (ETA confidence = low).
2. Live: project the bus position onto the route line (Turf `nearestPointOnLine`) → `progress_m` along the route. If the bus is > ~150 m from the line, mark **off-route**, fall back to straight-line distance to the target stop, confidence = low.
3. For target stop `S`: `remaining_m = progress(S) − progress(bus)`. Base duration = sum of remaining routing leg durations (× `traffic_factor` from settings) + `dwell_s` for each intermediate stop.
4. **Observed-speed correction:** `ratio = clamp(observed_avg_speed_last_5min / expected_speed_for_those_legs, 0.4, 2.0)`; `eta = now + base_duration / ratio`. Smooth with an exponential moving average to avoid jitter; never let ETA move backwards by more than the elapsed time.
5. Confidence = high/medium/low from GPS age, accuracy, off-route state, and routing source. Show it ("ETA based on live GPS").
6. Status "Delayed" when `eta − planned_arrival > delay_threshold_min` (default 5, configurable).
7. **Never** compute ETA as `distance ÷ constant speed`. Free routing has no live traffic — be honest about it in the UI.
8. (Phase 9) Learn per-leg, per-time-bucket median durations from completed trips to improve base durations.

Server-side ETA is needed only for push/in-app "bus is ~10 min away" notifications (Edge Function or cron); otherwise ETA is computed on the client so it adds no DB writes.

---

## 11. Free-tier and quota plan

Check current limits at build time (they change). As of late 2026 the Supabase Free plan is roughly: 500 MB database, 5 GB egress, **200 concurrent Realtime connections**, **100 Realtime messages/second**, about **2 M Realtime messages/month** (some sources list lower — verify), 2 active projects, **pauses after 1 week of inactivity**, **no automatic backups**.

**Budget worked example (assume every delivered message counts):** 10 s interval × 90 min = 540 updates per trip. If 30 passengers + 1 admin listen the whole trip → ~16.7 k messages/trip. 5 buses × 2 trips × 22 days = 220 trips/month → **~3.7 M** — over the free allowance. So:

1. Employees subscribe **only while the tracking screen is visible** (typically the last 10–15 min before pickup).
2. Publish only if moved ≥ 20 m **or** ≥ 15 s since last (stationary: 30 s).
3. One connection per client; one channel per trip; unsubscribe aggressively.
4. Add a `polling` fallback (Section 9).
5. Admin **Usage** panel estimates daily location messages and DB size and warns at 70 % of budget.
6. Expected DB growth is small (breadcrumbs ≈ 1 row / 30 s / active trip); purge after 30 days.

Upgrade paths (document in `docs/OPERATIONS.md`): Supabase Pro (~$25/mo: daily backups, no pausing, bigger quotas) **or** self-hosted Supabase on a company server.

---

## 12. UI/UX and branding

- Mobile-first at 360 px; tap targets ≥ 48 px; high contrast; skeleton loaders; empty/error/offline states for every screen; optional dark mode.
- Brand tokens in CSS variables + `lib/brand.ts`: name "Aristo Route", logo slot, primary/accent colors. **Use a neutral placeholder palette and a text wordmark; leave `TODO(APL): replace with official brand assets`.** Do not invent a logo.
- Fonts: a Bengali-capable font (e.g. Noto Sans Bengali) plus a Latin sans, self-hosted via `next/font`.
- i18n: every user-visible string in `messages/en.json` and `messages/bn.json`; default language = user's `preferred_language`; time format 12-hour AM/PM in `Asia/Dhaka`; optional Bangla numerals.
- Map: Leaflet, tile URL + attribution from env, **always show attribution**; marker = vehicle arrow; stop markers numbered; my stop highlighted; route polyline in route color.
- Performance: lazy-load Leaflet/Recharts; route-level code splitting; Lighthouse PWA ≥ 90, mobile performance ≥ 80 on a mid-tier Android profile.
- Accessibility: labels, focus order, `aria-live` for ETA changes (polite), color never the only signal.
- PWA: manifest (`name`, `short_name` "Route", icons incl. maskable), `display: standalone`, theme color, offline app shell + "last known" screen, install prompt guidance for Android/iOS.

---

## 13. Project structure

```text
aristo-Route/
├── app/
│   └── [locale]/
│       ├── (auth)/login, change-password
│       ├── admin/ dashboard, offices, vehicles, drivers, employees, routes, stops,
│       │          schedules, allocations, trips, tracking, reports, audit, settings
│       ├── employee/ dashboard, my-route, tracking, profile
│       ├── driver/ dashboard, active-trip, trip-history
│       └── api/ (route handlers: user admin, csv import, health)
├── components/ ui/, maps/, tracking/, dashboard/, forms/
├── lib/
│   ├── supabase/ (browser, server, admin[server-only])
│   ├── auth/ (requireRole, session)
│   ├── permissions/
│   ├── tracking/ (watcher, queue, transport[realtime|polling])
│   ├── eta/ (project, estimate, confidence)
│   ├── routing/ (RoutingProvider, osrm.ts)
│   ├── validation/ (zod schemas)
│   ├── brand.ts, config.ts
├── hooks/  types/  services/  messages/ (en.json, bn.json)
├── supabase/
│   ├── migrations/   (ordered, idempotent, one concern per file)
│   ├── seed.sql      (production-safe: HO office row, roles, settings)
│   ├── seed.demo.sql (FAKE demo data, dev only, clearly labelled)
│   └── tests/        (pgTAP RLS tests)
├── scripts/ simulate-trip.ts, load-test.ts, backup.sh, keepalive.sh
├── e2e/ (Playwright)
├── docs/ AGENT_PROMPT.md, PLAN.md, ARCHITECTURE.md, SECURITY.md, OPERATIONS.md,
│         DECISIONS.md, PROGRESS.md, USER_GUIDE_{ADMIN,DRIVER,EMPLOYEE}.md
├── public/ manifest + icons + sw
├── .env.example
└── .github/workflows/ci.yml, keepalive.yml, backup.yml
```

`package.json` scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `e2e`, `db:start`, `db:reset`, `db:test`, `db:types`, `simulate`, `loadtest`.

---

## 14. Environment variables (`.env.example`, no real secrets)

```bash
NEXT_PUBLIC_APP_NAME="Aristo Route"
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=        # or "publishable key" — verify current Supabase naming
SUPABASE_SERVICE_ROLE_KEY=            # SERVER ONLY (or "secret key")
NEXT_PUBLIC_MAP_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
NEXT_PUBLIC_MAP_ATTRIBUTION="© OpenStreetMap contributors"
ROUTING_PROVIDER=osrm
OSRM_BASE_URL=                        # self-hosted in production; public demo only for dev
EMPLOYEE_LOGIN_EMAIL_DOMAIN=          # domain used to map Employee ID -> internal login email (no mail is ever sent)
APP_TIMEZONE=Asia/Dhaka
TRACKING_TRANSPORT=realtime           # realtime | polling
# Optional (Phase 9): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
```

---

## 15. Testing requirements

**RLS / access-control tests (pgTAP) — must exist and pass in CI.** Create fixture users: `super`, `admin_in_scope`, `admin_out_of_scope`, `driver_A`, `driver_B`, `tracker_A`, `emp_A1`, `emp_A2` (Route A), `emp_B1` (Route B), unassigned employee, `anon`.

| Test                                                                         | Expected                                  |
| ---------------------------------------------------------------------------- | ----------------------------------------- |
| `emp_A1` selects live state of Route A trip                                  | ✅ allowed                                |
| `emp_A1` selects live state / trip / stops / route of Route B                | ❌ zero rows                              |
| `emp_A1` selects other employees' profiles or seats                          | ❌ zero rows                              |
| `emp_A1` updates own `role`, `is_active`, route, seat                        | ❌ denied                                 |
| `emp_A1` calls `report_location`                                             | ❌ forbidden                              |
| `driver_B` calls `report_location` for Route A trip                          | ❌ forbidden (same error as unknown trip) |
| `tracker_A` reports on active Route A trip; after `revoked_at` set           | ✅ then ❌                                |
| Report on a `scheduled` or `completed` trip                                  | ❌ forbidden                              |
| Invalid coordinates / out-of-order / future timestamps                       | rejected / ignored / clamped              |
| `emp_A1` joins realtime topic `trip:<B-trip>` (via `can_receive_trip_topic`) | ❌ false                                  |
| Client attempt to insert into `realtime.messages`                            | ❌ denied                                 |
| `emp_A1` after trip `completed`                                              | ❌ no live access                         |
| `admin_out_of_scope` reads/writes Route A                                    | ❌                                        |
| `anon` anything                                                              | ❌                                        |
| Seat double-booking, over-capacity, blocked seat, wrong-route stop           | ❌ constraint/trigger error               |
| Every table in `public` has RLS enabled                                      | ✅ (meta test)                            |

**Unit tests:** ETA (projection, off-route, ratio clamp, smoothing, confidence), seat validation, CSV import parsing, time/timezone helpers, offline queue ordering.
**E2E (Playwright, mock geolocation):** admin creates route → schedule → assigns employee/seat → generates trip; driver starts trip and streams points; employee sees live bus + ETA; employee of another route cannot reach it (URL + API + realtime); offline → reconnect flush; trip end removes access.
**Trip simulator (`pnpm simulate`)**: replays a route polyline as a driver at configurable speed/noise/dropouts so you can test everything without a bus. **Load test (`pnpm loadtest`)**: 30 buses × 1 update/10 s + 300 subscribers; report message counts against the Section 11 budget.

---

## 16. Deployment and operations

- **Hosting:** follow Section 3 (company server + Docker + Caddy recommended; HTTPS mandatory). Provide `Dockerfile` (Next.js standalone output), `docker-compose.yml`, `Caddyfile`, and a README section for the IT team. Supabase region: closest to Dhaka (Singapore or Mumbai).
- **Keep-alive:** scheduled GitHub Action (free) pings a lightweight health endpoint/REST call every 2–3 days so the free project never pauses (Eid holidays!).
- **Backups:** nightly `pg_dump` via GitHub Actions (or the company server cron) to encrypted storage; documented restore procedure; test a restore once before go-live.
- **Monitoring:** `/api/health`, error logging without PII/coordinates, admin Usage panel, Supabase Realtime logs for quota errors.
- **Go-live checklist:** `docs/SECURITY.md` threat model + RLS matrix reviewed; privacy notice & consent text approved by APL HR/Legal (in Bangla and English); admin training doc; pilot with one route for two weeks; collect feedback; then roll out route by route.
- **Compliance note:** this app processes employee personal data and vehicle location. Tell APL to get legal review of the privacy notice and retention period; don't assert legal compliance in the code or docs.

---

## 17. Phased delivery plan (gate each phase)

At the end of every phase: run lint, typecheck, unit tests, `db:test`, e2e (where applicable); update `docs/PROGRESS.md` (done / deferred / decisions / risks); make clean conventional commits. Do not start the next phase with failing checks.

| Phase                                  | Scope                                                                                                                                                                                                                                       | Acceptance criteria                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **0 — Plan & scaffold**                | Verify docs; write `docs/PLAN.md` + `DECISIONS.md`; repo, CI, local Supabase, design tokens, i18n, PWA shell, brand config                                                                                                                  | `pnpm dev` + `db:start` work; CI green; app shell loads in en/bn                                  |
| **1 — Auth, roles, RLS foundation**    | Profiles, roles, helper functions, audit trigger, login by Employee ID, forced password change, role-based redirects, `requireRole`. **Spike:** private Broadcast channel with `can_receive_trip_topic` — user A receives, user B is denied | RLS meta-test passes; role escalation tests pass; spike proven                                    |
| **2 — Master data**                    | Offices (+seed HO), vehicles, drivers, employees, CSV import with dry-run, credential sheet                                                                                                                                                 | Admin can onboard 150 employees from CSV in one go; audit entries written                         |
| **3 — Routes, schedules, seats**       | Routes/stops map editor, routing adapter + cached geometry, schedules, holidays, seat map, assignments + all integrity rules                                                                                                                | Capacity, duplicate-seat, wrong-stop rules proven by tests; reverse-route clone works             |
| **4 — Trips**                          | `generate_trips`, lifecycle RPCs, substitutions, skip stop, cancel + notifications, tracker grants, `pg_cron` jobs                                                                                                                          | Trips auto-generate; illegal transitions rejected; substitute-vehicle conflicts reported          |
| **5 — Driver app + tracking pipeline** | Driver UI, consent, watcher, adaptive interval, wake lock, offline queue, `report_location(_batch)`, broadcast trigger, **simulator**                                                                                                       | Simulated trip streams end-to-end; offline/online flush verified; unauthorized writes rejected    |
| **6 — Employee app + live map + ETA**  | Employee screens, Leaflet map, marker animation, ETA lib, status/confidence, polling fallback, in-app notifications                                                                                                                         | Cross-route access denied in UI, API **and** realtime; ETA tests pass; works on a 360 px viewport |
| **7 — Admin monitoring & reports**     | Live map for all trips, alerts, history replay, reports + CSV, audit viewer, settings, usage panel                                                                                                                                          | Admin sees only in-scope trips; reports match test data                                           |
| **8 — Hardening & release**            | Full test matrix, load test, accessibility + Lighthouse pass, bilingual copy review, Docker/Caddy deploy, backup + keep-alive workflows, user guides, security doc                                                                          | Go-live checklist (Section 16) complete                                                           |
| **9 — Optional**                       | Web Push, native Android tracker (Expo/Capacitor background location), self-hosted OSRM + vector tiles, historical ETA learning                                                                                                             | Each shipped behind a flag                                                                        |

---

## 18. Defaults, placeholders, open questions

Use these defaults unless the human overrides them; record every assumption in `docs/DECISIONS.md`.

| Question                     | Default                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Office list & coordinates    | Seed only `HO — Aristo Tower` with null coordinates; admin sets via map picker. Other offices added in-app |
| Working days                 | Sat–Thu (configurable; Friday off). `holidays` table for Eid/public holidays                               |
| Fleet size for demo data     | 3 vehicles, 3 routes, 5 stops each, 20 fake employees (`seed.demo.sql`, dev only)                          |
| Do drivers have smartphones? | Assume yes; tracker feature available when not                                                             |
| Hosting                      | Company server + Docker + Caddy; HTTPS required                                                            |
| Supabase region              | Closest to Dhaka                                                                                           |
| Brand                        | Neutral placeholder palette + text wordmark                                                                |
| Login identifier             | Employee ID + password                                                                                     |
| Trip delay threshold         | 5 min                                                                                                      |
| Breadcrumb retention         | 30 days                                                                                                    |
| Update intervals             | moving 5–10 s, stationary 20–30 s                                                                          |
| Bangla name spelling         | "অ্যারিস্টো পথিক" (human to confirm)                                                                         |

**Ask the human only if you are blocked on:** real office coordinates, official brand assets, the production hosting decision, or legal text for consent/privacy. Otherwise proceed with defaults and flag them.

---

## 19. Working agreement and definition of done

**How to work**

1. Read this whole prompt and `SKILL.md`. Verify docs (Section 0). Write `docs/PLAN.md` (architecture, ERD as Mermaid, phase plan, risks), then start Phase 0.
2. Make small, reviewable commits (`feat(tracking): …`, `fix(rls): …`, `test(rls): …`). Each migration is its own file, idempotent where possible, with a rollback note.
3. After changing schema: regenerate types (`db:types`), update RLS tests, update `docs/SECURITY.md` matrix.
4. When uncertain about a Supabase/Next.js behavior, check the official docs instead of guessing; note the finding in `DECISIONS.md`.
5. Prefer boring, readable code. No premature abstraction, no dead code, no TODOs without an owner tag.

**Definition of done (whole project)**

- [ ] All Section 15 tests pass in CI; RLS meta-test proves every table is protected.
- [ ] An employee on Route A provably cannot see Route B data via UI, REST, RPC, or Realtime.
- [ ] A full simulated trip works: start → live map → ETA → arrive → end → access revoked, with offline/reconnect handled.
- [ ] No secrets in repo; service-role key never reaches the client bundle.
- [ ] Works on a 360 px Android viewport in English and Bangla; installable PWA.
- [ ] `docs/` complete (Architecture, Security, Operations, Decisions, Progress, three user guides).
- [ ] Deployment via Docker works from a clean machine using only the README.
- [ ] Backup + keep-alive workflows configured; restore tested.
- [ ] Final report: what was built, what was deferred, known limitations (background GPS on iOS, ETA without live traffic, free-tier quotas), and the upgrade path.

**First action now:** read the repo (if any), verify the docs listed in Section 0, write `docs/PLAN.md`, then begin Phase 0.
