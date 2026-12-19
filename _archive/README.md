# _archive
Parked, not used by the running app (nothing imports them; the UI never calls their database objects).
- `supabase/migrations/100_fresh_start_v2.sql` - an alternate schema the UI does NOT match (UI needs the 001-015 schema; use supabase/setup_all.sql).
- `web/sync-manager.js`, `web/deletion-manager.js` (+ tests, INTEGRATION-GUIDE.md) - built for that v2 schema, never wired into the app.
- `web/fixtures.js`, `match-extras.js`, `super-over.js`, `privacy.css` (+ tests) - modules the project's own tests say must stay removed.
Restore anything with `git mv`.
- `legacy/android-kotlin-starter` - an early native Kotlin attempt with its own (outdated) scoring engine; its own README says do not ship it. The supported Android build is the Capacitor wrapper of `web/`.
