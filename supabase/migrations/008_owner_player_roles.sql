-- PHCCL 008 — Team Admin / Owner who is ALSO a Player (and the gaps between the roles).
-- Run AFTER 007 (or after 006 if you skip 007). Safe to re-run.
--
-- An account holds THREE independent things; 001–007 mixed them up:
--   ROLE        what the account may do in general           phccl_roles            (player / scorer / team_admin / admin / super_admin)
--   MEMBERSHIP  which team(s) it manages or scores for       phccl_team_scorers     (now typed: team_admin | scorer)
--   IDENTITY    which squad player it is                     phccl_player_links     (one person ↔ one player record)
--
-- Gaps found by probing a real database (see supabase/tests/owner-player-suite.sh):
--  1. An owner who also plays had no way to become a Player: link_player was admin-only, and approving a registration
--     never linked the owner to a squad slot.  → owners/Team Admins can link themselves and their own roster; approval can
--     say "owner also plays as …".
--  2. Membership was untyped. A Team Admin of team A who the league admin merely assigned as scorer to team B was treated as
--     Team Admin of B too (role is global, membership was just "a team id").  → team_role column + phccl_my_teams() returns it.
--  3. phccl_approve_registration / assign_scorer_team / link_player attached roles to UNCONFIRMED accounts (006 only fixed
--     grant_role and the claim).  → confirmed accounts only; otherwise the claim handles it after the e-mail is confirmed.
--  4. Removing Team Admin from an owner (or un-assigning them) was undone at their next sign-in because claim_my_teams
--     re-granted from teams.owner_email.  → removal now clears ownership, so it sticks.
--  5. Role revocations were not audited.  → logged.

-- ═══ 0. private schema: helpers here are NOT reachable through the REST API and are skipped by the grant loops in 003/006 ═══
create schema if not exists phccl_private;
revoke all on schema phccl_private from public, anon, authenticated;

-- ═══ 1. typed team membership ═════════════════════════════════════════════════════════════════
do $$
begin
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='phccl_team_scorers' and column_name='team_role') then
    alter table public.phccl_team_scorers add column team_role text not null default 'scorer';
    -- one-time backfill so nobody loses access they had before:
    --   a) the e-mail on the team record is the owner → team_admin
    update public.phccl_team_scorers s set team_role='team_admin'
     where exists(select 1 from public.phccl_teams t join auth.users u on lower(u.email)=lower(t.owner_email)
                   where u.id=s.user_id and t.id::text=s.team_id);
    --   b) legacy: Team Admin role with no owned team → keep Team Admin on the teams they were given
    update public.phccl_team_scorers s set team_role='team_admin'
     where exists(select 1 from public.phccl_roles r where r.user_id=s.user_id and r.role='team_admin')
       and not exists(select 1 from public.phccl_team_scorers x where x.user_id=s.user_id and x.team_role='team_admin');
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.phccl_team_scorers'::regclass and conname='phccl_team_scorers_team_role_check') then
    alter table public.phccl_team_scorers add constraint phccl_team_scorers_team_role_check check (team_role in ('team_admin','scorer'));
  end if;
end $$;

-- the caller holds the Team Admin ROLE *and* is Team Admin of THIS team
create or replace function public.phccl_owns_team(p_team_id text) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_team_scorers s
                  join public.phccl_roles r on r.user_id=s.user_id and r.role='team_admin'
                 where s.user_id=(select auth.uid()) and s.team_id=p_team_id and s.team_role='team_admin')
$$;

drop function if exists public.phccl_my_teams();
create function public.phccl_my_teams() returns table(team_id text, team_role text)
language sql stable security definer set search_path=public as $$
  select s.team_id, s.team_role from public.phccl_team_scorers s where s.user_id=(select auth.uid()) $$;

-- ═══ 2. the one place that writes a player link (private) ═════════════════════════════════════
create or replace function phccl_private.link_player(p_email text, p_name text, p_team_id text, p_team_name text, p_by uuid)
returns text language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,''))); nm text:=trim(coalesce(p_name,''));
begin
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Enter a valid e-mail address'; end if;
  if length(nm)=0 then raise exception 'Player name required'; end if;
  if length(nm)>80 then raise exception 'Player name is too long'; end if;
  insert into public.phccl_player_email_links(email,player_name,team_id,team_name,linked_by)
  values(em,nm,coalesce(p_team_id,''),coalesce(p_team_name,''),p_by)
  on conflict(email) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  -- only a CONFIRMED account is linked now; an unconfirmed one stays pending and is claimed after it confirms its e-mail
  select id into uid from auth.users where lower(email)=em and email_confirmed_at is not null;
  if uid is null then return 'pending'; end if;
  insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
  values(uid,nm,coalesce(p_team_id,''),coalesce(p_team_name,''),p_by)
  on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'player',p_by) on conflict do nothing;
  return 'linked';
end $$;
revoke all on function phccl_private.link_player(text,text,text,text,uuid) from public, anon, authenticated;

