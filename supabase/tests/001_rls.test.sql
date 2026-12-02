-- Aristo Route — pgTAP RLS/authorization suite.
-- Run with `pnpm db:test` (requires Docker + Supabase CLI).
--
-- Fixtures cover: super admin, in-scope admin, out-of-scope admin, drivers A/B,
-- tracker A, passengers A1/A2/B1, an unassigned employee and anon.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ── fixtures (as postgres; RLS bypassed) ─────────────────────────────────────

insert into public.offices (id, code, name, type) values
  ('90000000-0000-4000-8000-000000000001', 'THEAD', 'Test Head Office', 'head_office'),
  ('90000000-0000-4000-8000-000000000002', 'TBR2', 'Test Branch Two', 'branch')
on conflict (code) do nothing;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'super@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TSUPER","full_name":"Test Super"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'adminin@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TADMININ","full_name":"Test Admin In"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'adminout@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TADMINOUT","full_name":"Test Admin Out"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'drivera@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TDRIVERA","full_name":"Test Driver A"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'driverb@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TDRIVERB","full_name":"Test Driver B"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'trackera@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TTRACKERA","full_name":"Test Tracker A"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000007', 'authenticated', 'authenticated', 'empa1@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TEMPA1","full_name":"Test Employee A1"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000008', 'authenticated', 'authenticated', 'empa2@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TEMPA2","full_name":"Test Employee A2"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000009', 'authenticated', 'authenticated', 'empb1@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TEMPB1","full_name":"Test Employee B1"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-00000000000a', 'authenticated', 'authenticated', 'unassigned@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"employee_code":"TUNASSIGNED","full_name":"Test Unassigned"}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

update public.profiles set role = 'super_admin', home_office_id = '90000000-0000-4000-8000-000000000001', must_change_password = false where id = '10000000-0000-4000-8000-000000000001';
update public.profiles set role = 'transport_admin', home_office_id = '90000000-0000-4000-8000-000000000001', must_change_password = false where id = '10000000-0000-4000-8000-000000000002';
update public.profiles set role = 'transport_admin', home_office_id = '90000000-0000-4000-8000-000000000002', must_change_password = false where id = '10000000-0000-4000-8000-000000000003';
update public.profiles set role = 'driver', must_change_password = false, phone = '+8801700000004' where id = '10000000-0000-4000-8000-000000000004';
update public.profiles set role = 'driver', must_change_password = false, phone = '+8801700000005' where id = '10000000-0000-4000-8000-000000000005';
update public.profiles set must_change_password = false
  where id in (
    '10000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000007',
    '10000000-0000-4000-8000-000000000008',
    '10000000-0000-4000-8000-000000000009',
    '10000000-0000-4000-8000-00000000000a'
  );

insert into public.admin_office_scopes (profile_id, office_id) values
  ('10000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000002')
on conflict do nothing;

insert into public.vehicles (id, registration_number, label, capacity, blocked_seats) values
  ('20000000-0000-4000-8000-000000000001', 'TEST-BUS-A', 'Test Bus A', 30, '{9}'),
  ('20000000-0000-4000-8000-000000000002', 'TEST-BUS-B', 'Test Bus B', 20, '{}')
on conflict (registration_number) do nothing;

insert into public.routes (id, code, name, destination_office_id, direction, status, distance_m) values
  ('30000000-0000-4000-8000-000000000001', 'TEST-A', 'Test Route A', '90000000-0000-4000-8000-000000000001', 'to_office', 'active', 5000),
  ('30000000-0000-4000-8000-000000000002', 'TEST-B', 'Test Route B', '90000000-0000-4000-8000-000000000002', 'to_office', 'active', 4000)
on conflict (code) do nothing;

