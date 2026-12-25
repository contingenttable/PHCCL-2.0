-- ═══════════════════════════════════════════════════════════════════════
-- RESET: wipes EVERYTHING in the `public` schema (all PHCCL tables, data, functions, policies).
-- Use ONLY on a test / empty project, e.g. one where 100_fresh_start_v2.sql was run by mistake.
-- Users in Authentication → Users are NOT deleted. Then run setup_all.sql once.
-- ═══════════════════════════════════════════════════════════════════════
drop schema public cascade;
create schema public;
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all   on schema public to postgres, service_role;
alter default privileges in schema public grant all on tables    to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;
