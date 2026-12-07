-- Web push: Daily Puzzle reminders.
-- Subscriptions are written only by the push-subscribe Edge Function (rate-limited);
-- reminders are sent hourly by push-reminders (called by pg_cron, see schedule_push_reminders()).

create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) < 1024),
  p256dh text not null check (length(p256dh) < 200),
  auth text not null check (length(auth) < 100),
  -- local hour (0-23) to remind at, and the device's UTC offset in minutes (e.g. +60 for UTC+1)
  remind_hour int not null default 18 check (remind_hour between 0 and 23),
  tz_offset_min int not null default 0 check (tz_offset_min between -840 and 840),
  last_sent_day date,
  created_at timestamptz not null default now()
);
create index push_subs_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "read own push subscriptions" on public.push_subscriptions for select using (user_id = auth.uid());
create policy "delete own push subscriptions" on public.push_subscriptions for delete using (user_id = auth.uid());

-- Rate-limit bookkeeping for the subscribe endpoint.
create table public.push_subscribe_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index push_log_user on public.push_subscribe_log (user_id, created_at);
alter table public.push_subscribe_log enable row level security;

-- Subscriptions due a reminder this hour: their local hour matches, nothing sent
-- today, and today's Daily Puzzle isn't solved yet.
create function public.due_push_reminders(p_now timestamptz default now())
returns table (id bigint, endpoint text, p256dh text, auth text, streak int)
language sql stable security definer set search_path = public as $$
  select s.id, s.endpoint, s.p256dh, s.auth, p.streak_current
  from push_subscriptions s
  join profiles p on p.id = s.user_id
  where extract(hour from (p_now at time zone 'utc') + make_interval(mins => s.tz_offset_min))::int = s.remind_hour
    and (s.last_sent_day is null or s.last_sent_day < (p_now at time zone 'utc')::date)
    and not exists (select 1 from daily_results d where d.user_id = s.user_id and d.day = (p_now at time zone 'utc')::date);
$$;
revoke execute on function public.due_push_reminders(timestamptz) from public, anon, authenticated;

-- Run once per environment (needs pg_cron and pg_net):
--   select public.schedule_push_reminders('https://<project>.supabase.co/functions/v1/push-reminders', '<CRON_SECRET>');
create extension if not exists pg_net;
create extension if not exists pg_cron;
create function public.schedule_push_reminders(p_url text, p_secret text) returns void
language plpgsql security definer set search_path = public, cron as $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'push-reminders';
  perform cron.schedule('push-reminders', '2 * * * *',
    format($cmd$select net.http_post(url := %L, headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || %L), body := '{}'::jsonb)$cmd$, p_url, p_secret));
end $$;
revoke execute on function public.schedule_push_reminders(text, text) from public, anon, authenticated;
