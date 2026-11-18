# PHCCL — final update (all upgrades in one)

**Fixes**
- `web/api/c.js` gateway: strips the stray path key that caused "failed to parse filter (rest/v1/...)"; 15 s upstream timeout (504).
- Service worker never caches `/api/` (health reports are always live). Cache version: `phccl2-v37-consistency`.

**New**
- `/api/health`: database, env (set / fallback), presence (watching-now) status, `checkedAt` stamp.
- In-app Health check: one report at a time, "Checked <time>" + Run again.
- Match-day checklist (Settings -> General -> Your data): internet, cloud sign-in, live sync, teams, squads, backups.
- Backups: snapshot the moment a match ends; reminder to download a file after 3 days.
- 17-team format (4 groups 4+4+4+5, crossover QF, SF, 3rd place, Final = 36 matches).
- Match screens say "Team A / Team B" (no home / visitor).
- Premium match cards + VS hero (`prestige.css`, loads last).
- Friendly error text with Retry on the Live page; Hindi for all new text.

**Needs Supabase (once):** run `supabase/migrations/013_presence.sql`, then `notify pgrst, 'reload schema';` for the "watching now" counter.

**Docs:** `docs/TROUBLESHOOTING.md` — start with `/api/health`.
