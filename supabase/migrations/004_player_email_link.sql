-- PHCCL 004 — link a player to a login by E-MAIL. Run after 003. Safe to re-run.
-- Admin types the player's e-mail on the player profile. If the account exists → linked now.
-- If not → saved as "pending" and claimed automatically the first time that e-mail signs in.

create table if not exists public.phccl_player_email_links(
  email text primary key,
  player_name text not null, team_id text not null default '', team_name text not null default '',
  linked_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now());
alter table public.phccl_player_email_links enable row level security;
revoke all on public.phccl_player_email_links from anon, authenticated;

drop function if exists public.phccl_link_player(text,text,text,text) cascade;
create function public.phccl_link_player(p_email text,p_player_name text,p_team_id text,p_team_name text) returns text
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Enter a valid e-mail address'; end if;
  if length(trim(coalesce(p_player_name,'')))=0 then raise exception 'Player name required'; end if;
  insert into public.phccl_player_email_links(email,player_name,team_id,team_name,linked_by)
  values(em,trim(p_player_name),coalesce(p_team_id,''),coalesce(p_team_name,''),(select auth.uid()))
  on conflict(email) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  select id into uid from auth.users where lower(email)=em;
  if uid is null then return 'pending'; end if;
  insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
  values(uid,trim(p_player_name),coalesce(p_team_id,''),coalesce(p_team_name,''),(select auth.uid()))
  on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'player',(select auth.uid())) on conflict do nothing;
  return 'linked';
end $$;

drop function if exists public.phccl_unlink_player(text) cascade;
create function public.phccl_unlink_player(p_email text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare em text:=lower(trim(coalesce(p_email,''))); uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  delete from public.phccl_player_email_links where email=em;
  select id into uid from auth.users where lower(email)=em;
  if uid is not null then
    delete from public.phccl_player_links where user_id=uid;
    delete from public.phccl_roles where user_id=uid and role='player';
  end if;
end $$;

-- On sign-in: claim approved teams (from 002) AND any pending player link for this e-mail
drop function if exists public.phccl_claim_my_teams() cascade;
create function public.phccl_claim_my_teams() returns integer
language plpgsql security definer set search_path=public,auth as $$
declare me uuid:=(select auth.uid()); em text; n int:=0; l public.phccl_player_email_links%rowtype;
begin
  if me is null then return 0; end if;
  select lower(email) into em from auth.users where id=me;
  insert into public.phccl_team_scorers(user_id,team_id)
    select me,t.id::text from public.phccl_teams t where lower(t.owner_email)=em on conflict do nothing;
  get diagnostics n=row_count;
  if exists(select 1 from public.phccl_teams t where lower(t.owner_email)=em) then
    insert into public.phccl_roles(user_id,role) values(me,'team_admin'),(me,'scorer') on conflict do nothing;
  end if;
  select * into l from public.phccl_player_email_links where email=em;
  if found then
    insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
    values(me,l.player_name,l.team_id,l.team_name,l.linked_by)
    on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name;
    insert into public.phccl_roles(user_id,role,granted_by) values(me,'player',l.linked_by) on conflict do nothing;
    n:=n+1;
  end if;
  return n;
end $$;

revoke execute on function public.phccl_link_player(text,text,text,text), public.phccl_unlink_player(text), public.phccl_claim_my_teams() from public, anon;
grant execute on function public.phccl_link_player(text,text,text,text), public.phccl_unlink_player(text), public.phccl_claim_my_teams() to authenticated;
