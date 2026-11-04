-- PHCCL 003 — hardening. Run after 002. Safe to re-run.

-- 1. Public registration: size limits, duplicate guard, no spam floods
create or replace function public.phccl_submit_registration(
  p_team_name text, p_captain text, p_contact text, p_city text, p_players jsonb, p_notes text)
returns uuid language plpgsql security definer set search_path=public as $$
declare new_id uuid; pl jsonb:=coalesce(p_players,'[]'::jsonb);
begin
  if length(trim(coalesce(p_team_name,'')))=0 then raise exception 'Team name required'; end if;
  if length(trim(coalesce(p_captain,'')))=0 then raise exception 'Captain name required'; end if;
  if length(trim(coalesce(p_contact,'')))=0 then raise exception 'Contact required'; end if;
  if length(p_team_name)>60 or length(p_captain)>80 or length(p_contact)>80 or length(coalesce(p_city,''))>60
     or length(coalesce(p_notes,''))>1000 then raise exception 'One of the fields is too long'; end if;
  if jsonb_typeof(pl)<>'array' or jsonb_array_length(pl)>40 or octet_length(pl::text)>8000 then
    raise exception 'Player list must be at most 40 names'; end if;
  if exists(select 1 from public.phccl_team_registrations
            where lower(trim(team_name))=lower(trim(p_team_name)) and status in ('pending','approved')) then
    raise exception 'A registration for "%" already exists', trim(p_team_name); end if;
  if (select count(*) from public.phccl_team_registrations where status='pending')>=500 then
    raise exception 'Registrations are temporarily full — contact the league admin'; end if;
  insert into public.phccl_team_registrations(team_name,captain,contact,city,players,notes)
  values(trim(p_team_name),trim(p_captain),trim(p_contact),trim(coalesce(p_city,'')),pl,coalesce(p_notes,''))
  returning id into new_id;
  return new_id;
end $$;

-- 2. Anonymous visitors must not even be able to CALL admin functions (they refused before; now they cannot reach them)
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname like 'phccl\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname not in ('phccl_submit_registration','phccl_log','phccl_check_password') then   -- internal helpers stay private
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;
