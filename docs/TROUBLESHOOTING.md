# PHCCL — quick troubleshooting

**First step, always:** open `https://<your-site>/api/health`

| You see | Meaning | Fix |
|---|---|---|
| `"ok":true,"database":"up"` | Site + database fine | Reload the app (hard refresh if old UI) |
| `"database":"unreachable"` / 503 | Supabase paused or down | Open Supabase dashboard -> Restore project (free plan pauses after ~1 week idle) |
| `"env":"using built-in fallback"` | Vercel env vars not reaching the code | Set `SUPABASE_URL` + `SUPABASE_ANON_KEY` for **Production**, then Redeploy |
| `"presence":"missing..."` | "Watching now" counter not installed | Run `supabase/migrations/013_presence.sql` in the SQL editor, then `notify pgrst, 'reload schema';` |

**"failed to parse filter (rest/v1/...)"** — fixed in `api/c.js` (strips the stray path key the Vercel rewrite adds). Do not replace `api/c.js` with an older copy.

**After every deploy:** bump `CACHE` in `sw.js` so phones drop the old version.

**Backups:** the app keeps a daily copy inside the browser and takes one right when a match ends, but that copy lives on the same phone. After a match, download a file from Settings (the app reminds you after 3 days).

**Before match day:** Settings -> General -> **Match-day checklist** (internet, cloud sign-in, live sync, squads, backups), then open `/api/health`. Test scoring on one phone while watching Live on another.
