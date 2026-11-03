-- PHCCL 009 — keep player identity links consistent during account changes.
-- Run AFTER 008_owner_player_roles.sql. Safe to re-run.
-- Existing app rows are keyed by auth user id; the e-mail link table is the scoped Team Admin guard.
-- Backfill old links first so Team Admin restrictions also cover databases upgraded from 002–003.
insert into public.phccl_player_email_links(email,player_name,team_id,team_name,linked_by)
select lower(u.email),l.player_name,l.team_id,l.team_name,l.linked_by
from public.phccl_player_links l
join auth.users u on u.id=l.user_id
where coalesce(trim(u.email),'')<>''
on conflict (email) do nothing;

-- Replace the link for the SAME player/team as one transaction. A failure leaves the old login intact.
create or replace function public.phccl_link_player(
  p_email text,p_player_name text,p_team_id text,p_team_name text
) returns text
language plpgsql security definer set search_path=public,auth as $$
declare
  em text:=lower(trim(coalesce(p_email,'')));
  nm text:=trim(coalesce(p_player_name,''));
  tid text:=coalesce(p_team_id,'');
  res text;
  old_link record;
  old_uid uuid;
begin
  if not public.phccl_is_admin() then
    if tid='' or not public.phccl_owns_team(tid) then
      raise exception 'Only a league admin or the Team Admin of that team can link a player account' using errcode='42501';
    end if;
    if exists(select 1 from public.phccl_player_email_links l where l.email=em and l.team_id<>tid) then
      raise exception 'That e-mail is already linked to a player in another team — ask a league admin' using errcode='42501';
    end if;
  end if;
  if exists(select 1 from public.phccl_player_email_links l
             where l.email=em and (lower(trim(l.player_name))<>lower(nm) or l.team_id<>tid)) then
    raise exception 'That account is already linked to a different player — unlink it first' using errcode='23505';
  end if;

  -- Remove a superseded login for this same squad player only. This is safe for Team Admins because
  -- the permission check above scopes them to the team whose link is being replaced.
  for old_link in
    select l.email,l.player_name,l.team_id
    from public.phccl_player_email_links l
    where lower(trim(l.player_name))=lower(nm) and l.team_id=tid and l.email<>em
    for update
  loop
    delete from public.phccl_player_email_links where email=old_link.email;
    select u.id into old_uid from auth.users u where lower(u.email)=old_link.email;
    if old_uid is not null then
      delete from public.phccl_player_links l where l.user_id=old_uid
        and lower(trim(l.player_name))=lower(nm) and l.team_id=tid;
      if not exists(select 1 from public.phccl_player_links l where l.user_id=old_uid) then
        delete from public.phccl_roles r where r.user_id=old_uid and r.role='player';
      end if;
    end if;
  end loop;

  res:=phccl_private.link_player(p_email,nm,tid,coalesce(p_team_name,''),(select auth.uid()));
  perform public.phccl_log('link_player',em,nm||' @ '||coalesce(p_team_name,''));
  return res;
end $$;
revoke execute on function public.phccl_link_player(text,text,text,text) from public,anon;
grant execute on function public.phccl_link_player(text,text,text,text) to authenticated;


-- Shared team name + squad metadata. Team Admins can change only a team assigned to them;
-- full Admin/Super Admin can create and update any team.
create or replace function public.phccl_create_team(p_team_id uuid,p_name text,p_players jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare nm text:=trim(coalesce(p_name,'')); roster jsonb:=coalesce(p_players,'[]'::jsonb);
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can create teams' using errcode='42501'; end if;
  if nm='' or length(nm)>60 then raise exception 'Team name must be 1–60 characters'; end if;
  if jsonb_typeof(roster)<>'array' then raise exception 'Players must be a list'; end if;
  if jsonb_array_length(roster)>40 then raise exception 'A team can have at most 40 players'; end if;
  insert into public.phccl_teams(id,name,players,created_by)
  values(p_team_id,nm,roster,(select auth.uid()));
  return p_team_id;
exception when unique_violation then
  raise exception 'A team with that name or ID already exists';
end $$;

create or replace function public.phccl_update_team(p_team_id text,p_name text,p_players jsonb default '[]'::jsonb)
returns void language plpgsql security definer set search_path=public,auth as $$
declare nm text:=trim(coalesce(p_name,'')); roster jsonb:=coalesce(p_players,'[]'::jsonb);
begin
  if not public.phccl_is_admin() and not public.phccl_owns_team(coalesce(p_team_id,'')) then
    raise exception 'Only a league admin or the Team Admin of this team can update it' using errcode='42501';
  end if;
  if nm='' or length(nm)>60 then raise exception 'Team name must be 1–60 characters'; end if;
  if jsonb_typeof(roster)<>'array' then raise exception 'Players must be a list'; end if;
  if jsonb_array_length(roster)>40 then raise exception 'A team can have at most 40 players'; end if;
  if not exists(select 1 from public.phccl_teams where id::text=p_team_id) then raise exception 'Team not found in the shared league'; end if;
  update public.phccl_teams set name=nm,players=roster where id::text=p_team_id;
  perform public.phccl_log('update_team',nm,p_team_id);
exception when unique_violation then
  raise exception 'A team with that name already exists';
end $$;
revoke execute on function public.phccl_create_team(uuid,text,jsonb),public.phccl_update_team(text,text,jsonb) from public,anon;
grant execute on function public.phccl_create_team(uuid,text,jsonb),public.phccl_update_team(text,text,jsonb) to authenticated;