insert into public.stops (id, route_id, name, latitude, longitude, sequence, offset_min) values
  ('40000000-0000-4000-8000-0000000000a1', '30000000-0000-4000-8000-000000000001', 'A1', 23.8000, 90.3600, 1, 0),
  ('40000000-0000-4000-8000-0000000000a2', '30000000-0000-4000-8000-000000000001', 'A2', 23.7900, 90.3800, 2, 10),
  ('40000000-0000-4000-8000-0000000000a3', '30000000-0000-4000-8000-000000000001', 'A3', 23.7800, 90.4000, 3, 20),
  ('40000000-0000-4000-8000-0000000000b1', '30000000-0000-4000-8000-000000000002', 'B1', 23.7500, 90.3900, 1, 0),
  ('40000000-0000-4000-8000-0000000000b2', '30000000-0000-4000-8000-000000000002', 'B2', 23.7400, 90.4100, 2, 15)
on conflict (id) do nothing;

insert into public.route_schedules (
  id, route_id, label, days_of_week, departure_time, default_vehicle_id,
  default_driver_id, default_tracker_id, valid_from
) values
  ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Test A 07:30', '{1,2,3,4,5,6,7}', '07:30', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000006', current_date - 30),
  ('50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Test B 08:00', '{1,2,3,4,5,6,7}', '08:00', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', null, current_date - 30)
on conflict (id) do nothing;

insert into public.route_assignments (employee_id, schedule_id, pickup_stop_id, seat_number) values
  ('10000000-0000-4000-8000-000000000007', '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-0000000000a2', 5),
  ('10000000-0000-4000-8000-000000000008', '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-0000000000a3', 6),
  ('10000000-0000-4000-8000-000000000009', '50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-0000000000b1', 5)
on conflict do nothing;

insert into public.trips (id, schedule_id, route_id, trip_date, vehicle_id, driver_id, status, planned_start) values
  ('70000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', current_date, '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'scheduled', now() - interval '30 minutes'),
  ('70000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', current_date, '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', 'scheduled', now() - interval '20 minutes')
on conflict (id) do nothing;

insert into public.trip_stops (trip_id, stop_id, sequence, planned_arrival) values
  ('70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-0000000000a1', 1, now() - interval '30 minutes'),
  ('70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-0000000000a2', 2, now() - interval '20 minutes'),
  ('70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-0000000000a3', 3, now() - interval '10 minutes'),
  ('70000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-0000000000b1', 1, now() - interval '20 minutes'),
  ('70000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-0000000000b2', 2, now() - interval '5 minutes')
on conflict do nothing;

insert into public.trip_passengers (trip_id, employee_id, stop_id, seat_number) values
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000007', '40000000-0000-4000-8000-0000000000a2', 5),
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000008', '40000000-0000-4000-8000-0000000000a3', 6),
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000009', '40000000-0000-4000-8000-0000000000b1', 5)
on conflict do nothing;

insert into public.trip_trackers (trip_id, profile_id, granted_by) values
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002')
on conflict do nothing;

-- ── test login helper ────────────────────────────────────────────────────────

create function pg_temp.login(p_uid uuid) returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';
end;
$$;

-- ── meta ─────────────────────────────────────────────────────────────────────

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'every public table has RLS enabled'
);

select is(
  (select count(*)::int from information_schema.role_table_grants
   where grantee = 'anon' and table_schema = 'public'),
  0,
  'anon has no table grants in public'
);

select is(
  has_function_privilege('anon', 'public.get_my_today()', 'execute'),
  false,
  'anon cannot execute read RPCs'
);

select is(
  (select count(*)::int from pg_policies
   where schemaname = 'realtime' and tablename = 'messages' and policyname = 'aristo_trip_topic_read'),
  1,
  'realtime trip-topic read policy exists'
);

select is(
  (select count(*)::int from pg_policies
   where schemaname = 'realtime' and tablename = 'messages' and cmd = 'INSERT'),
  0,
  'clients have no INSERT policy on realtime.messages'
);

-- ── employee isolation ───────────────────────────────────────────────────────

select pg_temp.login('10000000-0000-4000-8000-000000000007');

select is((select count(*)::int from public.trips), 1, 'employee A1 sees exactly their trip');
select is((select count(*)::int from public.trips where id = '70000000-0000-4000-8000-000000000002'), 0, 'employee A1 cannot see route B trip');
select is((select count(*)::int from public.profiles), 1, 'employee A1 sees only their own profile');
select is((select count(*)::int from public.profiles where id = '10000000-0000-4000-8000-000000000004'), 0, 'employee cannot read the driver profile directly');
select is((select count(*)::int from public.trip_passengers), 1, 'employee sees only their own passenger row');
select is((select count(*)::int from public.routes), 1, 'employee sees only their own route');
select is((select count(*)::int from public.stops), 3, 'employee sees only their route stops');
select is((select count(*)::int from public.vehicles), 1, 'employee sees only their bus');
select is((select count(*)::int from public.route_schedules), 1, 'employee sees only their schedule');
select is(public.can_view_trip('70000000-0000-4000-8000-000000000001'), true, 'can_view_trip true for own trip');
select is(public.can_view_trip('70000000-0000-4000-8000-000000000002'), false, 'can_view_trip false for another route');
select is(public.can_receive_trip_topic('trip:70000000-0000-4000-8000-000000000001'), true, 'employee may subscribe to own trip topic');
select is(public.can_receive_trip_topic('trip:70000000-0000-4000-8000-000000000002'), false, 'employee may not subscribe to another route topic');
select is(public.can_receive_trip_topic('not-a-trip'), false, 'malformed topics are denied');
select is(public.get_my_today() #>> '{trips,0,driver,phone}', '+8801700000004', 'trip card exposes driver phone to its passenger');
select throws_ok(
  'select public.get_my_trip(''70000000-0000-4000-8000-000000000002'')',
  'P0002', null,
  'get_my_trip uses the same not-found error for another route'
);

-- Self-service escalation attempts.
select throws_ok(
  'update public.profiles set role = ''super_admin'' where id = ''10000000-0000-4000-8000-000000000007''',
  '42501', null,
  'employee cannot update their own role'
);
select throws_ok(
  'update public.profiles set is_active = false where id = ''10000000-0000-4000-8000-000000000007''',
  '42501', null,
  'employee cannot deactivate themselves'
);
select is_empty(
  'update public.route_assignments set seat_number = 20 where employee_id = ''10000000-0000-4000-8000-000000000007'' returning id',
  'employee cannot change their own seat'
);
select throws_ok(
  'update public.trips set status = ''completed'' where id = ''70000000-0000-4000-8000-000000000001''',
  '42501', null,
  'client has no UPDATE grant on trips'
);
select throws_ok(
  'select public.generate_trips(current_date + 1, current_date + 1)',
  '42501', null,
  'employee cannot generate trips'
);
select throws_ok(
  'select public.get_trip_manifest(''70000000-0000-4000-8000-000000000001'')',
  'P0002', null,
  'passenger cannot read the manifest RPC'
);

reset role;

-- ── admin scope ──────────────────────────────────────────────────────────────

select pg_temp.login('10000000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.trips), 1, 'in-scope admin sees only their office trip');
select is((select count(*)::int from public.trips where id = '70000000-0000-4000-8000-000000000002'), 0, 'in-scope admin cannot see out-of-scope trip');
select is(public.can_view_trip('70000000-0000-4000-8000-000000000002'), false, 'out-of-scope trip hidden from admin');
select is(public.can_receive_trip_topic('trip:70000000-0000-4000-8000-000000000001'), true, 'in-scope admin may subscribe');
select is(public.get_trip_manifest('70000000-0000-4000-8000-000000000001') -> 0 ->> 'phone', null, 'manifest hides phone by default');
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.trips), 1, 'out-of-scope admin sees only their own trip');
select is(public.can_view_trip('70000000-0000-4000-8000-000000000001'), false, 'out-of-scope admin denied trip A');
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.trips), 2, 'super admin sees every trip');
reset role;

