-- Aristo Route — DEMO DATA. Never run in production.
-- All names, vehicles, coordinates and credentials are fictional.
-- Set EMPLOYEE_LOGIN_EMAIL_DOMAIN=demo.local when using this file, then sign in with
-- APL1000 / DemoPass123! (super admin) or APL3001 / DemoPass123! (employee).

-- Safety: refuse to load fake accounts into a database that already has real users.
do $$
begin
  if exists (
    select 1 from auth.users
    where email is not null
      and email not like '%@demo.local'
  ) then
    raise exception 'Refusing to load demo data: non-demo auth users already exist. Use a dedicated dev/demo project.';
  end if;
end $$;

begin;

insert into public.offices (id, code, name, name_bn, type, latitude, longitude) values
  ('11111111-1111-4111-8111-111111111111', 'DEMO', 'Demo Branch Office', 'ডেমো শাখা', 'branch', 23.7800, 90.4000)
on conflict (code) do nothing;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0', 'authenticated', 'authenticated',
   'apl1000@demo.local', crypt('DemoPass123!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"employee_code":"APL1000","full_name":"Demo Super Admin"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'authenticated', 'authenticated',
   'apl1001@demo.local', crypt('DemoPass123!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"employee_code":"APL1001","full_name":"Demo Transport Admin"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'authenticated', 'authenticated',
   'apl2001@demo.local', crypt('DemoPass123!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"employee_code":"APL2001","full_name":"Demo Driver One"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'authenticated', 'authenticated',
   'apl3001@demo.local', crypt('DemoPass123!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"employee_code":"APL3001","full_name":"Demo Employee One"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', 'authenticated', 'authenticated',
   'apl3002@demo.local', crypt('DemoPass123!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"employee_code":"APL3002","full_name":"Demo Employee Two"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', 'authenticated', 'authenticated',
   'apl3003@demo.local', crypt('DemoPass123!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"employee_code":"APL3003","full_name":"Demo Employee Three"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6', 'authenticated', 'authenticated',
   'apl3004@demo.local', crypt('DemoPass123!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"employee_code":"APL3004","full_name":"Demo Tracker"}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

-- GoTrue expects an email identity as well as the auth user. Some hosted versions reject
-- password sign-in when the identity row is missing, even though the password hash is valid.
insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(),
  u.id,
  u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email',
  now(), now(), now()
from auth.users u
where u.email like '%@demo.local'
on conflict do nothing;

update public.profiles set role = 'super_admin', home_office_id = '11111111-1111-4111-8111-111111111111',
  must_change_password = false, full_name = 'Demo Super Admin'
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0';
update public.profiles set role = 'transport_admin', home_office_id = '11111111-1111-4111-8111-111111111111',
  must_change_password = false, full_name = 'Demo Transport Admin'
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
update public.profiles set role = 'driver', home_office_id = '11111111-1111-4111-8111-111111111111',
  must_change_password = false, full_name = 'Demo Driver One', phone = '+8801700000001'
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
update public.profiles set must_change_password = false
  where id in (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6'
  );

insert into public.admin_office_scopes (profile_id, office_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111')
on conflict do nothing;

insert into public.drivers (profile_id, license_number, emergency_contact)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'DEMO-DL-0001', '+8801700000099')
on conflict (profile_id) do nothing;

insert into public.vehicles (id, registration_number, label, type, capacity, blocked_seats) values
  ('22222222-2222-4222-8222-222222222222', 'DEMO-BUS-01', 'Demo Bus 01', 'bus', 40, '{1,2}'),
  ('22222222-2222-4222-8222-222222222223', 'DEMO-BUS-02', 'Demo Bus 02', 'microbus', 24, '{1}')
on conflict (registration_number) do nothing;

insert into public.routes (
  id, code, name, destination_office_id, direction, status, geometry, distance_m,
  geometry_source, geometry_updated_at
) values (
  '33333333-3333-4333-8333-333333333333',
  'DEMO-01',
  'Demo Route — Mirpur to Head Office',
  (select id from public.offices where code = 'HEAD'),
  'to_office',
  'active',
  '{"type":"LineString","coordinates":[[90.3650,23.8060],[90.3740,23.8040],[90.3860,23.8000],[90.3990,23.7920],[90.4125,23.7850]]}'::jsonb,
  7200,
  'straight_line',
  now()
)
on conflict (code) do nothing;

insert into public.stops (id, route_id, name, name_bn, latitude, longitude, sequence, offset_min, dwell_s, leg_distance_m, leg_duration_s) values
  ('44444444-4444-4444-8444-444444444441', '33333333-3333-4333-8333-333333333333', 'Demo Stop Mirpur', 'ডেমো স্টপ মিরপুর', 23.8060, 90.3650, 1, 0, 30, 0, 0),
  ('44444444-4444-4444-8444-444444444442', '33333333-3333-4333-8333-333333333333', 'Demo Stop Kazipara', 'ডেমো স্টপ কাজীপাড়া', 23.8040, 90.3740, 2, 10, 30, 1050, 180),
  ('44444444-4444-4444-8444-444444444443', '33333333-3333-4333-8333-333333333333', 'Demo Stop Shewrapara', 'ডেমো স্টপ শেওড়াপাড়া', 23.8000, 90.3860, 3, 20, 30, 1350, 240),
  ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', 'Demo Stop Agargaon', 'ডেমো স্টপ আগারগাঁও', 23.7920, 90.3990, 4, 30, 30, 1450, 240),
  ('44444444-4444-4444-8444-444444444445', '33333333-3333-4333-8333-333333333333', 'Demo Stop Head Office', 'ডেমো স্টপ হেড অফিস', 23.7850, 90.4125, 5, 45, 60, 1650, 300)
on conflict (id) do nothing;

insert into public.route_schedules (
  id, route_id, label, days_of_week, departure_time, default_vehicle_id,
  default_driver_id, default_tracker_id, valid_from, is_active
) values (
  '55555555-5555-4555-8555-555555555555',
  '33333333-3333-4333-8333-333333333333',
  'Demo Morning 07:30',
  '{6,7,1,2,3,4}',
  '07:30',
  '22222222-2222-4222-8222-222222222222',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6',
  (now() at time zone 'Asia/Dhaka')::date,
  true
)
on conflict (id) do nothing;

insert into public.route_assignments (employee_id, schedule_id, pickup_stop_id, seat_number) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', '55555555-5555-4555-8555-555555555555', '44444444-4444-4444-8444-444444444442', 5),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', '55555555-5555-4555-8555-555555555555', '44444444-4444-4444-8444-444444444443', 6),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', '55555555-5555-4555-8555-555555555555', '44444444-4444-4444-8444-444444444444', 7)
on conflict do nothing;

select public.generate_trips();

commit;
