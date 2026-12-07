-- Remote config defaults (the client has the same defaults built in for offline play).
insert into public.remote_config (key, value) values
  ('hints_per_day', '3'),
  ('daily_enabled', 'true'),
  ('event_banner', 'null')
on conflict (key) do nothing;
