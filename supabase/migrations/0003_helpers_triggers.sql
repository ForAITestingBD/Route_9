-- Aristo Route — authorization helpers, integrity guards and audit triggers.
-- SECURITY DEFINER helpers always set an empty search_path and fully qualify names.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── Role helpers ─────────────────────────────────────────────────────────────

create or replace function public.current_role_name()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active;
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active
      and p.role = 'super_admin'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active
      and p.role in ('super_admin', 'transport_admin')
  );
$$;

-- Admins are scoped by office. A super admin sees every office. A transport admin
-- with no scope rows sees none (fail-closed).
create or replace function public.admin_can_access_office(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active
      and (
        p.role = 'super_admin'
        or (
          p.role = 'transport_admin'
          and p_office_id is not null
          and exists (
            select 1
            from public.admin_office_scopes s
            where s.profile_id = p.id and s.office_id = p_office_id
          )
        )
      )
  );
$$;

-- ── Trip visibility ──────────────────────────────────────────────────────────

create or replace function public.can_view_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.trips t
    join public.routes r on r.id = t.route_id
    where t.id = p_trip_id
      and exists (
        select 1 from public.profiles me
        where me.id = (select auth.uid()) and me.is_active
      )
      and (
        t.driver_id = (select auth.uid())
        or exists (
          select 1 from public.trip_trackers tt
          where tt.trip_id = t.id
            and tt.profile_id = (select auth.uid())
            and tt.revoked_at is null
        )
        or exists (
          select 1 from public.trip_passengers tp
          where tp.trip_id = t.id and tp.employee_id = (select auth.uid())
        )
        or public.admin_can_access_office(r.destination_office_id)
      )
  );
$$;

-- Live location is only visible while the trip can still be live.
create or replace function public.can_view_trip_live(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.trips t
    where t.id = p_trip_id
      and t.status in ('scheduled', 'in_progress', 'paused')
      and public.can_view_trip(t.id)
  );
$$;

-- Drivers, trackers and in-scope admins may manage a trip (manifest, stop progress).
create or replace function public.can_manage_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.trips t
    join public.routes r on r.id = t.route_id
    where t.id = p_trip_id
      and exists (
        select 1 from public.profiles me
        where me.id = (select auth.uid()) and me.is_active
      )
      and (
        t.driver_id = (select auth.uid())
        or exists (
          select 1 from public.trip_trackers tt
          where tt.trip_id = t.id
            and tt.profile_id = (select auth.uid())
            and tt.revoked_at is null
        )
        or public.admin_can_access_office(r.destination_office_id)
      )
  );
$$;

-- Only the assigned driver or an in-scope admin may change trip lifecycle/stop state.
create or replace function public.can_operate_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.trips t
    join public.routes r on r.id = t.route_id
    where t.id = p_trip_id
      and exists (
        select 1 from public.profiles me
        where me.id = (select auth.uid()) and me.is_active
      )
      and (
        t.driver_id = (select auth.uid())
        or public.admin_can_access_office(r.destination_office_id)
      )
  );
$$;

create or replace function public.can_view_route(p_route_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
    or exists (
      select 1
      from public.route_assignments ra
      join public.route_schedules rs on rs.id = ra.schedule_id
      where ra.employee_id = (select auth.uid())
        and ra.status = 'active'
        and rs.route_id = p_route_id
    )
    or exists (
      select 1 from public.trips t
      where t.route_id = p_route_id and public.can_view_trip(t.id)
    );
$$;

-- Realtime topic authorization: only `trip:<uuid>` topics, only live viewable trips.
create or replace function public.can_receive_trip_topic(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_topic ~ '^trip:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.can_view_trip_live(substring(p_topic from 6)::uuid)
    else false
  end;
$$;

-- ── New auth user → profile bootstrap ────────────────────────────────────────
-- Only the service-role (admin provisioning) path can create auth users. The role is
-- deliberately hard-coded to `employee`; an admin is promoted afterwards by explicit
-- service-role update. `user_metadata` is never trusted for authorization.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_name text;
begin
  v_code := nullif(trim(coalesce(new.raw_user_meta_data ->> 'employee_code', '')), '');
  v_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');

  insert into public.profiles (id, employee_code, full_name, phone, preferred_language)
  values (
    new.id,
    coalesce(v_code, 'PENDING-' || left(new.id::text, 8)),
    coalesce(v_name, split_part(coalesce(new.email, 'employee'), '@', 1)),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'phone', '')), ''),
    'en'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Profile escalation guard ─────────────────────────────────────────────────

