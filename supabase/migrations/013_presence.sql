-- ═══════════════ 013 · LIVE AUDIENCE ("watching now") ═══════════════
-- Anonymous presence counter. A viewer tab sends a heartbeat every ~25 s with a random per-tab id and the PAGE it is on
-- (live / recent / stats / match:<id>). Nothing else is stored: no IP, no user agent, no account, no name.
-- "Online" = heartbeat in the last 45 s. Rows older than 10 minutes are swept opportunistically.
-- Tables are closed to anon/authenticated; the two SECURITY DEFINER functions below are the only door.

create table if not exists public.phccl_presence(
  session_id text primary key,
  page       text not null default 'other',
  last_seen  timestamptz not null default now(),
  constraint phccl_presence_sid check (session_id ~ '^[A-Za-z0-9_-]{8,64}$')
);
create index if not exists phccl_presence_seen on public.phccl_presence(last_seen desc);

create table if not exists public.phccl_presence_peak(
  day  date primary key,
  peak int  not null default 0,
  at   timestamptz not null default now()
);

alter table public.phccl_presence      enable row level security;
alter table public.phccl_presence_peak enable row level security;
revoke all on public.phccl_presence, public.phccl_presence_peak from anon, authenticated;

-- Read-only snapshot: {online, by_page:{live:3,"match:<id>":2,…}, peak_today}
create or replace function public.phccl_online_stats() returns jsonb
language sql stable security definer set search_path=public as $$
  with live as (select page from public.phccl_presence where last_seen > now() - interval '45 seconds'),
       bp   as (select page, count(*)::int c from live group by page)
  select jsonb_build_object(
    'online',     (select count(*)::int from live),
    'by_page',    coalesce((select jsonb_object_agg(page,c) from bp),'{}'::jsonb),
    'peak_today', coalesce((select peak from public.phccl_presence_peak where day=(now() at time zone 'Asia/Kolkata')::date),0));
$$;

-- Heartbeat + read in ONE call (saves a request every 25 s). Validates everything; unknown pages count as 'other'.
create or replace function public.phccl_presence_ping(p_session text, p_page text default 'other') returns jsonb
language plpgsql security definer set search_path=public as $$
declare pg text; n int; d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_session is null or p_session !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'Invalid session'; end if;
  pg := case when p_page in ('live','recent','stats') then p_page
             when p_page ~ '^match:[0-9A-Fa-f-]{8,64}$' then p_page
             else 'other' end;
  -- flood guard: a new session is refused while 20 000 are already online (existing sessions keep working)
  select count(*) into n from public.phccl_presence where last_seen > now() - interval '45 seconds';
  if n >= 20000 and not exists(select 1 from public.phccl_presence where session_id = p_session) then raise exception 'Busy'; end if;
  insert into public.phccl_presence(session_id,page,last_seen) values (p_session,pg,now())
    on conflict (session_id) do update set page = excluded.page, last_seen = now();
  if random() < 0.05 then delete from public.phccl_presence where last_seen < now() - interval '10 minutes'; end if;
  select count(*) into n from public.phccl_presence where last_seen > now() - interval '45 seconds';
  insert into public.phccl_presence_peak(day,peak) values (d,n)
    on conflict (day) do update set peak = greatest(public.phccl_presence_peak.peak, excluded.peak),
      at = case when excluded.peak > public.phccl_presence_peak.peak then now() else public.phccl_presence_peak.at end;
  return public.phccl_online_stats();
end $$;

revoke all on function public.phccl_online_stats()                from public;
revoke all on function public.phccl_presence_ping(text,text)      from public;
grant execute on function public.phccl_online_stats()             to anon, authenticated;
grant execute on function public.phccl_presence_ping(text,text)   to anon, authenticated;
