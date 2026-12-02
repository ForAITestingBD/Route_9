-- Aristo Route — seat allocation and admin-managed employee records.
-- Standing allocations are validated here; generated trips snapshot them.

create or replace function public.assign_seat(
  p_schedule_id uuid,
  p_employee_id uuid,
  p_pickup_stop_id uuid,
  p_seat_number integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule public.route_schedules%rowtype;
  v_route public.routes%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_stop_route uuid;
  v_assignment_id uuid;
  v_existing_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select s.* into v_schedule from public.route_schedules s where s.id = p_schedule_id;
  if not found then
    raise exception 'Schedule not found' using errcode = 'P0002';
  end if;
  if not v_schedule.is_active then
    raise exception 'This schedule is inactive' using errcode = '22023';
  end if;

  select r.* into v_route from public.routes r where r.id = v_schedule.route_id;
  if not found then
    raise exception 'Route not found' using errcode = 'P0002';
  end if;

  if not public.admin_can_access_office(v_route.destination_office_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if v_schedule.default_vehicle_id is null then
    raise exception 'Assign a default vehicle to this schedule first' using errcode = '22023';
  end if;
  select v.* into v_vehicle
  from public.vehicles v
  where v.id = v_schedule.default_vehicle_id and v.is_active;
  if not found then
    raise exception 'The schedule vehicle is unavailable' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_employee_id and p.is_active and p.role = 'employee'
  ) then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;

  select s.route_id into v_stop_route from public.stops s where s.id = p_pickup_stop_id;
  if v_stop_route is null or v_stop_route <> v_route.id then
    raise exception 'Pickup stop does not belong to this route' using errcode = '22023';
  end if;

  if p_seat_number < 1 or p_seat_number > v_vehicle.capacity then
    raise exception 'Seat % is outside this vehicle''s capacity', p_seat_number
      using errcode = '22023';
  end if;
  if p_seat_number = any (v_vehicle.blocked_seats) then
    raise exception 'Seat % is blocked on this vehicle', p_seat_number using errcode = '22023';
  end if;

  select ra.id into v_existing_id
  from public.route_assignments ra
  where ra.schedule_id = p_schedule_id
    and ra.employee_id = p_employee_id
    and ra.status = 'active';

  if exists (
    select 1 from public.route_assignments ra
    where ra.schedule_id = p_schedule_id
      and ra.seat_number = p_seat_number
      and ra.status = 'active'
      and ra.employee_id <> p_employee_id
  ) then
    raise exception 'Seat % is already allocated on this schedule', p_seat_number
      using errcode = '23505';
  end if;

  -- One active booking per employee per route direction.
  if exists (
    select 1
    from public.route_assignments ra
    join public.route_schedules rs on rs.id = ra.schedule_id
    join public.routes r2 on r2.id = rs.route_id
    where ra.employee_id = p_employee_id
      and ra.status = 'active'
      and ra.id <> coalesce(v_existing_id, '00000000-0000-0000-0000-000000000000'::uuid)
      and r2.direction = v_route.direction
  ) then
    raise exception 'This employee already has a seat in the same direction' using errcode = '23505';
  end if;

  if v_existing_id is not null then
    update public.route_assignments ra
      set pickup_stop_id = p_pickup_stop_id,
          seat_number = p_seat_number,
          effective_from = least(ra.effective_from, (now() at time zone 'Asia/Dhaka')::date)
      where ra.id = v_existing_id
      returning ra.id into v_assignment_id;
  else
    insert into public.route_assignments (
      employee_id, schedule_id, pickup_stop_id, seat_number, effective_from
    )
    values (
      p_employee_id, p_schedule_id, p_pickup_stop_id, p_seat_number,
      (now() at time zone 'Asia/Dhaka')::date
    )
    returning id into v_assignment_id;
  end if;

  return v_assignment_id;
end;
$$;

create or replace function public.remove_assignment(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  update public.route_assignments ra
    set status = 'ended',
        effective_to = (now() at time zone 'Asia/Dhaka')::date
    where ra.id = p_assignment_id and ra.status = 'active';

  if not found then
    raise exception 'Assignment not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ── employees ────────────────────────────────────────────────────────────────

create or replace function public.admin_update_employee(
  p_profile_id uuid,
  p_full_name text,
  p_full_name_bn text,
  p_phone text,
  p_department text,
  p_designation text,
  p_home_office_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.profiles%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select p.* into v_target from public.profiles p where p.id = p_profile_id;
  if not found then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;
  if v_target.role in ('super_admin', 'transport_admin') and not public.is_super_admin() then
    raise exception 'Only a super admin can modify an admin account' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception 'Full name is required' using errcode = '22023';
  end if;

  update public.profiles p
    set full_name = trim(p_full_name),
        full_name_bn = nullif(trim(coalesce(p_full_name_bn, '')), ''),
        phone = nullif(trim(coalesce(p_phone, '')), ''),
        department = nullif(trim(coalesce(p_department, '')), ''),
        designation = nullif(trim(coalesce(p_designation, '')), ''),
        home_office_id = p_home_office_id
    where p.id = p_profile_id;
end;
$$;

create or replace function public.admin_set_employee_role(
  p_profile_id uuid,
  p_role public.app_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.profiles%rowtype;
begin
  if not public.is_super_admin() then
    raise exception 'Only a super admin can change roles' using errcode = '42501';
  end if;
  if p_profile_id = (select auth.uid()) then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;

  select p.* into v_target from public.profiles p where p.id = p_profile_id;
  if not found then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;

  update public.profiles p set role = p_role where p.id = p_profile_id;

  if p_role = 'driver' then
    insert into public.drivers (profile_id) values (p_profile_id)
    on conflict (profile_id) do nothing;
  end if;
end;
$$;

create or replace function public.admin_set_employee_active(
  p_profile_id uuid,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.profiles%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_profile_id = (select auth.uid()) then
    raise exception 'You cannot change your own status' using errcode = '42501';
  end if;

  select p.* into v_target from public.profiles p where p.id = p_profile_id;
  if not found then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;
  if v_target.role in ('super_admin', 'transport_admin') and not public.is_super_admin() then
    raise exception 'Only a super admin can modify an admin account' using errcode = '42501';
  end if;

  update public.profiles p set is_active = p_active where p.id = p_profile_id;

  if not p_active then
    update public.route_assignments ra
      set status = 'ended', effective_to = (now() at time zone 'Asia/Dhaka')::date
      where ra.employee_id = p_profile_id and ra.status = 'active';
    update public.trip_trackers tt
      set revoked_at = now()
      where tt.profile_id = p_profile_id and tt.revoked_at is null;
  end if;
end;
$$;

create or replace function public.admin_require_password_change(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.profiles%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select p.* into v_target from public.profiles p where p.id = p_profile_id;
  if not found then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;
  if v_target.role in ('super_admin', 'transport_admin') and not public.is_super_admin() then
    raise exception 'Only a super admin can modify an admin account' using errcode = '42501';
  end if;

  update public.profiles p set must_change_password = true where p.id = p_profile_id;
end;
$$;

create or replace function public.mark_password_changed()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
    set must_change_password = false, last_login_at = now()
    where p.id = (select auth.uid());

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.give_consent()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
    set consent_at = now()
    where p.id = (select auth.uid()) and p.consent_at is null;
end;
$$;

-- ── admin office scopes (super admin) ────────────────────────────────────────

create or replace function public.set_admin_office_scopes(
  p_profile_id uuid,
  p_office_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role;
begin
  if not public.is_super_admin() then
    raise exception 'Only a super admin can change admin scopes' using errcode = '42501';
  end if;

  select p.role into v_role from public.profiles p where p.id = p_profile_id;
  if v_role is null then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
  if v_role <> 'transport_admin' then
    raise exception 'Office scopes only apply to transport admins' using errcode = '22023';
  end if;

  delete from public.admin_office_scopes s where s.profile_id = p_profile_id;

  insert into public.admin_office_scopes (profile_id, office_id)
  select p_profile_id, o.id
  from unnest(coalesce(p_office_ids, array[]::uuid[])) as o(id)
  where exists (select 1 from public.offices off where off.id = o.id and off.is_active)
  on conflict do nothing;
end;
$$;