create or replace function public.guard_profile_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_super boolean := false;
begin
  -- SQL / service-role / migration context (no JWT) bypasses.
  if v_actor is null then
    return new;
  end if;

  select public.is_super_admin() into v_super;

  if v_actor = old.id then
    if new.role is distinct from old.role
       or new.is_active is distinct from old.is_active
       or new.employee_code is distinct from old.employee_code
       or new.home_office_id is distinct from old.home_office_id
       or new.department is distinct from old.department
       or new.designation is distinct from old.designation then
      raise exception 'You cannot change your own role, status, employee code or assignment'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if not v_super then
    if new.role is distinct from old.role then
      raise exception 'Only a super admin can change roles' using errcode = '42501';
    end if;
    if old.role in ('super_admin', 'transport_admin') then
      raise exception 'Only a super admin can modify an admin account' using errcode = '42501';
    end if;
    if new.employee_code is distinct from old.employee_code then
      raise exception 'Only a super admin can change employee codes' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_changes on public.profiles;
create trigger guard_profile_changes
  before update on public.profiles
  for each row execute function public.guard_profile_changes();

-- ── Audit ────────────────────────────────────────────────────────────────────

create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_entity text;
  v_actor uuid := auth.uid();
begin
  if tg_op = 'DELETE' then
    v_before := to_jsonb(old);
    v_entity := coalesce(
      v_before ->> 'id', v_before ->> 'key', v_before ->> 'date', v_before ->> 'profile_id'
    );
  elsif tg_op = 'UPDATE' then
    v_before := to_jsonb(old);
    v_after := to_jsonb(new);
    v_entity := coalesce(
      v_after ->> 'id', v_after ->> 'key', v_after ->> 'date', v_after ->> 'profile_id'
    );
  else
    v_after := to_jsonb(new);
    v_entity := coalesce(
      v_after ->> 'id', v_after ->> 'key', v_after ->> 'date', v_after ->> 'profile_id'
    );
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (v_actor, tg_op, tg_table_name, v_entity, v_before, v_after);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- ── Notifications helper (internal) ──────────────────────────────────────────

create or replace function public.notify_trip_passengers(
  p_trip_id uuid,
  p_type text,
  p_title text,
  p_body text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, title, body, data)
  select tp.employee_id, p_type, p_title, p_body,
         jsonb_build_object('trip_id', p_trip_id)
  from public.trip_passengers tp
  join public.profiles p on p.id = tp.employee_id and p.is_active
  where tp.trip_id = p_trip_id;
$$;

-- ── updated_at triggers ──────────────────────────────────────────────────────

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'offices', 'profiles', 'vehicles', 'drivers', 'routes', 'stops',
    'route_schedules', 'route_assignments', 'trips'
  ]
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', v_table);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      v_table
    );
  end loop;
end $$;

-- ── Audit triggers on admin-managed data ─────────────────────────────────────

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'offices', 'profiles', 'vehicles', 'drivers', 'routes', 'stops',
    'route_schedules', 'route_assignments', 'holidays', 'trips',
    'trip_passengers', 'trip_trackers', 'app_settings'
  ]
  loop
    execute format('drop trigger if exists audit_changes on public.%I', v_table);
    execute format(
      'create trigger audit_changes after insert or update or delete on public.%I for each row execute function public.audit_trigger()',
      v_table
    );
  end loop;
end $$;
