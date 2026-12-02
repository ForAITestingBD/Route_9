-- Aristo Route — row level security.
-- Policy: every public table has RLS enabled; `anon` has no table grants and no policy.
-- Writes to trips/location/realtime are RPC-only; the grants below deliberately allow
-- SELECT only on those tables.

alter table public.offices enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_office_scopes enable row level security;
alter table public.vehicles enable row level security;
alter table public.drivers enable row level security;
alter table public.routes enable row level security;
alter table public.stops enable row level security;
alter table public.route_schedules enable row level security;
alter table public.route_assignments enable row level security;
alter table public.holidays enable row level security;
alter table public.trips enable row level security;
alter table public.trip_stops enable row level security;
alter table public.trip_passengers enable row level security;
alter table public.trip_trackers enable row level security;
alter table public.trip_live_state enable row level security;
alter table public.trip_location_history enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_settings enable row level security;
alter table public.push_subscriptions enable row level security;

-- ── offices ─────────────────────────────────────────────────────────────────

drop policy if exists offices_read on public.offices;
create policy offices_read on public.offices
  for select to authenticated using (true);

drop policy if exists offices_admin_write on public.offices;
create policy offices_admin_write on public.offices
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── profiles ────────────────────────────────────────────────────────────────

drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── admin scopes ────────────────────────────────────────────────────────────

drop policy if exists admin_scopes_read on public.admin_office_scopes;
create policy admin_scopes_read on public.admin_office_scopes
  for select to authenticated
  using (profile_id = (select auth.uid()) or public.is_admin());

drop policy if exists admin_scopes_super_write on public.admin_office_scopes;
create policy admin_scopes_super_write on public.admin_office_scopes
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ── vehicles ────────────────────────────────────────────────────────────────

drop policy if exists vehicles_read on public.vehicles;
create policy vehicles_read on public.vehicles
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.route_assignments ra
      join public.route_schedules rs on rs.id = ra.schedule_id
      where ra.employee_id = (select auth.uid())
        and ra.status = 'active'
        and rs.default_vehicle_id = vehicles.id
    )
    or exists (
      select 1 from public.trips t
      where t.vehicle_id = vehicles.id and public.can_view_trip(t.id)
    )
  );

drop policy if exists vehicles_admin_write on public.vehicles;
create policy vehicles_admin_write on public.vehicles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── drivers ─────────────────────────────────────────────────────────────────

drop policy if exists drivers_read on public.drivers;
create policy drivers_read on public.drivers
  for select to authenticated
  using (profile_id = (select auth.uid()) or public.is_admin());

drop policy if exists drivers_admin_write on public.drivers;
create policy drivers_admin_write on public.drivers
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── routes & stops ──────────────────────────────────────────────────────────

drop policy if exists routes_read on public.routes;
create policy routes_read on public.routes
  for select to authenticated
  using (public.can_view_route(id));

drop policy if exists routes_admin_write on public.routes;
create policy routes_admin_write on public.routes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists stops_read on public.stops;
create policy stops_read on public.stops
  for select to authenticated
  using (public.can_view_route(route_id));

drop policy if exists stops_admin_write on public.stops;
create policy stops_admin_write on public.stops
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── schedules & assignments ─────────────────────────────────────────────────

drop policy if exists schedules_read on public.route_schedules;
create policy schedules_read on public.route_schedules
  for select to authenticated
  using (
    public.is_admin()
    or default_driver_id = (select auth.uid())
    or default_tracker_id = (select auth.uid())
    or exists (
      select 1 from public.route_assignments ra
      where ra.schedule_id = route_schedules.id
        and ra.employee_id = (select auth.uid())
        and ra.status = 'active'
    )
    or exists (
      select 1 from public.trips t
      where t.schedule_id = route_schedules.id and public.can_view_trip(t.id)
    )
  );

drop policy if exists schedules_admin_write on public.route_schedules;
create policy schedules_admin_write on public.route_schedules
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists assignments_read on public.route_assignments;
create policy assignments_read on public.route_assignments
  for select to authenticated
  using (employee_id = (select auth.uid()) or public.is_admin());

drop policy if exists assignments_admin_write on public.route_assignments;
create policy assignments_admin_write on public.route_assignments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── holidays ────────────────────────────────────────────────────────────────

drop policy if exists holidays_read on public.holidays;
create policy holidays_read on public.holidays
  for select to authenticated using (true);

drop policy if exists holidays_admin_write on public.holidays;
create policy holidays_admin_write on public.holidays
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── trips ───────────────────────────────────────────────────────────────────

drop policy if exists trips_read on public.trips;
create policy trips_read on public.trips
  for select to authenticated
  using (public.can_view_trip(id));

drop policy if exists trip_stops_read on public.trip_stops;
create policy trip_stops_read on public.trip_stops
  for select to authenticated
  using (public.can_view_trip(trip_id));

drop policy if exists trip_passengers_read on public.trip_passengers;
create policy trip_passengers_read on public.trip_passengers
  for select to authenticated
  using (
    employee_id = (select auth.uid())
    or public.can_manage_trip(trip_id)
  );

drop policy if exists trip_trackers_read on public.trip_trackers;
create policy trip_trackers_read on public.trip_trackers
  for select to authenticated
  using (
    profile_id = (select auth.uid())
    or public.can_manage_trip(trip_id)
  );

drop policy if exists trip_live_read on public.trip_live_state;
create policy trip_live_read on public.trip_live_state
  for select to authenticated
  using (public.can_view_trip_live(trip_id));

drop policy if exists trip_history_admin_read on public.trip_location_history;
create policy trip_history_admin_read on public.trip_location_history
  for select to authenticated
  using (public.is_admin() and public.can_view_trip(trip_id));

-- ── notifications ───────────────────────────────────────────────────────────

drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ── audit log ───────────────────────────────────────────────────────────────

drop policy if exists audit_read on public.audit_logs;
create policy audit_read on public.audit_logs
  for select to authenticated
  using (public.is_admin());

-- ── settings ────────────────────────────────────────────────────────────────

drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings
  for select to authenticated using (true);

drop policy if exists settings_super_write on public.app_settings;
create policy settings_super_write on public.app_settings
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ── push subscriptions ──────────────────────────────────────────────────────

drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ── grants ──────────────────────────────────────────────────────────────────
-- `anon` gets nothing. `authenticated` gets SELECT everywhere and DML only on
-- master data (RLS still decides) plus narrowly-scoped self-service columns.

revoke all on schema public from anon;
revoke all on all tables in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke all on all functions in schema public from anon, public;

grant usage on schema public to anon, authenticated, service_role;

grant select on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant insert, update, delete on
  public.offices, public.vehicles, public.drivers, public.routes, public.stops,
  public.route_schedules, public.route_assignments, public.holidays,
  public.admin_office_scopes, public.push_subscriptions
  to authenticated;

grant update (phone, preferred_language) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant insert, update, delete on public.app_settings to authenticated;
