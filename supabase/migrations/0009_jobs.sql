-- Aristo Route — retention, stale-trip cleanup and optional pg_cron schedules.
-- pg_cron runs in UTC; all business-time comparisons are made in Asia/Dhaka.

create or replace function public.purge_old_locations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer;
  v_deleted integer;
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select coalesce((value #>> '{}')::integer, 30) into v_days
  from public.app_settings where key = 'breadcrumb_retention_days';
  v_days := coalesce(v_days, 30);
  if v_days < 1 then
    v_days := 1;
  end if;

  delete from public.trip_location_history h
  where h.recorded_at < now() - make_interval(days => v_days);

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

create or replace function public.close_stale_trips()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hours integer;
  v_ids uuid[];
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select coalesce((value #>> '{}')::integer, 6) into v_hours
  from public.app_settings where key = 'stale_trip_hours';
  v_hours := greatest(coalesce(v_hours, 6), 1);

  select array_agg(t.id) into v_ids
  from public.trips t
  where t.status in ('in_progress', 'paused')
    and coalesce(
      (select ls.updated_at from public.trip_live_state ls where ls.trip_id = t.id),
      t.started_at,
      t.planned_start
    ) < now() - make_interval(hours => v_hours);

  if v_ids is null or cardinality(v_ids) = 0 then
    return 0;
  end if;

  update public.trips t
    set status = 'completed', ended_at = coalesce(t.ended_at, now())
    where t.id = any (v_ids);

  delete from public.trip_live_state ls where ls.trip_id = any (v_ids);

  return cardinality(v_ids);
end;
$$;

-- ── optional pg_cron ─────────────────────────────────────────────────────────

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
exception
  when others then
    raise notice 'pg_cron not installed (%); schedule jobs externally', sqlerrm;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'aristo-generate-trips',
      '10 0 * * *', -- 06:10 Asia/Dhaka
      $cron$select public.generate_trips();$cron$
    );
    perform cron.schedule(
      'aristo-close-stale-trips',
      '*/30 * * * *',
      $cron$select public.close_stale_trips();$cron$
    );
    perform cron.schedule(
      'aristo-purge-locations',
      '0 19 * * *', -- 01:00 Asia/Dhaka
      $cron$select public.purge_old_locations();$cron$
    );
  end if;
end $$;
