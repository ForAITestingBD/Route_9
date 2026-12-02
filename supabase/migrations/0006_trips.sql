-- Aristo Route — trip generation, lifecycle and seat snapshots.
-- All trip mutations go through these SECURITY DEFINER RPCs. No client DML grants.

create or replace function public.generate_trips(
  p_from date default null,
  p_to date default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from date := coalesce(p_from, (now() at time zone 'Asia/Dhaka')::date);
  v_to date := coalesce(p_to, coalesce(p_from, (now() at time zone 'Asia/Dhaka')::date) + 3);
  v_date date;
  v_sched record;
  v_trip_id uuid;
  v_planned timestamptz;
  v_count integer := 0;
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if v_to < v_from then
    raise exception 'End date must not be before start date' using errcode = '22023';
  end if;
  if v_to - v_from > 31 then
    raise exception 'Generate at most 32 days at a time' using errcode = '22023';
  end if;

  for v_date in
    select g::date from generate_series(v_from::timestamp, v_to::timestamp, interval '1 day') g
  loop
    if exists (select 1 from public.holidays h where h.date = v_date) then
      continue;
    end if;

    for v_sched in
      select s.*, r.name as route_name, r.destination_office_id
      from public.route_schedules s
      join public.routes r on r.id = s.route_id
      where s.is_active
        and r.status = 'active'
        and v_date >= s.valid_from
        and (s.valid_to is null or v_date <= s.valid_to)
        and extract(isodow from v_date)::integer = any (s.days_of_week)
        and s.default_vehicle_id is not null
        and s.default_driver_id is not null
        and exists (
          select 1 from public.profiles d
          where d.id = s.default_driver_id and d.is_active and d.role = 'driver'
        )
    loop
      if (select auth.uid()) is not null
         and not public.admin_can_access_office(v_sched.destination_office_id) then
        continue;
      end if;
      v_planned := (v_date + v_sched.departure_time) at time zone 'Asia/Dhaka';
      v_trip_id := null;

      insert into public.trips (
        schedule_id, route_id, trip_date, vehicle_id, driver_id, planned_start
      )
      values (
        v_sched.id, v_sched.route_id, v_date, v_sched.default_vehicle_id,
        v_sched.default_driver_id, v_planned
      )
      on conflict (schedule_id, trip_date) do nothing
      returning id into v_trip_id;

      if v_trip_id is null then
        continue;
      end if;

      insert into public.trip_stops (trip_id, stop_id, sequence, planned_arrival)
      select v_trip_id, st.id, st.sequence, v_planned + make_interval(mins => st.offset_min)
      from public.stops st
      where st.route_id = v_sched.route_id
      order by st.sequence;

      insert into public.trip_passengers (trip_id, employee_id, stop_id, seat_number)
      select v_trip_id, ra.employee_id, ra.pickup_stop_id, ra.seat_number
      from public.route_assignments ra
      join public.profiles p on p.id = ra.employee_id and p.is_active
      where ra.schedule_id = v_sched.id
        and ra.status = 'active'
        and ra.effective_from <= v_date
        and (ra.effective_to is null or ra.effective_to >= v_date);

      if v_sched.default_tracker_id is not null then
        insert into public.trip_trackers (trip_id, profile_id, granted_by)
        select v_trip_id, v_sched.default_tracker_id, (select auth.uid())
        where exists (
          select 1 from public.profiles p
          where p.id = v_sched.default_tracker_id and p.is_active
        )
        on conflict do nothing;
      end if;

      v_count := v_count + 1;
    end loop;
  end loop;

  return v_count;
end;
$$;

-- ── lifecycle ────────────────────────────────────────────────────────────────

create or replace function public.start_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips%rowtype;
  v_route text;
begin
  if not public.can_operate_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  update public.trips t
    set status = 'in_progress', started_at = now()
    where t.id = p_trip_id and t.status = 'scheduled'
    returning t.* into v_trip;

  if not found then
    raise exception 'Trip cannot be started' using errcode = '22023';
  end if;

  select r.name into v_route from public.routes r where r.id = v_trip.route_id;
  perform public.notify_trip_passengers(
    p_trip_id, 'trip_started', 'Trip started', coalesce(v_route, 'Your bus') || ' has started.'
  );
end;
$$;

create or replace function public.pause_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_operate_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  update public.trips t
    set status = 'paused'
    where t.id = p_trip_id and t.status = 'in_progress';

  if not found then
    raise exception 'Only an active trip can be paused' using errcode = '22023';
  end if;

  delete from public.trip_live_state ls where ls.trip_id = p_trip_id;
end;
$$;

create or replace function public.resume_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_operate_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  update public.trips t
    set status = 'in_progress'
    where t.id = p_trip_id and t.status = 'paused';

  if not found then
    raise exception 'Only a paused trip can be resumed' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.end_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips%rowtype;
  v_route text;
begin
  if not public.can_operate_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  update public.trips t
    set status = 'completed', ended_at = now()
    where t.id = p_trip_id and t.status in ('in_progress', 'paused')
    returning t.* into v_trip;

  if not found then
    raise exception 'Only an active or paused trip can be ended' using errcode = '22023';
  end if;

  delete from public.trip_live_state ls where ls.trip_id = p_trip_id;

  select r.name into v_route from public.routes r where r.id = v_trip.route_id;
  perform public.notify_trip_passengers(
    p_trip_id, 'trip_completed', 'Trip completed',
    coalesce(v_route, 'Your bus') || ' has completed its trip.'
  );
end;
$$;

create or replace function public.cancel_trip(p_trip_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips%rowtype;
  v_route text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can cancel a trip' using errcode = '42501';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'A cancellation reason is required' using errcode = '22023';
  end if;
  if not public.can_manage_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  update public.trips t
    set status = 'cancelled', cancel_reason = trim(p_reason), ended_at = coalesce(t.ended_at, now())
    where t.id = p_trip_id and t.status in ('scheduled', 'in_progress', 'paused')
    returning t.* into v_trip;

  if not found then
    raise exception 'This trip cannot be cancelled' using errcode = '22023';
  end if;

  delete from public.trip_live_state ls where ls.trip_id = p_trip_id;

  select r.name into v_route from public.routes r where r.id = v_trip.route_id;
  perform public.notify_trip_passengers(
    p_trip_id, 'trip_cancelled', 'Trip cancelled',
    coalesce(v_route, 'Your bus') || ' was cancelled: ' || trim(p_reason)
  );
end;
$$;

create or replace function public.set_trip_stop_status(
  p_trip_id uuid,
  p_stop_id uuid,
  p_status public.trip_stop_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip_status public.trip_status;
begin
  if p_status = 'pending' then
    raise exception 'Cannot reset a stop to pending' using errcode = '22023';
  end if;
  if not public.can_operate_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  select t.status into v_trip_status from public.trips t where t.id = p_trip_id;
  if v_trip_status not in ('in_progress', 'paused') then
    raise exception 'Trip is not active' using errcode = '22023';
  end if;

  update public.trip_stops ts
    set status = p_status,
        actual_arrival = case
          when p_status = 'arrived' then coalesce(ts.actual_arrival, now())
          when p_status = 'departed' then coalesce(ts.actual_arrival, now())
          else ts.actual_arrival
        end,
        actual_departure = case
          when p_status = 'departed' then coalesce(ts.actual_departure, now())
          else ts.actual_departure
        end
    where ts.trip_id = p_trip_id and ts.stop_id = p_stop_id;

  if not found then
    raise exception 'Stop not found on this trip' using errcode = 'P0002';
  end if;
end;
$$;

-- ── admin edits ──────────────────────────────────────────────────────────────

create or replace function public.reassign_trip_vehicle(
  p_trip_id uuid,
  p_vehicle_id uuid,
  p_driver_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_passenger_count integer;
  v_conflict integer;
  v_driver uuid := coalesce(p_driver_id, null);
begin
  if not public.is_admin() or not public.can_manage_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  select t.* into v_trip from public.trips t where t.id = p_trip_id;
  if v_trip.status not in ('scheduled', 'in_progress', 'paused') then
    raise exception 'This trip can no longer be changed' using errcode = '22023';
  end if;

  select v.* into v_vehicle from public.vehicles v where v.id = p_vehicle_id and v.is_active;
  if not found then
    raise exception 'Vehicle not found' using errcode = 'P0002';
  end if;

  if v_driver is null then
    v_driver := v_trip.driver_id;
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_driver and p.is_active and p.role = 'driver'
  ) then
    raise exception 'Driver not found' using errcode = 'P0002';
  end if;

  select count(*) into v_passenger_count
  from public.trip_passengers tp
  where tp.trip_id = p_trip_id and tp.status <> 'cancelled';

  if v_passenger_count > v_vehicle.capacity then
    raise exception 'Vehicle capacity (%) is below the % booked passengers',
      v_vehicle.capacity, v_passenger_count using errcode = '22023';
  end if;

  select count(*) into v_conflict
  from public.trip_passengers tp
  where tp.trip_id = p_trip_id
    and tp.status <> 'cancelled'
    and tp.seat_number = any (v_vehicle.blocked_seats);

  if v_conflict > 0 then
    raise exception '% booked seat(s) are blocked on this vehicle', v_conflict
      using errcode = '22023';
  end if;

  update public.trips t
    set vehicle_id = p_vehicle_id, driver_id = v_driver
    where t.id = p_trip_id;
end;
$$;

create or replace function public.upsert_trip_passenger(
  p_trip_id uuid,
  p_employee_id uuid,
  p_stop_id uuid,
  p_seat_number integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_stop_route uuid;
begin
  if not public.is_admin() or not public.can_manage_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  select t.* into v_trip from public.trips t where t.id = p_trip_id;
  if v_trip.status <> 'scheduled' then
    raise exception 'Passengers can only be changed before the trip starts' using errcode = '22023';
  end if;

  select v.* into v_vehicle from public.vehicles v where v.id = v_trip.vehicle_id;
  if p_seat_number < 1 or p_seat_number > v_vehicle.capacity then
    raise exception 'Seat % is outside this vehicle''s capacity', p_seat_number
      using errcode = '22023';
  end if;
  if p_seat_number = any (v_vehicle.blocked_seats) then
    raise exception 'Seat % is blocked on this vehicle', p_seat_number using errcode = '22023';
  end if;

  select s.route_id into v_stop_route from public.stops s where s.id = p_stop_id;
  if v_stop_route is null or v_stop_route <> v_trip.route_id then
    raise exception 'Pickup stop does not belong to this route' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_employee_id and p.is_active and p.role = 'employee'
  ) then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.trip_passengers tp
    where tp.trip_id = p_trip_id
      and tp.seat_number = p_seat_number
      and tp.employee_id <> p_employee_id
  ) then
    raise exception 'Seat % is already allocated on this trip', p_seat_number
      using errcode = '23505';
  end if;

  insert into public.trip_passengers (trip_id, employee_id, stop_id, seat_number)
  values (p_trip_id, p_employee_id, p_stop_id, p_seat_number)
  on conflict (trip_id, employee_id) do update
    set stop_id = excluded.stop_id, seat_number = excluded.seat_number, status = 'expected';
end;
$$;

create or replace function public.grant_trip_tracker(
  p_trip_id uuid,
  p_profile_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() or not public.can_manage_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_profile_id and p.is_active
      and p.role in ('employee', 'driver', 'transport_admin', 'super_admin')
  ) then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.trips t where t.id = p_trip_id
      and t.status in ('scheduled', 'in_progress', 'paused')
  ) then
    raise exception 'This trip is no longer active' using errcode = '22023';
  end if;

  insert into public.trip_trackers (trip_id, profile_id, granted_by)
  values (p_trip_id, p_profile_id, (select auth.uid()))
  on conflict do nothing;
end;
$$;

create or replace function public.revoke_trip_tracker(
  p_trip_id uuid,
  p_profile_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() or not public.can_manage_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  update public.trip_trackers tt
    set revoked_at = now()
    where tt.trip_id = p_trip_id
      and tt.profile_id = p_profile_id
      and tt.revoked_at is null;
end;
$$;
