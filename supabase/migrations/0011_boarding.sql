-- Aristo Route — passenger boarding state for drivers/trackers and admins.
-- The only write path for trip_passengers; clients have SELECT-only access to the table.

create or replace function public.set_trip_passenger_status(
  p_trip_id uuid,
  p_employee_id uuid,
  p_status public.passenger_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_operate_trip(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  if p_status not in ('expected', 'boarded', 'no_show') then
    raise exception 'Invalid passenger status' using errcode = '22023';
  end if;

  update public.trip_passengers tp
    set status = p_status,
        boarded_at = case
          when p_status = 'boarded' then coalesce(tp.boarded_at, now())
          else null
        end
    where tp.trip_id = p_trip_id and tp.employee_id = p_employee_id;

  if not found then
    raise exception 'Passenger not found on this trip' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_trip_passenger_status(uuid, uuid, public.passenger_status) from public;
grant execute on function public.set_trip_passenger_status(uuid, uuid, public.passenger_status)
  to authenticated, service_role;
