-- Anonymous health signals: crash reports and Core Web Vitals, through the same
-- rate-limited log_events() as gameplay analytics. Props are capped at 2 KB.
alter table public.events drop constraint events_name_check;
alter table public.events add constraint events_name_check check (name in (
  'level_start', 'level_win', 'level_fail', 'hint_used', 'quit_point', 'daily_win', 'run_end', 'client_error', 'web_vitals'));

create or replace function public.log_events(batch jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  recent int;
  n int := 0;
  e jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if jsonb_typeof(batch) <> 'array' then return 0; end if;
  select count(*) into recent from events where user_id = uid and at > now() - interval '1 minute';
  for e in select * from jsonb_array_elements(batch) limit 100 loop
    exit when recent + n >= 60;
    continue when jsonb_typeof(coalesce(e->'props', '{}'::jsonb)) <> 'object' or length(coalesce(e->'props', '{}'::jsonb)::text) > 2048;
    begin
      insert into events (user_id, name, level_id, props)
      values (uid, e->>'name', left(e->>'level_id', 40), coalesce(e->'props', '{}'::jsonb));
      n := n + 1;
    exception when check_violation then null; -- unknown event names are dropped
    end;
  end loop;
  return n;
end $$;