-- ── drivers & trackers ──────────────────────────────────────────────────────

select pg_temp.login('10000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.trips), 1, 'driver A sees only their trip');
select is((select count(*)::int from public.trip_passengers), 2, 'driver A sees the full manifest');
select is((select count(*)::int from public.profiles), 1, 'driver A sees only their own profile');
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000005');
select is(public.can_view_trip('70000000-0000-4000-8000-000000000001'), false, 'driver B denied trip A');
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000006');
select is(public.can_view_trip('70000000-0000-4000-8000-000000000001'), true, 'tracker may view assigned trip');
select is(public.can_operate_trip('70000000-0000-4000-8000-000000000001'), false, 'tracker cannot operate lifecycle');
reset role;

select pg_temp.login('10000000-0000-4000-8000-00000000000a');
select is((select count(*)::int from public.trips), 0, 'unassigned employee sees no trips');
reset role;

-- ── seat allocation integrity ───────────────────────────────────────────────

select pg_temp.login('10000000-0000-4000-8000-000000000002');

select lives_ok(
  'select public.assign_seat(
     ''50000000-0000-4000-8000-000000000001'',
     ''10000000-0000-4000-8000-00000000000a'',
     ''40000000-0000-4000-8000-0000000000a1'',
     8)',
  'admin can assign a free seat'
);

