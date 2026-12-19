# Audit - what was checked, found, changed (Dec 2026)

## Database (tested on real Postgres 16 with a Supabase-style auth stub)
- UI needs 42 RPCs + 2 views (all `phccl_*` names in web code resolve): 001-015 provide all of them; `100_fresh_start_v2` provided 1 -> archived.
- 86 functions executed as super_admin with dummy args: 0 SQL errors. 5 anon-callable functions all have flood/length guards. Every SECURITY DEFINER has a fixed search_path; RLS on all 21 tables.
- Fresh install of 001-016 and "001-015 then 016" give an identical schema (pg_dump diff).
- Found + fixed by **016**: 5 unindexed foreign keys the app filters on; no cleanup of expired toss tokens / invites / old log rows.
- Left alone on purpose: `phccl_list_roles`, `phccl_my_email` (unused by UI but referenced by diagnostics.sql / 002 grants - zero cost), 15 audit-column FKs (tiny tables), match_events (never purged - needed for replays).
- Not re-runnable by design: 001 refuses to run twice; setup_all is for an empty project only.

## Web
- Boot crash fixed earlier (dangling FAN references).
- Archived (nothing loaded them): fixtures.js, match-extras.js, super-over.js, privacy.css, sync-manager.js, deletion-manager.js (+tests, guide).
- Removed: dead Fan Zone CSS in match-tabs.css (rules verified identical otherwise), unreferenced 215 KB font, empty root package-lock.json.
- Not touched (risk > gain without a browser): ~8% of CSS class selectors are never used (86 of 976), 21 stacked override stylesheets (build merges them into 1 file, 62 KB gzip); 177 exports not imported elsewhere (tree-shaken anyway).

## Still on you
- web/api/_upstream.js hardcodes a fallback project URL + anon key: set SUPABASE_URL / SUPABASE_ANON_KEY on Vercel and delete the fallback.
- The old admin password 'Vikash@9' was in git history: rotate it (diagnostics.sql checks), then scripts/purge-secret-history.sh if the repo was ever public.
- web/.env.local ships inside the zip: do not share the zip.
