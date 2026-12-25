-- PHCCL 007 — OPTIONAL. Lock tables left over from an older version of the project.
-- diagnostics.sql found these publicly WRITABLE in your live database; this app never uses them.
-- Before running, look at what they hold:   select count(*) from public.phccl_matches;  (etc.)
-- Safe to re-run. It only removes the public (anon) write rights; signed-in access and the data are untouched.
-- If another app of yours uses these tables, skip this file and instead write proper RLS policies for them.
do $$
declare t text;
begin
  foreach t in array array['phccl_scoring_assignments','phccl_profiles','phccl_matches','phccl_events'] loop
    if to_regclass('public.'||t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke insert, update, delete, truncate on public.%I from anon', t);
    end if;
  end loop;
end $$;