select throws_ok(
  'select public.assign_seat(
     ''50000000-0000-4000-8000-000000000001'',
     ''10000000-0000-4000-8000-000000000008'',
     ''40000000-0000-4000-8000-0000000000a1'',
     8)',
  '23505', null,
  'duplicate seat on a schedule is rejected'
);

select throws_ok(
  'select public.assign_seat(
     ''50000000-0000-4000-8000-000000000001'',
     ''10000000-0000-4000-8000-000000000009'',
     ''40000000-0000-4000-8000-0000000000a1'',
     99)',
  '22023', null,
  'seat beyond capacity is rejected'
);

select throws_ok(
  'select public.assign_seat(
     ''50000000-0000-4000-8000-000000000001'',
     ''10000000-0000-4000-8000-000000000009'',
     ''40000000-0000-4000-8000-0000000000a1'',
     9)',
  '22023', null,
  'blocked seat is rejected'
);

select throws_ok(
  'select public.assign_seat(
     ''50000000-0000-4000-8000-000000000001'',
     ''10000000-0000-4000-8000-000000000009'',
     ''40000000-0000-4000-8000-0000000000b1'',
     10)',
  '22023', null,
  'pickup stop from another route is rejected'
);

select throws_ok(
  'select public.admin_set_employee_role(
     ''10000000-0000-4000-8000-00000000000a'', ''driver'')',
  '42501', null,
  'transport admin cannot change roles'
);

reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000007');
select throws_ok(
  'select public.assign_seat(
     ''50000000-0000-4000-8000-000000000001'',
     ''10000000-0000-4000-8000-000000000007'',
     ''40000000-0000-4000-8000-0000000000a1'',
     10)',
  '42501', null,
  'employee cannot assign seats'
);
reset role;

-- ── location reporting + realtime ───────────────────────────────────────────

update public.trips
  set status = 'in_progress', started_at = now() - interval '5 minutes'
  where id = '70000000-0000-4000-8000-000000000001';

