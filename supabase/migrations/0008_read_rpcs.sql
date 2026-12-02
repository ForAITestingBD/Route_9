-- Aristo Route — read RPCs. Employee/driver screens get one minimal, pre-shaped payload.
-- These are SECURITY DEFINER because they join driver contact details that passengers
-- must not be able to query directly. Each public RPC authorizes the caller first.

create or replace function public._trip_card_json(p_trip_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id,
    'status', t.status,
    'trip_date', t.trip_date,
    'planned_start', t.planned_start,
    'started_at', t.started_at,
    'ended_at', t.ended_at,
    'cancel_reason', t.cancel_reason,
    'route', jsonb_build_object(
      'id', r.id,
      'code', r.code,
      'name', r.name,
      'name_bn', r.name_bn,
      'direction', r.direction,
      'color', r.color,
      'geometry', r.geometry,
      'distance_m', r.distance_m,
      'geometry_source', r.geometry_source,
      'destination_office_id', r.destination_office_id
    ),
    'vehicle', jsonb_build_object(
      'id', v.id,
      'registration_number', v.registration_number,
      'label', v.label,
      'type', v.type,
      'capacity', v.capacity
    ),
    'driver', jsonb_build_object(
      'full_name', dp.full_name,
      'phone', dp.phone
    ),
    'stops', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.name,
          'name_bn', s.name_bn,
          'sequence', ts.sequence,
          'latitude', s.latitude,
          'longitude', s.longitude,
          'planned_arrival', ts.planned_arrival,
          'actual_arrival', ts.actual_arrival,
          'actual_departure', ts.actual_departure,
          'status', ts.status
        )
        order by ts.sequence
      )
      from public.trip_stops ts
      join public.stops s on s.id = ts.stop_id
      where ts.trip_id = t.id
    ), '[]'::jsonb),
    'live', (
      select jsonb_build_object(
        'latitude', ls.latitude,
        'longitude', ls.longitude,
        'speed_mps', ls.speed_mps,
        'heading_deg', ls.heading_deg,
        'accuracy_m', ls.accuracy_m,
        'recorded_at', ls.recorded_at
      )
      from public.trip_live_state ls
      where ls.trip_id = t.id
        and t.status in ('in_progress', 'paused')
    )
  )
  from public.trips t
  join public.routes r on r.id = t.route_id
  join public.vehicles v on v.id = t.vehicle_id
  join public.profiles dp on dp.id = t.driver_id
  where t.id = p_trip_id;
$$;

