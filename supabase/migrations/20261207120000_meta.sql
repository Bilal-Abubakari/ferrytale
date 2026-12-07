-- Ferrytale meta layer: profiles, cloud save, scores, daily puzzle, streaks,
-- friends, remote config and privacy-friendly analytics.
--
-- Rules of thumb
--   * RLS is on for every table. Clients only ever hold the anon key.
--   * Scores, daily results and streaks are written only by Edge Functions
--     (service role) after re-simulating the move list with the game engine.
--   * Leaderboards are read through security-definer functions that expose
--     display names only (never emails or auth ids of other players).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  friend_code text not null unique,
  name_changed_at timestamptz,
  -- streaks (maintained by the submit-daily function)
  streak_current int not null default 0,
  streak_best int not null default 0,
  last_daily_day date,
  freezes_available int not null default 1,
  freeze_refill_week date,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles for select using (id = auth.uid());

-- friendly generated names: "Brave Otter", "Misty Heron"…
create function public.random_display_name() returns text
language sql volatile as $$
  select (array['Brave','Misty','Jolly','Sleepy','Swift','Lucky','Clever','Gentle','Plucky','Sunny','Quiet','Merry','Bold','Cosy','Nimble','Witty'])[1 + floor(random() * 16)::int]
      || ' ' ||
      (array['Otter','Heron','Ferret','Badger','Puffin','Newt','Beaver','Kingfisher','Toad','Swan','Vole','Pike','Moorhen','Duckling','Salmon','Frog'])[1 + floor(random() * 16)::int];
$$;

create function public.random_friend_code() returns text
language plpgsql volatile as $$
declare
  alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where friend_code = code);
  end loop;
  return code;
end $$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, friend_code)
  values (new.id, public.random_display_name(), public.random_friend_code());
  insert into public.save_data (user_id) values (new.id);
  return new;
end $$;

-- ---------------------------------------------------------------- cloud save

create table public.save_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- the client's progress store (levels, stars per mode, rule cards, achievements, stats, cosmetics…)
  data jsonb not null default '{}'::jsonb,
  -- settings sync (volumes, accessibility, default mode…)
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.save_data enable row level security;
create policy "read own save" on public.save_data for select using (user_id = auth.uid());
create policy "update own save" on public.save_data for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger save_data_touch before update on public.save_data
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- scores

create table public.scores (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  level_id text not null,
  mode text not null check (mode in ('chill', 'classic', 'expert')),
  moves int not null check (moves > 0),
  time_ms int not null check (time_ms > 0),
  hints int not null default 0,
  stars int not null check (stars between 1 and 3),
  score int not null,
  created_at timestamptz not null default now()
);
create index scores_level_moves on public.scores (level_id, moves, time_ms);
create index scores_level_time on public.scores (level_id, time_ms);
create index scores_user_recent on public.scores (user_id, created_at desc);
alter table public.scores enable row level security;
create policy "read own scores" on public.scores for select using (user_id = auth.uid());

-- ---------------------------------------------------------------- daily puzzle

