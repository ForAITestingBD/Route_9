-- Aristo Route — production-safe seed.
-- Only organisation-independent defaults. NO fake employees, vehicles or coordinates.
-- TODO(APL): set Aristo Tower coordinates in the admin UI (offices → edit) once verified.

insert into public.offices (code, name, name_bn, type, address, latitude, longitude)
values (
  'HEAD',
  'Head Office — Aristo Tower',
  'হেড অফিস — অ্যারিস্টো টাওয়ার',
  'head_office',
  null,
  null,
  null
)
on conflict (code) do nothing;

insert into public.app_settings (key, value) values
  ('working_days', '[6, 7, 1, 2, 3, 4]'::jsonb),
  ('delay_threshold_min', '5'::jsonb),
  ('traffic_factor', '1.15'::jsonb),
  ('breadcrumb_retention_days', '30'::jsonb),
  ('gps_lost_alert_min', '2'::jsonb),
  ('stale_trip_hours', '6'::jsonb),
  ('moving_interval_ms', '8000'::jsonb),
  ('stationary_interval_ms', '25000'::jsonb),
  ('manifest_show_phone', 'false'::jsonb)
on conflict (key) do nothing;
