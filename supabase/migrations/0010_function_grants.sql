-- Aristo Route — final function privileges.
-- Default EXECUTE is granted to PUBLIC by Postgres, so revoke everything and grant only
-- the API surface. Internal helpers are callable only through SECURITY DEFINER owners.

revoke all on all functions in schema public from public, anon, authenticated, service_role;

grant execute on function public.current_role_name() to authenticated, service_role;
grant execute on function public.is_super_admin() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.admin_can_access_office(uuid) to authenticated, service_role;
grant execute on function public.can_view_trip(uuid) to authenticated, service_role;
grant execute on function public.can_view_trip_live(uuid) to authenticated, service_role;
grant execute on function public.can_manage_trip(uuid) to authenticated, service_role;
grant execute on function public.can_operate_trip(uuid) to authenticated, service_role;
grant execute on function public.can_view_route(uuid) to authenticated, service_role;
grant execute on function public.can_receive_trip_topic(text) to authenticated, service_role;

grant execute on function public.report_location(uuid, double precision, double precision, double precision, double precision, double precision, timestamptz) to authenticated, service_role;
grant execute on function public.report_location_batch(uuid, jsonb) to authenticated, service_role;

grant execute on function public.generate_trips(date, date) to authenticated, service_role;
grant execute on function public.start_trip(uuid) to authenticated, service_role;
grant execute on function public.pause_trip(uuid) to authenticated, service_role;
grant execute on function public.resume_trip(uuid) to authenticated, service_role;
grant execute on function public.end_trip(uuid) to authenticated, service_role;
grant execute on function public.cancel_trip(uuid, text) to authenticated, service_role;
grant execute on function public.set_trip_stop_status(uuid, uuid, public.trip_stop_status) to authenticated, service_role;
grant execute on function public.reassign_trip_vehicle(uuid, uuid, uuid) to authenticated, service_role;
grant execute on function public.upsert_trip_passenger(uuid, uuid, uuid, integer) to authenticated, service_role;
grant execute on function public.grant_trip_tracker(uuid, uuid) to authenticated, service_role;
grant execute on function public.revoke_trip_tracker(uuid, uuid) to authenticated, service_role;

grant execute on function public.assign_seat(uuid, uuid, uuid, integer) to authenticated, service_role;
grant execute on function public.remove_assignment(uuid) to authenticated, service_role;

grant execute on function public.admin_update_employee(uuid, text, text, text, text, text, uuid) to authenticated, service_role;
grant execute on function public.admin_set_employee_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.admin_set_employee_active(uuid, boolean) to authenticated, service_role;
grant execute on function public.admin_require_password_change(uuid) to authenticated, service_role;
grant execute on function public.set_admin_office_scopes(uuid, uuid[]) to authenticated, service_role;

grant execute on function public.mark_password_changed() to authenticated, service_role;
grant execute on function public.give_consent() to authenticated, service_role;

grant execute on function public.get_my_today() to authenticated, service_role;
grant execute on function public.get_my_trip(uuid) to authenticated, service_role;
grant execute on function public.get_my_driver_trips() to authenticated, service_role;
grant execute on function public.get_trip_manifest(uuid) to authenticated, service_role;
grant execute on function public.get_admin_live_trips() to authenticated, service_role;

grant execute on function public.purge_old_locations() to authenticated, service_role;
grant execute on function public.close_stale_trips() to authenticated, service_role;
