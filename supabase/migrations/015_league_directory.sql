-- 015 · League directory — every signed-in account (Player included) can SEE all teams and their squads.
-- Before this, phccl_list_teams only answered for admins / assigned scorers and the league backup is private per scorer,
-- so a Player login opened Teams and found it empty.
-- Read-only, names only: no e-mail, no mobile, no owner. Safe to re-run.

create or replace function public.phccl_league_directory()
returns table(id uuid,name text,city text,captain text,players jsonb)
language plpgsql stable security definer set search_path=public as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode='42501'; end if;
  return query
    select t.id,t.name,t.city,t.captain,
           coalesce((select jsonb_agg(case when jsonb_typeof(e)='string' then e else to_jsonb(e->>'name') end)
                     from jsonb_array_elements(coalesce(t.players,'[]'::jsonb)) e
                     where coalesce(case when jsonb_typeof(e)='string' then e#>>'{}' else e->>'name' end,'')<>''),'[]'::jsonb)
    from public.phccl_teams t order by t.name;
end $$;
revoke execute on function public.phccl_league_directory() from public,anon;
grant execute on function public.phccl_league_directory() to authenticated;

-- Admin / Super Admin: push teams that only exist in their private league backup into the shared table, so players can see them.
-- p_teams = [{"id":"<uuid>","name":"…","players":["A","B"]}]. Existing teams (same id or same name) are updated, never duplicated.
create or replace function public.phccl_sync_teams(p_teams jsonb)
returns integer language plpgsql security definer set search_path=public,auth as $$
declare e jsonb; n int:=0; nm text; roster jsonb; tid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can publish teams' using errcode='42501'; end if;
  if jsonb_typeof(p_teams)<>'array' or jsonb_array_length(p_teams)>200 then raise exception 'Teams must be a list of at most 200'; end if;
  for e in select * from jsonb_array_elements(p_teams) loop
    nm:=trim(coalesce(e->>'name','')); roster:=coalesce(e->'players','[]'::jsonb);
    if nm='' or length(nm)>60 or jsonb_typeof(roster)<>'array' or jsonb_array_length(roster)>40 then continue; end if;
    begin tid:=(e->>'id')::uuid; exception when others then tid:=null; end;
    update public.phccl_teams set players=roster,name=nm
      where (tid is not null and id=tid) or lower(trim(name))=lower(nm);
    if not found then
      insert into public.phccl_teams(id,name,players,created_by) values(coalesce(tid,gen_random_uuid()),nm,roster,(select auth.uid()))
      on conflict do nothing;
    end if;
    n:=n+1;
  end loop;
  return n;
end $$;
revoke execute on function public.phccl_sync_teams(jsonb) from public,anon;
grant execute on function public.phccl_sync_teams(jsonb) to authenticated;
