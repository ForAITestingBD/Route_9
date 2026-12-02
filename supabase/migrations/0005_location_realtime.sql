-- Aristo Route — the only location write path + DB-triggered private Realtime.
-- Clients have SELECT-only access to live state/history and no INSERT policy on
-- realtime.messages. Every publish originates in a trigger.

create or replace function public.report_location(
  p_trip_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_speed double precision default null,
  p_heading double precision default null,
  p_accuracy double precision default null,
  p_recorded_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip public.trips%rowtype;
  v_recorded timestamptz;
  v_existing timestamptz;
  v_last_breadcrumb timestamptz;
  v_breadcrumb boolean := false;
  v_heading double precision;
begin
  select t.* into v_trip from public.trips t where t.id = p_trip_id;
  if not found then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active
  ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if v_trip.driver_id <> (select auth.uid())
     and not exists (
       select 1 from public.trip_trackers tt
       where tt.trip_id = p_trip_id
         and tt.profile_id = (select auth.uid())
         and tt.revoked_at is null
     ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if v_trip.status <> 'in_progress' then
    raise exception 'Trip is not active' using errcode = 'P0001';
  end if;

  if p_lat is null or p_lng is null
     or p_lat not between -90 and 90
     or p_lng not between -180 and 180 then
    raise exception 'Invalid coordinates' using errcode = '22023';
  end if;

  if p_accuracy is not null and (p_accuracy < 0 or p_accuracy > 5000) then
    raise exception 'Invalid accuracy' using errcode = '22023';
  end if;

  if p_speed is not null and (p_speed < 0 or p_speed > 120) then
    p_speed := null;
  end if;

  v_heading := case
    when p_heading is null or p_heading not between -720 and 720 then null
    when p_heading < 0 then p_heading + 360
    else p_heading
  end;

  v_recorded := least(coalesce(p_recorded_at, now()), now());
  if v_recorded < now() - interval '24 hours' then
    raise exception 'Stale location fix' using errcode = '22023';
  end if;

  select ls.recorded_at, ls.last_breadcrumb_at
    into v_existing, v_last_breadcrumb
  from public.trip_live_state ls
  where ls.trip_id = p_trip_id;

  if v_existing is not null and v_recorded < v_existing then
    return; -- out-of-order fix; ignore without publishing
  end if;

  if v_last_breadcrumb is null or v_recorded >= v_last_breadcrumb + interval '30 seconds' then
    v_breadcrumb := true;
  end if;

  insert into public.trip_live_state (
    trip_id, latitude, longitude, speed_mps, heading_deg, accuracy_m,
    recorded_at, reported_by, last_breadcrumb_at, updated_at
  )
  values (
    p_trip_id, p_lat, p_lng, p_speed, v_heading, p_accuracy,
    v_recorded, (select auth.uid()),
    case when v_breadcrumb then v_recorded else null end,
    now()
  )
  on conflict (trip_id) do update
    set latitude = excluded.latitude,
        longitude = excluded.longitude,
        speed_mps = excluded.speed_mps,
        heading_deg = excluded.heading_deg,
        accuracy_m = excluded.accuracy_m,
        recorded_at = excluded.recorded_at,
        reported_by = excluded.reported_by,
        last_breadcrumb_at = case
          when v_breadcrumb then excluded.recorded_at
          else public.trip_live_state.last_breadcrumb_at
        end,
        updated_at = now()
    where public.trip_live_state.recorded_at <= excluded.recorded_at;

  if v_breadcrumb then
    insert into public.trip_location_history (trip_id, latitude, longitude, speed_mps, recorded_at)
    values (p_trip_id, p_lat, p_lng, p_speed, v_recorded);
  end if;
end;
$$;

create or replace function public.report_location_batch(
  p_trip_id uuid,
  p_points jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_point jsonb;
  v_lat double precision;
  v_lng double precision;
  v_count integer;
begin
  if p_points is null or jsonb_typeof(p_points) <> 'array' then
    raise exception 'Points must be a JSON array' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_points);
  if v_count < 1 or v_count > 100 then
    raise exception 'Batch must contain 1–100 points' using errcode = '22023';
  end if;

  -- Fail fast on authorization/status so an unauthorized caller cannot partially write.
  if not exists (
    select 1
    from public.trips t
    where t.id = p_trip_id
      and t.status = 'in_progress'
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.is_active
      )
      and (
        t.driver_id = (select auth.uid())
        or exists (
          select 1 from public.trip_trackers tt
          where tt.trip_id = t.id
            and tt.profile_id = (select auth.uid())
            and tt.revoked_at is null
        )
      )
  ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  for v_point in select value from jsonb_array_elements(p_points) loop
    begin
      v_lat := (v_point ->> 'lat')::double precision;
      v_lng := (v_point ->> 'lng')::double precision;
      if v_lat is null or v_lng is null
         or v_lat not between -90 and 90
         or v_lng not between -180 and 180 then
        continue;
      end if;

      perform public.report_location(
        p_trip_id,
        v_lat,
        v_lng,
        (v_point ->> 'speed')::double precision,
        (v_point ->> 'heading')::double precision,
        (v_point ->> 'accuracy')::double precision,
        (v_point ->> 'recorded_at')::timestamptz
      );
    exception
      when invalid_text_representation or numeric_value_out_of_range or check_violation then
        continue; -- drop a corrupt queued point, keep the rest
    end;
  end loop;
end;
$$;

-- ── private realtime broadcast ───────────────────────────────────────────────

create or replace function public.broadcast_trip_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform realtime.send(
      jsonb_build_object(
        'trip_id', new.trip_id,
        'latitude', new.latitude,
        'longitude', new.longitude,
        'speed_mps', new.speed_mps,
        'heading_deg', new.heading_deg,
        'accuracy_m', new.accuracy_m,
        'recorded_at', new.recorded_at
      ),
      'location',
      'trip:' || new.trip_id::text,
      true
    );
  exception
    when undefined_function or insufficient_privilege then
      null; -- non-Supabase environments (local SQL tests) simply skip the broadcast
  end;
  return new;
end;
$$;

drop trigger if exists broadcast_trip_location on public.trip_live_state;
create trigger broadcast_trip_location
  after insert or update on public.trip_live_state
  for each row execute function public.broadcast_trip_location();

create or replace function public.broadcast_trip_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    begin
      perform realtime.send(
        jsonb_build_object(
          'trip_id', new.id,
          'status', new.status,
          'started_at', new.started_at,
          'ended_at', new.ended_at
        ),
        'status',
        'trip:' || new.id::text,
        true
      );
    exception
      when undefined_function or insufficient_privilege then
        null;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists broadcast_trip_status on public.trips;
create trigger broadcast_trip_status
  after update of status on public.trips
  for each row execute function public.broadcast_trip_status();

-- Realtime Authorization: authenticated subscribers may read only their trip topic.
-- There is intentionally NO insert policy — clients cannot publish.
drop policy if exists aristo_trip_topic_read on realtime.messages;
create policy aristo_trip_topic_read on realtime.messages
  for select to authenticated
  using (
    extension = 'broadcast'
    and private = true
    and public.can_receive_trip_topic(realtime.topic())
  );
