# PHCCL Live - Premier Hindi Cricket Club League

Offline-first tennis-ball cricket scoring + a public live-score arena. Phone, tablet and desktop; dark / light; English with an opt-in Hindi (हिंदी) viewer.
This repository is **source code** (Vite + vanilla JS + optional Supabase). It is not a compiled APK.

| Part | Where |
|---|---|
| Web app (scorer studio + public viewer) | `web/` |
| Database (Supabase): migrations, RLS, diagnostics, SQL attack suites | `supabase/` |
| Docs, change history, audits | `docs/` |
| Old / superseded code kept for reference only | `legacy/`, `supabase/migrations/legacy/` |
| History-scrubbing helper for a leaked secret | `scripts/purge-secret-history.sh` |

## Run it
```bash
cd web
npm install        # required first: tests and the build need the dependencies
npm test           # 249 tests (engine, laws, overthrows, standings, PIN, storage, XSS, i18n, ...)
npm run dev        # local
npm run build      # -> web/dist  (deploy to Vercel / any static host)
```
Without Supabase everything is saved on the device only. To share live scores between devices, set `url` + the **anon** key in `web/public-config.js`
(they are public by design; security comes from Row Level Security - never put the service_role key there) and run the migrations
(`supabase/migrations/README.md` has the order; start with `001_complete.sql`). Run `supabase/diagnostics.sql` after every deploy.

## Security essentials
* No default PIN: on first use of a device without Supabase you **create** a PIN. Roles in cloud mode come from the database, never from the browser.
* **Rotate** any password that ever appeared in this repo's history (the old default admin password was published) and, if the repo is/was public,
  scrub history with `scripts/purge-secret-history.sh`.
* Turn **off** "Allow new users to sign up" and turn **on** "Confirm email" in Supabase -> Authentication -> Providers -> Email.
* All dynamic text is HTML-escaped; `tests/xss.test.js` renders every main view and the public viewer with hostile names and fails on any injected markup.

## Scoring rules implemented (engine, enforced in code and tests)
Extras (wide / no-ball penalties come from the match rules), free hit, strike rotation, **overthrows** (runs ran vs boundary; never a batter's FOUR/SIX),
wickets: bowled, caught, LBW, stumped, hit-wicket, run-out, retired-out, obstructing the field, handled the ball, hit the ball twice.
Law guards: no-ball allows only run-out/obstructing/handled/hit-twice/retired-out; wide also allows stumped and hit-wicket; wickets and overs caps are enforced by the engine.
Points tables: configurable per tournament (win / tie / no-result), order = points, wins, net run rate, head-to-head.

## Not implemented yet
DLS, super over, substitutes / retired-hurt return, penalty runs, wagon wheel, auction/draft, knockout brackets, push notifications, a UI action to mark a match
"no result" (the table already supports `status:'no_result'`), and a full-site Hindi translation (the viewer's main labels are translated).

## Android
Wrap `web/` with Capacitor (`npx cap add android` inside `web/`). The old native Kotlin starter is in `legacy/` and is not supported.

More: `docs/` (rev 9-17 history, deployment checklist, privacy notes, audits).
