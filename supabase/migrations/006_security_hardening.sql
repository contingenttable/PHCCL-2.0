-- PHCCL 006 — security hardening. Run AFTER 005. Safe to re-run.
--
-- What this closes (found in the security review):
--  1. Anyone could INSERT straight into phccl_team_registrations through the REST API (table grant + policy from 001),
--     skipping every size / duplicate / 500-pending limit that 003 put inside the RPC.  → direct insert removed.
--  2. phccl_claim_my_teams() handed Team Admin + Scorer (and a player link) to whoever signed in with the matching e-mail,
--     WITHOUT checking that the e-mail was confirmed.  With open sign-ups an attacker could register someone else's address
--     and inherit their team.  → only confirmed e-mails can claim.
--  3. phccl_grant_role() could attach a role to an account whose e-mail was never confirmed (same impersonation route).
--  4. 003's loop re-granted EXECUTE on internal helpers (phccl_log, phccl_check_password) to every signed-in user, which let
--     any account forge audit-log rows.  → helpers locked again (003 is fixed too, so a re-run cannot undo this).
--  5. Role changes were not audited.  → grants are now written to phccl_admin_log, including AUTOMATIC grants made when an
--     owner / linked player first signs in, so you can always answer "who gave this account Scorer?".
--  6. The shared fixtures row (SCHEDULE_ID) belonged to whichever scorer published first and nobody else could update it.
--     → only an admin may write that row.
--  7. owner_id (an auth user id) was readable by the public on every published score.  → hidden from anon.
--  8. Warns if the default super-admin password from the old README is still active.

-- ═══ 1. registrations: only the RPC may create them ═══════════════════════════════════════
revoke insert on public.phccl_team_registrations from anon, authenticated;
drop policy if exists "public submit registration" on public.phccl_team_registrations;

-- ═══ 2+5. claim only with a CONFIRMED e-mail; audit every automatic grant ═════════════════
drop function if exists public.phccl_claim_my_teams() cascade;
create function public.phccl_claim_my_teams() returns integer
language plpgsql security definer set search_path=public,auth as $$
declare me uuid:=(select auth.uid()); em text; n int:=0; l public.phccl_player_email_links%rowtype; owns boolean;
begin
  if me is null then return 0; end if;
  select lower(email) into em from auth.users where id=me and email_confirmed_at is not null;
  if em is null then return 0; end if;                      -- unconfirmed e-mail → nothing is claimed
  insert into public.phccl_team_scorers(user_id,team_id)
    select me,t.id::text from public.phccl_teams t where lower(t.owner_email)=em on conflict do nothing;
  get diagnostics n=row_count;
  select exists(select 1 from public.phccl_teams t where lower(t.owner_email)=em) into owns;
  if owns then
    insert into public.phccl_roles(user_id,role) values(me,'team_admin'),(me,'scorer') on conflict do nothing;
    if n>0 then perform public.phccl_log('auto_grant_team_owner',em,'team_admin+scorer on first sign-in'); end if;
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

-- ═══ 3+5. grant_role: confirmed accounts only, and logged ═════════════════════════════════
create or replace function public.phccl_grant_role(p_email text, p_role text)
returns void language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; confirmed timestamptz; em text:=lower(trim(coalesce(p_email,'')));
begin
  if p_role is null or p_role not in ('super_admin','admin','scorer','team_admin','player') then raise exception 'Unknown role'; end if;
  if p_role in ('super_admin','admin') and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can grant %', p_role using errcode='42501';
  elsif p_role in ('scorer','team_admin','player') and not public.phccl_is_admin() then
    raise exception 'Admins only' using errcode='42501';
  end if;
  select id,email_confirmed_at into uid,confirmed from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email — create it in Supabase → Authentication → Users first'; end if;
  if confirmed is null then raise exception 'That account has not confirmed its e-mail yet — confirm it first, then grant the role'; end if;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,p_role,(select auth.uid()))
  on conflict (user_id,role) do nothing;
  perform public.phccl_log('grant_role',em,p_role);
end $$;

-- ═══ 4. internal helpers are NOT callable by signed-in users ═════════════════════════════
revoke execute on function public.phccl_log(text,text,text) from public, anon, authenticated;
revoke execute on function public.phccl_check_password(text) from public, anon, authenticated;
revoke execute on function public.phccl_claim_my_teams() from public, anon;
grant  execute on function public.phccl_claim_my_teams() to authenticated;
revoke execute on function public.phccl_grant_role(text,text) from public, anon;
grant  execute on function public.phccl_grant_role(text,text) to authenticated;

-- ═══ 4b. order-proof function grants (002/004/005 re-create functions with Supabase's default public/anon EXECUTE) ═══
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

-- ═══ 6. only admins write the shared schedule row ═════════════════════════════════════════
drop policy if exists "owner creates score" on public.phccl_public_scores;
create policy "owner creates score" on public.phccl_public_scores for insert to authenticated
  with check(owner_id=(select auth.uid()) and public.phccl_is_scorer()
             and (id<>'00000000-0000-0000-0000-000000000002'::uuid or public.phccl_is_admin()));
drop policy if exists "owner updates score" on public.phccl_public_scores;
create policy "owner updates score" on public.phccl_public_scores for update to authenticated
  using(owner_id=(select auth.uid()) and public.phccl_is_scorer()
        and (id<>'00000000-0000-0000-0000-000000000002'::uuid or public.phccl_is_admin()))
  with check(owner_id=(select auth.uid()) and public.phccl_is_scorer()
        and (id<>'00000000-0000-0000-0000-000000000002'::uuid or public.phccl_is_admin()));

-- ═══ 7. public readers get the score, not the owner's account id ═════════════════════════
revoke select on public.phccl_public_scores from anon;
grant  select(id,published,score_snapshot,updated_at) on public.phccl_public_scores to anon;

-- ═══ 8. still using the password that shipped in the old README / 001? ═══════════════════
do $$
begin
  if exists(select 1 from auth.users where email='vikash@phccl.example' and encrypted_password=crypt(coalesce(current_setting('phccl.known_password',true),''),encrypted_password)) then
    raise warning E'\n\n*** SECURITY: vikash@phccl.example STILL USES THE PUBLISHED PASSWORD. Anyone who has seen the source can sign in as Super Admin. ***\n*** Change it NOW: sign in as vikash → Settings → Super Admin → Change my password, or run in this editor:\n***   update auth.users set encrypted_password=crypt(''YOUR-NEW-STRONG-PASSWORD'',gen_salt(''bf'')) where email=''vikash@phccl.example'';\n';
  end if;
end $$;
