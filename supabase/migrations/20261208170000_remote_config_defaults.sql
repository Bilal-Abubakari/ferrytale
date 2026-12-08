-- Remote config defaults for every environment (seed.sql only runs locally).
-- Existing values are never overwritten.
insert into public.remote_config (key, value) values
  ('hints_per_day', '3'),
  ('daily_enabled', 'true'),
  ('event_banner', 'null')
on conflict (key) do nothing;