-- ═══ 3. link / unlink: admins, OR the Team Admin of that team (themselves included) ═══════════
drop function if exists public.phccl_link_player(text,text,text,text) cascade;
create function public.phccl_link_player(p_email text,p_player_name text,p_team_id text,p_team_name text) returns text
language plpgsql security definer set search_path=public,auth as $$
declare em text:=lower(trim(coalesce(p_email,''))); res text;
begin
  if not public.phccl_is_admin() then
    if coalesce(p_team_id,'')='' or not public.phccl_owns_team(p_team_id) then
      raise exception 'Only a league admin or the Team Admin of that team can link a player account' using errcode='42501'; end if;
    -- a Team Admin may not take over a link that belongs to another team
    if exists(select 1 from public.phccl_player_email_links l where l.email=em and l.team_id<>p_team_id) then
      raise exception 'That e-mail is already linked to a player in another team — ask a league admin' using errcode='42501'; end if;
  end if;
  res:=phccl_private.link_player(p_email,p_player_name,p_team_id,p_team_name,(select auth.uid()));
  perform public.phccl_log('link_player',em,trim(coalesce(p_player_name,''))||' @ '||coalesce(p_team_name,''));
  return res;
end $$;

drop function if exists public.phccl_unlink_player(text) cascade;
create function public.phccl_unlink_player(p_email text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare em text:=lower(trim(coalesce(p_email,''))); uid uuid; l public.phccl_player_email_links%rowtype;
begin
  select * into l from public.phccl_player_email_links where email=em;
  if not public.phccl_is_admin() then
    if not found or coalesce(l.team_id,'')='' or not public.phccl_owns_team(l.team_id) then
      raise exception 'Only a league admin or the Team Admin of that player''s team can unlink a player account' using errcode='42501'; end if;
  end if;
  delete from public.phccl_player_email_links where email=em;
  select id into uid from auth.users where lower(email)=em;
  if uid is not null then
    delete from public.phccl_player_links where user_id=uid;
    delete from public.phccl_roles where user_id=uid and role='player';
  end if;
  perform public.phccl_log('unlink_player',em,'');
end $$;

-- ═══ 4. approve: owner may also be a player; roles only for CONFIRMED accounts ═══════════════
drop function if exists public.phccl_approve_registration(uuid,text,text,text) cascade;
drop function if exists public.phccl_approve_registration(uuid,text,text,text,text) cascade;
create function public.phccl_approve_registration(
  p_reg_id uuid, p_note text default '', p_owner_email text default '', p_team_name text default '', p_owner_player text default '')
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare r public.phccl_team_registrations%rowtype; tid uuid; uid uuid; em text; nm text; op text:=trim(coalesce(p_owner_player,'')); pl jsonb; res text;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select * into r from public.phccl_team_registrations where id=p_reg_id for update;
  if not found then raise exception 'Registration not found'; end if;
  em:=lower(trim(coalesce(nullif(p_owner_email,''), case when r.contact like '%@%' then r.contact else '' end)));
  nm:=trim(coalesce(nullif(p_team_name,''), r.team_name));
  if op<>'' and em='' then raise exception 'Give the owner''s e-mail to link the owner as a player'; end if;
  if length(op)>80 then raise exception 'Player name is too long'; end if;
  pl:=coalesce(r.players,'[]'::jsonb);
  -- the owner-player must be in the squad: add them when the registration list missed them
  if op<>'' and jsonb_typeof(pl)='array' and not exists(
       select 1 from jsonb_array_elements(pl) e
        where lower(trim(case jsonb_typeof(e) when 'string' then e#>>'{}' else e->>'name' end))=lower(op)) then
    pl:=pl||to_jsonb(op);
  end if;
  select id into tid from public.phccl_teams where registration_id=p_reg_id;
  if tid is null then
    begin
      insert into public.phccl_teams(name,city,captain,players,registration_id,owner_email,created_by)
      values(nm,r.city,r.captain,pl,p_reg_id,em,(select auth.uid())) returning id into tid;
    exception when unique_violation then
      raise exception 'A team named "%" already exists — choose another team name', nm;
    end;
  end if;
  update public.phccl_team_registrations set status='approved', reviewed_by=(select auth.uid()),
    review_note=coalesce(p_note,''), owner_email=em, reviewed_at=now() where id=p_reg_id;
  if em<>'' then
    select id into uid from auth.users where lower(email)=em and email_confirmed_at is not null;   -- unconfirmed → claimed after confirmation
    if uid is not null then
      insert into public.phccl_roles(user_id,role,granted_by) values(uid,'team_admin',(select auth.uid())),(uid,'scorer',(select auth.uid()))
        on conflict do nothing;
      insert into public.phccl_team_scorers(user_id,team_id,team_role,granted_by) values(uid,tid::text,'team_admin',(select auth.uid()))
        on conflict (user_id,team_id) do update set team_role='team_admin';
      perform public.phccl_log('approve_owner',em,nm);
    end if;
    if op<>'' then
      res:=phccl_private.link_player(em,op,tid::text,nm,(select auth.uid()));
      perform public.phccl_log('link_owner_player',em,op||' @ '||nm||' ('||res||')');
    end if;
  end if;
  return tid;
end $$;

-- ═══ 5. sign-in claim: ownership comes from teams.owner_email; removing it (below) is what makes a demotion stick ═══
drop function if exists public.phccl_claim_my_teams() cascade;
create function public.phccl_claim_my_teams() returns integer
language plpgsql security definer set search_path=public,auth as $$
declare me uuid:=(select auth.uid()); em text; n int:=0; k int; l public.phccl_player_email_links%rowtype;
begin
  if me is null then return 0; end if;
  select lower(email) into em from auth.users where id=me and email_confirmed_at is not null;
  if em is null then return 0; end if;                                  -- unconfirmed e-mail → nothing is claimed
  insert into public.phccl_team_scorers(user_id,team_id,team_role)
    select me,t.id::text,'team_admin' from public.phccl_teams t where lower(t.owner_email)=em
    on conflict (user_id,team_id) do update set team_role='team_admin' where public.phccl_team_scorers.team_role<>'team_admin';
  get diagnostics n=row_count;
  if exists(select 1 from public.phccl_teams t where lower(t.owner_email)=em) then
    insert into public.phccl_roles(user_id,role) values(me,'team_admin'),(me,'scorer') on conflict do nothing;
    get diagnostics k=row_count;
    if k>0 then perform public.phccl_log('auto_grant_team_owner',em,'team_admin+scorer on sign-in'); end if;
  end if;
  select * into l from public.phccl_player_email_links where email=em;
  if found then
    if not exists(select 1 from public.phccl_roles where user_id=me and role='player') then
      perform public.phccl_log('auto_grant_player',em,l.player_name);
    end if;
    insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
    values(me,l.player_name,l.team_id,l.team_name,l.linked_by)
    on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name;
    insert into public.phccl_roles(user_id,role,granted_by) values(me,'player',l.linked_by) on conflict do nothing;
    n:=n+1;
  end if;
  return n;
end $$;

-- ═══ 6. assign scorer / Team Admin to a team (confirmed accounts only) ════════════════════════
create or replace function public.phccl_assign_scorer_team(p_email text,p_team_id text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; confirmed timestamptz; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if coalesce(trim(p_team_id),'')='' then raise exception 'Team required'; end if;
  select id,email_confirmed_at into uid,confirmed from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email'; end if;
  if confirmed is null then raise exception 'That account has not confirmed its e-mail yet — confirm it first'; end if;
  insert into public.phccl_team_scorers(user_id,team_id,team_role,granted_by) values(uid,p_team_id,'scorer',(select auth.uid()))
    on conflict (user_id,team_id) do nothing;                          -- never downgrades an existing Team Admin
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'scorer',(select auth.uid())) on conflict do nothing;
  perform public.phccl_log('assign_scorer_team',em,p_team_id);
end $$;

create or replace function public.phccl_assign_team_admin(p_email text,p_team_id text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; confirmed timestamptz; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if coalesce(trim(p_team_id),'')='' then raise exception 'Team required'; end if;
  select id,email_confirmed_at into uid,confirmed from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email'; end if;
  if confirmed is null then raise exception 'That account has not confirmed its e-mail yet — confirm it first'; end if;
  insert into public.phccl_team_scorers(user_id,team_id,team_role,granted_by) values(uid,p_team_id,'team_admin',(select auth.uid()))
    on conflict (user_id,team_id) do update set team_role='team_admin';
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'team_admin',(select auth.uid())),(uid,'scorer',(select auth.uid())) on conflict do nothing;
  perform public.phccl_log('assign_team_admin',em,p_team_id);
end $$;

create or replace function public.phccl_unassign_scorer_team(p_email text,p_team_id text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  delete from public.phccl_team_scorers where team_id=p_team_id and user_id=(select id from auth.users where lower(email)=em);
  -- if that person is the OWNER on the team record, clear it, otherwise the next sign-in would hand the team straight back
  update public.phccl_teams set owner_email='' where id::text=p_team_id and lower(owner_email)=em;
  perform public.phccl_log('unassign_team',em,p_team_id);
end $$;

-- ═══ 7. revoke: removing Team Admin also ends team ownership; every revoke is audited ═════════
create or replace function public.phccl_revoke_role(p_email text, p_role text default null)
returns void language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if p_role in ('super_admin','admin') and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can remove %', p_role using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=em;
  if uid is null then return; end if;
  if uid=(select auth.uid()) and (p_role is null or p_role in ('super_admin','admin')) then
    raise exception 'You cannot remove your own admin role'; end if;
  delete from public.phccl_roles where user_id=uid and (p_role is null or role=p_role)
    and (public.phccl_is_super_admin() or role not in ('super_admin','admin'));
  if p_role is null or p_role='team_admin' then
    update public.phccl_team_scorers set team_role='scorer' where user_id=uid and team_role='team_admin';
    update public.phccl_teams set owner_email='' where lower(owner_email)=em;
  end if;
  perform public.phccl_log('revoke_role',em,coalesce(p_role,'ALL'));
end $$;

-- ═══ 8. order-proof grants (same loop as 006; phccl_private is outside it on purpose) ═════════
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname like 'phccl\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname in ('phccl_log','phccl_check_password') then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;
