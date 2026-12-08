-- Reminder language per device (the UI language when reminders were turned on).
alter table public.push_subscriptions
  add column lang text not null default 'en' check (lang in ('en', 'fr', 'es'));

drop function public.due_push_reminders(timestamptz);
create function public.due_push_reminders(p_now timestamptz default now())
returns table (id bigint, endpoint text, p256dh text, auth text, streak int, lang text)
language sql stable security definer set search_path = public as $$
  select s.id, s.endpoint, s.p256dh, s.auth, p.streak_current, s.lang
  from push_subscriptions s
  join profiles p on p.id = s.user_id
  where extract(hour from (p_now at time zone 'utc') + make_interval(mins => s.tz_offset_min))::int = s.remind_hour
    and (s.last_sent_day is null or s.last_sent_day < (p_now at time zone 'utc')::date)
    and not exists (select 1 from daily_results d where d.user_id = s.user_id and d.day = (p_now at time zone 'utc')::date);
$$;
revoke execute on function public.due_push_reminders(timestamptz) from public, anon, authenticated;
