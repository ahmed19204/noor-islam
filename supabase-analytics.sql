-- ─────────────────────────────────────────────────────────────────────────────
-- Noor Prayer Times — public traffic counters
-- ─────────────────────────────────────────────────────────────────────────────
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query.
-- It is idempotent: safe to re-run.
--
-- What it stores:
--   • noor_visits_daily — one row per day: how many page loads happened.
--   • noor_presence     — one row per open tab (a random id, no IP, no cookies),
--                         refreshed on every page load and every ~2 minutes.
--
-- What it does NOT store: cookies, IP addresses, user agents, paths, or any
-- personal data. The visitor id is a random string the browser keeps in
-- sessionStorage and throws away when the tab closes.
--
-- Only the serverless function (service_role) may call these; anonymous
-- clients have no access to the tables or the functions.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.noor_visits_daily (
  day     date   primary key,
  visits  bigint not null default 0
);

create table if not exists public.noor_presence (
  visitor_id  text        primary key,
  last_seen   timestamptz not null default now()
);

create index if not exists noor_presence_last_seen_idx
  on public.noor_presence (last_seen desc);

-- Record one page load: bump today's counter and refresh the presence row.
create or replace function public.noor_hit(p_visitor text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Europe/Moscow')::date;
begin
  insert into public.noor_visits_daily (day, visits)
    values (today, 1)
    on conflict (day) do update set visits = public.noor_visits_daily.visits + 1;

  if p_visitor is not null and length(p_visitor) between 6 and 64 then
    insert into public.noor_presence (visitor_id, last_seen)
      values (p_visitor, now())
      on conflict (visitor_id) do update set last_seen = now();

    -- Cheap housekeeping: about one call in twenty sweeps yesterday's rows.
    if random() < 0.05 then
      delete from public.noor_presence where last_seen < now() - interval '1 day';
    end if;
  end if;
end;
$$;

-- Read the widget's numbers: today, online now (last 5 minutes), last 7 days.
create or replace function public.noor_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tz     text := 'Europe/Moscow';
  today  date := (now() at time zone tz)::date;
begin
  return jsonb_build_object(
    'today',  coalesce((select visits from public.noor_visits_daily where day = today), 0),
    'online', (select count(*) from public.noor_presence
                 where last_seen > now() - interval '5 minutes'),
    'total',  coalesce((select sum(visits) from public.noor_visits_daily), 0),
    'days',   coalesce((
      select jsonb_agg(jsonb_build_object('d', to_char(g.day, 'YYYY-MM-DD'), 'v', coalesce(v.visits, 0))
                       order by g.day)
      from generate_series(today - 6, today, interval '1 day') as g(day)
      left join public.noor_visits_daily v on v.day = g.day::date
    ), '[]'::jsonb),
    'updated', to_char(now() at time zone tz, 'YYYY-MM-DD"T"HH24:MI')
  );
end;
$$;

-- Lock the tables down: RLS on, no policies → only service_role can touch them.
alter table public.noor_visits_daily enable row level security;
alter table public.noor_presence     enable row level security;

-- Only the server (service_role) may execute the RPCs.
revoke all on function public.noor_hit(text)  from public;
revoke all on function public.noor_stats()    from public;
revoke all on function public.noor_hit(text)  from anon, authenticated;
revoke all on function public.noor_stats()    from anon, authenticated;
grant execute on function public.noor_hit(text) to service_role;
grant execute on function public.noor_stats()   to service_role;