select pg_temp.login('10000000-0000-4000-8000-000000000007');
select is(public.can_view_trip_live('70000000-0000-4000-8000-000000000001'), true, 'passenger sees live data while active');
select throws_ok(
  'select public.report_location(''70000000-0000-4000-8000-000000000001'', 23.8, 90.36)',
  '42501', null,
  'passenger cannot report location'
);
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000004');
select lives_ok(
  'select public.report_location(''70000000-0000-4000-8000-000000000001'', 23.806, 90.365, 8, 90, 12)',
  'driver can report the vehicle location'
);
select is(
  round((select latitude from public.trip_live_state where trip_id = '70000000-0000-4000-8000-000000000001')::numeric, 3),
  23.806::numeric,
  'live state stores the reported latitude'
);
select throws_ok(
  'select public.report_location(''70000000-0000-4000-8000-000000000002'', 23.8, 90.36)',
  '42501', null,
  'driver cannot report another driver''s trip'
);
select throws_ok(
  'select public.report_location(''70000000-0000-4000-8000-000000000001'', 999, 90.36)',
  '22023', null,
  'invalid coordinates are rejected'
);
select lives_ok(
  'select public.report_location_batch(
     ''70000000-0000-4000-8000-000000000001'',
     ''[{"lat":23.807,"lng":90.366,"speed":7},{"lat":999,"lng":0},{"lat":23.808,"lng":90.367}]''::jsonb)',
  'batch flush accepts valid points and drops corrupt ones'
);
select throws_ok(
  'select public.report_location_batch(
     ''70000000-0000-4000-8000-000000000001'',
     ''[]''::jsonb)',
  '22023', null,
  'empty batch is rejected'
);
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000006');
select lives_ok(
  'select public.report_location(''70000000-0000-4000-8000-000000000001'', 23.809, 90.368, 6, 80, 20)',
  'active tracker can report the vehicle location'
);
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000007');
select is((select count(*)::int from public.trip_live_state), 1, 'passenger sees live state for own active trip');
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000009');
select is((select count(*)::int from public.trip_live_state), 0, 'other route passenger sees no live state');
reset role;

-- Tracker revocation takes effect immediately.
select pg_temp.login('10000000-0000-4000-8000-000000000002');
select lives_ok(
  'select public.revoke_trip_tracker(
     ''70000000-0000-4000-8000-000000000001'',
     ''10000000-0000-4000-8000-000000000006'')',
  'admin can revoke a tracker'
);
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000006');
select is(public.can_view_trip('70000000-0000-4000-8000-000000000001'), false, 'revoked tracker loses trip access');
select throws_ok(
  'select public.report_location(''70000000-0000-4000-8000-000000000001'', 23.81, 90.37)',
  '42501', null,
  'revoked tracker cannot report location'
);
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000002');
select lives_ok(
  'select public.grant_trip_tracker(
     ''70000000-0000-4000-8000-000000000001'',
     ''10000000-0000-4000-8000-000000000006'')',
  'admin can re-grant a tracker'
);
reset role;

-- End trip: live state removed, topic denied, further reports rejected.
select pg_temp.login('10000000-0000-4000-8000-000000000004');
select lives_ok(
  'select public.end_trip(''70000000-0000-4000-8000-000000000001'')',
  'driver can end the trip'
);
select is((select count(*)::int from public.trip_live_state), 0, 'end_trip deletes live state');
select throws_ok(
  'select public.report_location(''70000000-0000-4000-8000-000000000001'', 23.81, 90.37)',
  'P0001', null,
  'completed trip rejects location reports'
);
select is(public.can_view_trip_live('70000000-0000-4000-8000-000000000001'), false, 'completed trip is no longer live');
reset role;

select pg_temp.login('10000000-0000-4000-8000-000000000007');
select is(public.can_view_trip('70000000-0000-4000-8000-000000000001'), true, 'passenger keeps their trip history');
select is(public.get_my_trip('70000000-0000-4000-8000-000000000001') -> 'live', 'null'::jsonb, 'completed trip card has no live block');
select is(public.can_receive_trip_topic('trip:70000000-0000-4000-8000-000000000001'), false, 'completed trip topic is denied');
reset role;

-- ── trip generation ─────────────────────────────────────────────────────────

select pg_temp.login('10000000-0000-4000-8000-000000000002');
select is(
  public.generate_trips(current_date + 1, current_date + 1),
  1,
  'in-scope admin generates only their office schedule'
);
select is(
  (select count(*)::int from public.trips where trip_date = current_date + 1),
  1,
  'generated trip is visible to the in-scope admin'
);
reset role;

-- ── anon ────────────────────────────────────────────────────────────────────

set local role anon;

select throws_ok('select count(*) from public.trips', '42501', null, 'anon cannot read trips');
select throws_ok('select count(*) from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok('select public.get_my_today()', '42501', null, 'anon cannot call RPCs');

reset role;

select * from finish();
rollback;