create or replace function public.get_my_today()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
begin
  if not exists (
    select 1 from public.profiles p where p.id = v_uid and p.is_active
  ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'today', v_today,
    'trips', coalesce((
      select jsonb_agg(
        public._trip_card_json(t.id) || jsonb_build_object(
          'seat_number', tp.seat_number,
          'my_stop_id', tp.stop_id,
          'passenger_status', tp.status,
          'role', 'passenger'
        )
        order by t.planned_start
      )
      from public.trips t
      join public.trip_passengers tp on tp.trip_id = t.id and tp.employee_id = v_uid
      where t.trip_date between v_today - 1 and v_today + 3
    ), '[]'::jsonb),
    'tracking', coalesce((
      select jsonb_agg(
        public._trip_card_json(t.id) || jsonb_build_object('role', 'tracker')
        order by t.planned_start
      )
      from public.trips t
      join public.trip_trackers tt on tt.trip_id = t.id
      where tt.profile_id = v_uid
        and tt.revoked_at is null
        and t.status in ('scheduled', 'in_progress', 'paused')
        and t.trip_date between v_today - 1 and v_today + 3
    ), '[]'::jsonb),
    'notices', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', n.id, 'type', n.type, 'title', n.title, 'body', n.body,
          'created_at', n.created_at, 'read_at', n.read_at
        )
        order by n.created_at desc
      )
      from (
        select * from public.notifications
        where user_id = v_uid
        order by created_at desc
        limit 5
      ) n
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.get_my_trip(p_trip_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_card jsonb;
  v_role text;
  v_seat integer;
  v_stop uuid;
  v_can_share boolean := false;
  v_can_manage boolean := false;
begin
  if not public.can_view_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  v_card := public._trip_card_json(p_trip_id);

  select tp.seat_number, tp.stop_id into v_seat, v_stop
  from public.trip_passengers tp
  where tp.trip_id = p_trip_id and tp.employee_id = v_uid;

  if v_seat is not null then
    v_role := 'passenger';
  end if;

  if exists (select 1 from public.trips t where t.id = p_trip_id and t.driver_id = v_uid) then
    v_role := 'driver';
    v_can_share := true;
    v_can_manage := true;
  elsif exists (
    select 1 from public.trip_trackers tt
    where tt.trip_id = p_trip_id and tt.profile_id = v_uid and tt.revoked_at is null
  ) then
    v_role := coalesce(v_role, 'tracker');
    v_can_share := true;
    v_can_manage := true;
  elsif public.is_admin() then
    v_role := coalesce(v_role, 'admin');
    v_can_manage := true;
  end if;

  return v_card || jsonb_build_object(
    'role', coalesce(v_role, 'viewer'),
    'seat_number', v_seat,
    'my_stop_id', v_stop,
    'can_share', v_can_share,
    'can_manage', v_can_manage
  );
end;
$$;

create or replace function public.get_my_driver_trips()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
begin
  if not exists (
    select 1 from public.profiles p where p.id = v_uid and p.is_active
  ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'today', v_today,
    'trips', coalesce((
      select jsonb_agg(
        public._trip_card_json(t.id) || jsonb_build_object(
          'role', case
            when t.driver_id = v_uid then 'driver'
            else 'tracker'
          end,
          'passenger_count', (
            select count(*) from public.trip_passengers tp
            where tp.trip_id = t.id and tp.status <> 'cancelled'
          )
        )
        order by t.planned_start
      )
      from public.trips t
      where t.trip_date between v_today - 1 and v_today + 3
        and (
          t.driver_id = v_uid
          or exists (
            select 1 from public.trip_trackers tt
            where tt.trip_id = t.id and tt.profile_id = v_uid and tt.revoked_at is null
          )
        )
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.get_trip_manifest(p_trip_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_show_phone boolean := false;
begin
  if not public.can_manage_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  select coalesce((value #>> '{}')::boolean, false) into v_show_phone
  from public.app_settings where key = 'manifest_show_phone';

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', tp.id,
        'employee_id', tp.employee_id,
        'employee_code', p.employee_code,
        'full_name', p.full_name,
        'full_name_bn', p.full_name_bn,
        'phone', case when v_show_phone then p.phone else null end,
        'seat_number', tp.seat_number,
        'stop_id', tp.stop_id,
        'stop_name', s.name,
        'stop_sequence', s.sequence,
        'status', tp.status,
        'boarded_at', tp.boarded_at
      )
      order by s.sequence, tp.seat_number
    )
    from public.trip_passengers tp
    join public.profiles p on p.id = tp.employee_id
    join public.stops s on s.id = tp.stop_id
    where tp.trip_id = p_trip_id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.get_admin_live_trips()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      public._trip_card_json(t.id) || jsonb_build_object(
        'passenger_count', (
          select count(*) from public.trip_passengers tp
          where tp.trip_id = t.id and tp.status <> 'cancelled'
        ),
        'driver_phone', dp.phone
      )
      order by t.planned_start
    )
    from public.trips t
    join public.routes r on r.id = t.route_id
    join public.profiles dp on dp.id = t.driver_id
    where t.status in ('in_progress', 'paused')
      and public.admin_can_access_office(r.destination_office_id)
  ), '[]'::jsonb);
end;
$$;
