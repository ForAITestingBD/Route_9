-- Aristo Route — extensions and enum types.
-- Everything lives in `public`; `auth`, `realtime` and extensions are Supabase-managed.

create extension if not exists pgcrypto;

do $$
begin
  create type public.app_role as enum ('super_admin', 'transport_admin', 'driver', 'employee');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.office_type as enum ('head_office', 'branch', 'factory', 'depot', 'other');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.vehicle_type as enum ('bus', 'microbus', 'car');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.route_direction as enum ('to_office', 'from_office');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.route_status as enum ('draft', 'active', 'archived');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.assignment_status as enum ('active', 'suspended', 'ended');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.trip_status as enum ('scheduled', 'in_progress', 'paused', 'completed', 'cancelled');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.trip_stop_status as enum ('pending', 'arrived', 'departed', 'skipped');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.passenger_status as enum ('expected', 'boarded', 'no_show', 'cancelled');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.geometry_source as enum ('osrm', 'straight_line', 'manual');
exception when duplicate_object then null;
end $$;
