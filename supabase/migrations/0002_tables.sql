-- Aristo Route — core schema.
-- Conventions: uuid PKs, timestamptz UTC, soft-delete master data via is_active,
-- explicit ON DELETE behaviour, CHECK constraints for integrity.

create table if not exists public.offices (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{1,15}$'),
  name text not null check (length(trim(name)) between 2 and 120),
  name_bn text,
  type public.office_type not null default 'other',
  address text,
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  geofence_radius_m integer not null default 300 check (geofence_radius_m between 25 and 5000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offices_both_coords check ((latitude is null) = (longitude is null))
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  employee_code text not null unique check (length(employee_code) between 2 and 32),
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  full_name_bn text,
  phone text check (phone is null or phone ~ '^[+0-9 ()-]{6,24}$'),
  role public.app_role not null default 'employee',
  home_office_id uuid references public.offices (id) on delete set null,
  department text,
  designation text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'bn')),
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  consent_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_home_office_idx on public.profiles (home_office_id);
create index if not exists profiles_role_idx on public.profiles (role) where is_active;

create table if not exists public.admin_office_scopes (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  office_id uuid not null references public.offices (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, office_id)
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  registration_number text not null unique check (length(trim(registration_number)) between 3 and 32),
  label text not null check (length(trim(label)) between 1 and 80),
  type public.vehicle_type not null default 'bus',
  capacity integer not null check (capacity between 1 and 120),
  seat_layout jsonb not null default '{}'::jsonb,
  blocked_seats integer[] not null default '{}'::integer[],
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.drivers (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  license_number text,
  license_expiry date,
  emergency_contact text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.routes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{1,23}$'),
  name text not null check (length(trim(name)) between 2 and 120),
  name_bn text,
  destination_office_id uuid not null references public.offices (id) on delete restrict,
  direction public.route_direction not null default 'to_office',
  status public.route_status not null default 'draft',
  geometry jsonb,
  distance_m integer check (distance_m is null or distance_m >= 0),
  color text not null default '#0f766e' check (color ~ '^#[0-9a-fA-F]{6}$'),
  geometry_source public.geometry_source not null default 'straight_line',
  geometry_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists routes_destination_office_idx on public.routes (destination_office_id);
create index if not exists routes_status_idx on public.routes (status);

create table if not exists public.stops (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  name_bn text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  sequence integer not null check (sequence between 1 and 200),
  offset_min integer not null default 0 check (offset_min between 0 and 1440),
  dwell_s integer not null default 30 check (dwell_s between 0 and 3600),
  leg_distance_m integer check (leg_distance_m is null or leg_distance_m >= 0),
  leg_duration_s integer check (leg_duration_s is null or leg_duration_s >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (route_id, sequence)
);
create index if not exists stops_route_idx on public.stops (route_id);

create table if not exists public.route_schedules (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes (id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 80),
  days_of_week integer[] not null check (
    cardinality(days_of_week) between 1 and 7
    and days_of_week <@ array[1, 2, 3, 4, 5, 6, 7]::integer[]
  ),
  departure_time time not null,
  default_vehicle_id uuid references public.vehicles (id) on delete set null,
  default_driver_id uuid references public.profiles (id) on delete set null,
  default_tracker_id uuid references public.profiles (id) on delete set null,
  valid_from date not null default (now() at time zone 'Asia/Dhaka')::date,
  valid_to date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_to is null or valid_to >= valid_from)
);
create index if not exists route_schedules_route_idx on public.route_schedules (route_id);
create index if not exists route_schedules_driver_idx on public.route_schedules (default_driver_id);

create table if not exists public.route_assignments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles (id) on delete cascade,
  schedule_id uuid not null references public.route_schedules (id) on delete cascade,
  pickup_stop_id uuid not null references public.stops (id) on delete restrict,
  seat_number integer not null check (seat_number between 1 and 120),
  status public.assignment_status not null default 'active',
  effective_from date not null default (now() at time zone 'Asia/Dhaka')::date,
  effective_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);
create unique index if not exists route_assignments_active_seat
  on public.route_assignments (schedule_id, seat_number) where status = 'active';
create unique index if not exists route_assignments_active_employee
  on public.route_assignments (employee_id, schedule_id) where status = 'active';
create index if not exists route_assignments_employee_idx on public.route_assignments (employee_id);
create index if not exists route_assignments_schedule_idx on public.route_assignments (schedule_id);
create index if not exists route_assignments_stop_idx on public.route_assignments (pickup_stop_id);

create table if not exists public.holidays (
  date date primary key,
  label text not null default 'Holiday',
  created_at timestamptz not null default now()
);

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid references public.route_schedules (id) on delete set null,
  route_id uuid not null references public.routes (id) on delete restrict,
  trip_date date not null,
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  driver_id uuid not null references public.profiles (id) on delete restrict,
  status public.trip_status not null default 'scheduled',
  planned_start timestamptz not null,
  started_at timestamptz,
  ended_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (schedule_id, trip_date),
  check (ended_at is null or started_at is null or ended_at >= started_at),
  check (status <> 'cancelled' or cancel_reason is not null)
);
create index if not exists trips_date_idx on public.trips (trip_date);
create index if not exists trips_status_idx on public.trips (status) where status in ('scheduled', 'in_progress', 'paused');
create index if not exists trips_route_idx on public.trips (route_id);
create index if not exists trips_driver_idx on public.trips (driver_id);
create index if not exists trips_vehicle_idx on public.trips (vehicle_id);

create table if not exists public.trip_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  stop_id uuid not null references public.stops (id) on delete restrict,
  sequence integer not null check (sequence between 1 and 200),
  planned_arrival timestamptz not null,
  actual_arrival timestamptz,
  actual_departure timestamptz,
  status public.trip_stop_status not null default 'pending',
  unique (trip_id, sequence),
  unique (trip_id, stop_id)
);
create index if not exists trip_stops_trip_idx on public.trip_stops (trip_id);

create table if not exists public.trip_passengers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  employee_id uuid not null references public.profiles (id) on delete cascade,
  stop_id uuid not null references public.stops (id) on delete restrict,
  seat_number integer not null check (seat_number between 1 and 120),
  status public.passenger_status not null default 'expected',
  boarded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (trip_id, employee_id),
  unique (trip_id, seat_number)
);
create index if not exists trip_passengers_employee_idx on public.trip_passengers (employee_id);
create index if not exists trip_passengers_trip_idx on public.trip_passengers (trip_id);
create index if not exists trip_passengers_stop_idx on public.trip_passengers (stop_id);

create table if not exists public.trip_trackers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index if not exists trip_trackers_active_unique
  on public.trip_trackers (trip_id, profile_id) where revoked_at is null;
create index if not exists trip_trackers_profile_idx on public.trip_trackers (profile_id);

create table if not exists public.trip_live_state (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  speed_mps double precision check (speed_mps is null or speed_mps between 0 and 120),
  heading_deg double precision check (heading_deg is null or heading_deg between 0 and 360),
  accuracy_m double precision check (accuracy_m is null or accuracy_m between 0 and 5000),
  recorded_at timestamptz not null default now(),
  reported_by uuid references public.profiles (id) on delete set null,
  last_breadcrumb_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.trip_location_history (
  id bigserial primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  speed_mps double precision,
  recorded_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists trip_location_history_trip_time_idx
  on public.trip_location_history (trip_id, recorded_at desc);
create index if not exists trip_location_history_recorded_idx
  on public.trip_location_history (recorded_at);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.audit_logs (
  id bigserial primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
