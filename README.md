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
npm test           # 509 tests (engine, laws, standings, win-probability, overthrows, PIN, storage, XSS, i18n, Hindi commentary, reminders, lite viewer, ...)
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

## Two bundles: spectators and scorers
`index.html` loads `boot.js`, which looks at the URL **before** downloading any app code:
* spectator links (`#/v/live`, `#/v/match/...`, `#/v/stats`, `#/live`, empty hash) load the small **lite viewer** (`viewer-app.js`, about half the JavaScript of the full app, Hindi tables and QR / export helpers only when used);
* everything else (`#/login`, `#/home`, `#/v/toss/...`, `#/v/register`, `#/v/broadcast/...`) loads the full app (`app.js`). A spectator who taps *Sign in* is reloaded into the full app; if the lite bundle ever fails to load, the full app is the fallback.
`viewer-actions.js` holds every spectator tap handler and is shared by both, `route-mode.js` decides which half a URL belongs to. `tests/lite-viewer.test.js` fails if the lite bundle starts pulling in scorer code or the two routers disagree.

## Viewer features
Live scores, ball-by-ball commentary (English, or **Hindi** lines for auto-generated balls; comments the scorer typed stay as typed), match story, win probability, phase stats (in the CSV export), awards, rivalries, Fan Zone predictions,
share cards, calendar download, **"match starting soon" reminders** (bell button: in-app alert 15 minutes before while the page is open, plus a ready WhatsApp message in English or Hindi).
Reminders are **not** background push: waking a closed page needs a push server (VAPID keys), which this project does not have. *Add to calendar* is the way to be reminded with the app closed.

## Scorer / admin features
Tournament planner (round robin, groups, knockouts, clash detection), Super Over (single implementation in `engine.js`), no-result / abandoned, retired / timed out / penalty runs / substitutes, undo, manual revised target,
Playing XI, Quick Match with toss + scorer invite links, OBS overlay (`overlay.html`), exports (CSV / print), configurable tie-breakers.

## Not implemented yet
DLS auto-calculation (a manual revised target exists), wagon wheel, auction / draft UI, background push notifications, sponsor banners, a screen for player-vs-player comparison (`comparePlayer` in `winprob-calc.js` is logic only), full Hindi translation (viewer labels, dates in reminders and auto commentary are Hindi; scorer screens are English).

## Housekeeping notes
* CSS is loaded as ordered layers (`index.html` link order = cascade order). See `docs/CSS-LAYERS.md` before adding another file.
* Older feature write-ups are in `docs/archive/`.

## Android
Wrap `web/` with Capacitor (`npx cap add android` inside `web/`). The old native Kotlin starter is in `legacy/` and is not supported.

More: `docs/` (rev 9-17 history, deployment checklist, privacy notes, audits, archive).
