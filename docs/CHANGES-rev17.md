# Rev 17 - overthrows + scoring-law guards

## Overthrows (rewritten)
Old sheet asked only "total" and "completed before the throw", so:
* strike rotation was wrong whenever overthrow runs were physically run (1 + 1 run overthrow rotated the strike);
* an overthrow total of 4 or 6 was counted as the batter's FOUR/SIX (stats, MVP, viewer, "FOUR!" banners);
* wide / no-ball penalty was hard-coded to 1, ignoring match rules; no-ball could not take byes/leg-byes.

Now: `overthrowEvent()` in `qm-config.js` (pure, tested). Scorer enters **runs ran** + **overthrow runs** + **ran / boundary**.
Strike follows the runs physically run. Events carry `overthrow:n`; `isFour/isSix` ignore them. Public snapshots carry `ot` so viewers show a plain run chip ("4ot") instead of a FOUR.

## Laws enforced by the engine (`record`)
* No-ball: only run-out / obstructing / handled-ball / hit-twice / retired-out.
* Wide: those plus stumped and hit-wicket.
* Wickets cap (`rules.maxWickets`) and overs cap (`rules.maxBalls`, passed by the app) - the engine no longer relies on the UI.
* New dismissals: Obstructing the field, Handled the ball, Hit the ball twice (never credited to the bowler).
* Wicket sheet: Delivery (Normal / Wide / No ball) is now offered for stumped, hit-wicket and the new kinds; wide/no-ball penalty from match rules.

## Security hygiene
* `003_admin_roles.sql` (legacy, not for fresh installs) no longer contains a working default password; it refuses to run until edited.
* STILL TO DO BY YOU: rotate the `vikash` admin password in Supabase if it was ever `Vikash@9`, and purge it from git history (git filter-repo) if the repo is public.

Tests: 213 (was 201). `npm install` is needed before `npm test`.

## Rev 17 (part 2) - the rest of the audit
* **PIN:** no factory PIN (7258). First use = create a PIN; weak PINs rejected (1111, 1234, 7258 ...). Old devices keep working but are nagged to change.
* **XSS:** `tests/xss.test.js` renders all main studio views + the public viewer with hostile data (jsdom). No injection was found; the test now guards it.
* **Standings:** per-tournament points (win/tie/no-result), `no_result`/`abandoned` matches, order = points, wins, NRR, head-to-head.
* **Storage:** localStorage full -> league is saved to IndexedDB (`idb.js`), newest copy wins at start-up; corrupt JSON is kept aside instead of being replaced by an empty league.
* **Migrations:** the four legacy files moved to `supabase/migrations/legacy/` (number clashes gone). Stale Kotlin app moved to `legacy/`.
* **Sharing:** real PNG `og:image` (1200x630), PNG + maskable icons, apple-touch-icon, `summary_large_image` - WhatsApp/Facebook previews now show an image.
* **Hindi:** opt-in language button (`i18n.js`); English remains default.
* **Housekeeping:** `npm audit` clean, README rewritten and docs moved to `docs/`, `scripts/purge-secret-history.sh`, Capacitor app name "PHCCL Live", public-config note.
* **Tests:** 249 (was 201).

## Deliberately NOT changed (needs a browser / server to do safely)
CSS consolidation (18 files / 252 KB), JS code-splitting, splitting the dense `app.js`, server-side presence rate-limit (no Postgres here to test SQL),
SEO for hash routes (needs SSR/prerender), password rotation and git-history scrub on your live repo.
