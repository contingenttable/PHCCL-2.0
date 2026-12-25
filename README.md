# PHCCL 2.0

Cricket management, live scoring and broadcast graphics for the Patna High Court Cricket League. It runs in the browser on any phone, works without
signal, and needs no paid service.

| Folder | What it holds |
|---|---|
| `web/` | The app (plain JavaScript modules, Vite), its edge functions in `web/api/`, and its tests |
| `supabase/migrations/` | The database, as numbered SQL files. `setup_all.sql` is all of them in one file |
| `supabase/tests/` | Row-level-security and function tests, run on a scratch Postgres |
| `docs/API.md` | The public read-only score API |
| `docs/BROADCAST.md` | Broadcast Studio, OBS and YouTube Live |
| `docs/LED-SHOW.md` | LED board animations and sound: match day use, rules, licences |

## Set up

1. **Database.** In a Supabase project open the SQL editor. For a new project run `supabase/setup_all.sql`. For an existing one run only the numbered files it
   does not have yet, in order. Files are run by hand; nothing runs them for you.
2. **Hosting.** Import the repository in Vercel and set the root directory to `web`. Add the environment variables `SUPABASE_URL` and `SUPABASE_ANON_KEY`
   (the publishable key, never the secret one). The browser never sees either; it talks to `/_c` on the same site.
3. **Check.** Open `/api/health` on the site. Then sign in as an Admin and open Settings, Health check.
4. **Password.** Change the first Super Admin password straight after the first sign-in.

Update 018 adds confirmed deletion, player IDs in the team directory, Broadcast Studio, match reports and season archives. Without it the app still
scores and publishes; those parts say that the update is needed.

## Work on it

```
cd web
npm install
npm run dev          # local
npm test             # rules, statistics, API, permissions
npm run e2e          # screenshots: two phones and a desktop, compared with visual/baseline
npm run e2e:update   # accept the new look
npm run e2e:live     # scoring offline, reconnecting, two phones on one match, confirmed deletion, reports
npm run load         # simulated spectators
../supabase/tests/run.sh   # database rules (needs Postgres 16)
```

Browser tests use Chrome from `CHROME_PATH`, or `npx playwright-core install chromium`. `scripts/sim-cloud.mjs` stands in for the database there.
Baselines depend on the browser and operating system, so refresh them once on a new machine before comparing.

## Rules of the house

- `web/engine.js` holds the cricket rules. Everything else reads from it.
- `web/styles/` loads in order and `system.css` comes last. New styles go inside its one `@layer system` block; colours and spacing come from its variables.
- New text on public pages needs a Hindi entry in `web/i18n-hi2.js`.
- The database decides who may do what. The app only hides buttons.