create table public.daily_results (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  moves int not null,
  par int not null,
  time_ms int not null,
  hints int not null default 0,
  failures int not null default 0,
  -- the spoiler-free emoji grid, as shared
  grid text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index daily_rank on public.daily_results (day, failures, moves, time_ms);
alter table public.daily_results enable row level security;
create policy "read own daily" on public.daily_results for select using (user_id = auth.uid());

-- ---------------------------------------------------------------- friends

create table public.friends (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
alter table public.friends enable row level security;
create policy "read own friends" on public.friends for select using (user_id = auth.uid());
create policy "remove own friends" on public.friends for delete using (user_id = auth.uid());

-- ---------------------------------------------------------------- remote config

create table public.remote_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.remote_config enable row level security;
create policy "anyone reads config" on public.remote_config for select using (true);

-- ---------------------------------------------------------------- analytics

create table public.events (
  id bigint generated always as identity primary key,
  -- anonymous auth id; deleted with the account
  user_id uuid references auth.users (id) on delete cascade,
  name text not null check (name in ('level_start', 'level_win', 'level_fail', 'hint_used', 'quit_point', 'daily_win', 'run_end')),
  level_id text,
  props jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index events_name_at on public.events (name, at);
alter table public.events enable row level security;
-- no direct access: clients write through log_events() (rate-limited)

-- ---------------------------------------------------------------- RPCs

-- Rate-limited batch insert of analytics events (max 60 a minute per player).
create function public.log_events(batch jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  recent int;
  n int := 0;
  e jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select count(*) into recent from events where user_id = uid and at > now() - interval '1 minute';
  for e in select * from jsonb_array_elements(batch) limit 100 loop
    exit when recent + n >= 60;
    begin
      insert into events (user_id, name, level_id, props)
      values (uid, e->>'name', left(e->>'level_id', 40), coalesce(e->'props', '{}'::jsonb));
      n := n + 1;
    exception when check_violation then null; -- unknown event names are dropped
    end;
  end loop;
  return n;
end $$;

-- Public view of a player: display name and streak only.
create function public.my_profile() returns table (display_name text, friend_code text, streak_current int, streak_best int, freezes_available int, last_daily_day date, is_anonymous boolean)
language sql security definer set search_path = public stable as $$
  select p.display_name, p.friend_code, p.streak_current, p.streak_best, p.freezes_available, p.last_daily_day,
         coalesce((select u.is_anonymous from auth.users u where u.id = p.id), true)
  from profiles p where p.id = auth.uid();
$$;

-- Rename with light validation and a word filter; once a day.
create function public.set_display_name(new_name text) returns text
language plpgsql security definer set search_path = public as $$
declare
  clean text := regexp_replace(trim(new_name), '\s+', ' ', 'g');
  banned text[] := array['fuck','shit','cunt','bitch','nigg','fag','dick','cock','pussy','whore','slut','rape','nazi','hitler','porn','sex','penis','vagina','admin','moderator','ferrytale'];
  w text;
  last timestamptz;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if length(clean) < 3 or length(clean) > 20 then raise exception 'Names are 3 to 20 characters.'; end if;
  if clean !~ '^[[:alnum:] _.''-]+$' then raise exception 'Letters, numbers, spaces and . _ '' - only.'; end if;
  foreach w in array banned loop
    if position(w in lower(regexp_replace(clean, '[^[:alnum:]]', '', 'g'))) > 0 then raise exception 'Please pick a friendlier name.'; end if;
  end loop;
  select name_changed_at into last from profiles where id = auth.uid();
  if last is not null and last > now() - interval '1 day' then raise exception 'You can rename once a day.'; end if;
  update profiles set display_name = clean, name_changed_at = now() where id = auth.uid();
  return clean;
end $$;

-- Add a friend by their share code (both directions, so it feels mutual).
create function public.add_friend(code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  other uuid;
  other_name text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id, display_name into other, other_name from profiles where friend_code = upper(trim(code));
  if other is null then raise exception 'No ferry captain has that code.'; end if;
  if other = auth.uid() then raise exception 'That''s your own code!'; end if;
  if (select count(*) from friends where user_id = auth.uid()) >= 200 then raise exception 'Friend list is full.'; end if;
  insert into friends (user_id, friend_id) values (auth.uid(), other), (other, auth.uid()) on conflict do nothing;
  return other_name;
end $$;

create function public.my_friends() returns table (display_name text, friend_code text, streak_current int)
language sql security definer set search_path = public stable as $$
  select p.display_name, p.friend_code, p.streak_current
  from friends f join profiles p on p.id = f.friend_id
  where f.user_id = auth.uid() order by p.display_name;
$$;

-- Per-level leaderboard: each player's best run, ranked by fewest moves or fastest time.
create function public.level_leaderboard(p_level text, p_sort text default 'moves', p_friends boolean default false, p_limit int default 50)
returns table (rank bigint, display_name text, moves int, time_ms int, is_me boolean)
language sql security definer set search_path = public stable as $$
  with best as (
    select distinct on (s.user_id) s.user_id, s.moves, s.time_ms
    from scores s
    where s.level_id = p_level
      and (not p_friends or s.user_id = auth.uid() or s.user_id in (select friend_id from friends where user_id = auth.uid()))
    order by s.user_id,
      case when p_sort = 'time' then s.time_ms else s.moves end,
      case when p_sort = 'time' then s.moves else s.time_ms end
  ), ranked as (
    select b.*, rank() over (order by
      case when p_sort = 'time' then b.time_ms else b.moves end,
      case when p_sort = 'time' then b.moves else b.time_ms end) as rank
    from best b
  )
  select r.rank, p.display_name, r.moves, r.time_ms, r.user_id = auth.uid()
  from ranked r join profiles p on p.id = r.user_id
  where r.rank <= least(p_limit, 100) or r.user_id = auth.uid()
  order by r.rank, p.display_name;
$$;

-- Global leaderboard: total best score across all levels.
create function public.global_leaderboard(p_friends boolean default false, p_limit int default 50)
returns table (rank bigint, display_name text, total bigint, levels bigint, is_me boolean)
language sql security definer set search_path = public stable as $$
  with best as (
    select s.user_id, s.level_id, max(s.score) as score
    from scores s
    where (not p_friends or s.user_id = auth.uid() or s.user_id in (select friend_id from friends where user_id = auth.uid()))
    group by s.user_id, s.level_id
  ), totals as (
    select user_id, sum(score) as total, count(*) as levels from best group by user_id
  ), ranked as (
    select t.*, rank() over (order by t.total desc) as rank from totals t
  )
  select r.rank, p.display_name, r.total, r.levels, r.user_id = auth.uid()
  from ranked r join profiles p on p.id = r.user_id
  where r.rank <= least(p_limit, 100) or r.user_id = auth.uid()
  order by r.rank, p.display_name;
$$;

-- Daily leaderboard: fewest failures, then fewest moves, then fastest.
create function public.daily_leaderboard(p_day date, p_friends boolean default false, p_limit int default 50)
returns table (rank bigint, display_name text, moves int, par int, time_ms int, failures int, hints int, is_me boolean)
language sql security definer set search_path = public stable as $$
  with ranked as (
    select d.*, rank() over (order by d.failures, d.hints, d.moves, d.time_ms) as rank
    from daily_results d
    where d.day = p_day
      and (not p_friends or d.user_id = auth.uid() or d.user_id in (select friend_id from friends where user_id = auth.uid()))
  )
  select r.rank, p.display_name, r.moves, r.par, r.time_ms, r.failures, r.hints, r.user_id = auth.uid()
  from ranked r join profiles p on p.id = r.user_id
  where r.rank <= least(p_limit, 100) or r.user_id = auth.uid()
  order by r.rank, p.display_name;
$$;

-- "Delete my data": removes the account and everything attached to it (cascades).
create function public.delete_my_data() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Only signed-in players may call the RPCs (anonymous sign-in counts).
revoke execute on function public.log_events(jsonb), public.my_profile(), public.set_display_name(text), public.add_friend(text),
  public.my_friends(), public.level_leaderboard(text, text, boolean, int), public.global_leaderboard(boolean, int),
  public.daily_leaderboard(date, boolean, int), public.delete_my_data() from public, anon;
grant execute on function public.log_events(jsonb), public.my_profile(), public.set_display_name(text), public.add_friend(text),
  public.my_friends(), public.level_leaderboard(text, text, boolean, int), public.global_leaderboard(boolean, int),
  public.daily_leaderboard(date, boolean, int), public.delete_my_data() to authenticated;
revoke execute on function public.random_display_name(), public.random_friend_code(), public.handle_new_user() from public, anon, authenticated;
