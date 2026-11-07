# PHCCL 2.0 — Project analysis and UI update

## What the project is

PHCCL is an offline-first cricket scorer whose primary interface lives under `web/`. It is a vanilla JavaScript ES-module app built with Vite and can be wrapped for Android using Capacitor. Scoring data and team logos are stored locally; optional Supabase REST publishing shares public score snapshots. The public viewer polls for updates and remains read-only.

## Why team logos were missing on Live scores

The scorer stored a team logo on each team record, but the public viewer rendered team badges using only team names. In addition, `buildSnapshot()` intentionally omitted logos, so viewers on other devices had no logo bytes to render. Initials therefore appeared in the live cards and match pages even when a team logo existed in the scorer.

## Changes made

- Added validated, size-limited raster team-logo data to published match snapshots and upcoming-fixture snapshots. Public snapshot normalization rejects unsupported image types and logo payloads above 120,000 characters.
- Reused team logos in the live scoreboard, upcoming fixtures, recent results, and match-detail header, with initials retained as the fallback.
- Framed uploaded crests with a contained fit so they remain legible rather than being cropped like player portraits.
- Improved the active-batting-team highlight, small-screen score spacing, card focus/hover feedback, and the arrival animation for new over-ball chips. Directional route transitions use shared motion tokens and the reduced-motion preference is respected.
- Updated team-editor copy and README notes to make public logo sharing explicit.
- Added regression tests for safe logo normalization, schedule snapshots, and rendered live-score markup.

## Existing architecture and limits

- Viewer routes: `#/v/live`, `#/v/recent`, `#/v/stats`, and `#/v/match/<id>`.
- Scorer routes use local data and can publish score snapshots through Supabase. The viewer polls approximately every five seconds; this is not a real-time subscription.
- A published score row created before this change has no logo data. On another device, its logos appear after the scorer next successfully publishes an update. On the scorer's own device, local team data can serve as a fallback.
- Logos remain local unless the associated match is broadcast. Once broadcast, the logos are part of public score data; use only artwork intended for public display.

## Security item noticed during review

The supplied README contains a literal admin username/password. If that password is still active in the deployed Supabase project, rotate it immediately and avoid distributing a live credential in source documentation. The README says to change it, but the exposed value should still be treated as compromised if it was ever used.

## Verification

- `node --test tests/*.test.js`: **36 passed**.
- JavaScript syntax checks passed for the changed runtime modules and snapshot tests.
- `npm run build`: **passed**. Vite printed existing notices that the classic `theme-boot.js` and `public-config.js` scripts are left unbundled; these are non-fatal.
- Android compilation and visual testing on physical devices were not performed in this environment.

## UX upgrade (rev 2.1)

- Scorer console: scoreboard and keypad share one screen. Phone: keypad docked above the bottom bar (`--navh` is measured in `app.js`); desktop: keypad beside the scoreboard.
- Home: "Continue scoring" card for a live match; the marketing hero shows only for an empty league.
- Fonts self-hosted (`fonts.css`, `fonts/`), CSP no longer allows Google Fonts. Service-worker cache bumped to `phccl2-v9-ux`.
- Toast moved to the top and sized to its text; points-table header alignment fixed; `--dim` text token now meets WCAG AA.
- All visual changes are in `web/ux.css` (loaded last). New tests: `web/tests/ux.test.js` (137 tests total, all passing).

## Viewer + player card upgrade (rev 2.2)

- **One player card everywhere.** New `web/playercard.js` holds the single player tile (`playerCard`, `cardRow`, `roleOf`, `ROLES`). The Teams-tab *Player directory* and each team's *Squad* tab now render the exact same card (avatar ring, team, role + designation / Top-scorer tags, Mat · Runs · Wkts, Avg · SR · Eco). The legacy `.pcard` tile is no longer used. Squad "Top scorer / Top wickets" tags compare within the squad.
- **Viewer redesign** (Live, Recent, Stats, Match) in the new `web/viewer-pro.css`, loaded after `ux.css`: ambient aurora backdrop, floating pill navigation (bottom bar on phones), glass cards with accent edges, gradient LIVE chip, active-batting-team highlight, status ribbons, dark and light themes, `prefers-reduced-motion` respected.
- **New viewer features** (`web/viewer.js`): chase / overs progress bar with required run rate on live cards and the match hero; Live ribbon (Live · Upcoming · Finished); Recent ribbon (matches · runs · top score) and winner crown on result cards; Stats podium (2nd · 1st · 3rd) with the remaining ranks as bars scaled to the leader; icon stat tiles; strike-rate column on the match batting table.
- Service-worker cache bumped to `phccl2-v10-viewer-pro`. `dist/` rebuilt.
- Tests: `web/tests/viewer-pro.test.js` added → **148 tests, all passing**. Visual checks were done in headless Chromium (390 px phone and 1280 px desktop, dark and light) against the demo league; not tested on physical devices or against your live Supabase project.

## Release Desk (rev 2.3) — release / de-assign players

- **Who:** Team Admin releases players from the team(s) they manage; Admin and Super Admin from any team. Only Super Admin can override the live-match lock.
- **What:** `web/release.js` (engine), `web/release-ui.js` (sheet, log, restore), `web/release.css`. Releasing removes the player from ONE team's squad only — profile and career stats stay and the player becomes a free player.
- **UI:** release icon on every squad card, "Release desk" button (multi-select / bulk), live impact check, reason chips + note, "Recently released" strip with Restore on the team page, global "Release log" in Settings for admins, "Release from <team>" on the player page.
- **Safety:** live-match lock (Team Admin blocked, Super Admin override is flagged), all-or-nothing bulk release, Captain/Vice-Captain tag removed for team-less players and restored on undo, history in `db.releases` + `db.audit`.
- **Also fixed:** duplicate `export const myEmail` in `cloud.js` (a SyntaxError that stopped the whole app from loading); stale `phccl2-v10` assertion in `viewer-pro.test.js`.
- Tests: `web/tests/release.test.js` → 158 tests total, all passing. `npm run build` passes. SW cache → `phccl2-v13-release`.

## Live audience (rev 2.4)

- **Run `supabase/migrations/013_presence.sql` in the SQL editor first** — without it the pill simply stays hidden.
- `web/presence.js` (engine), `web/presence-ui.js` (pill + popover), `web/presence.css`. Viewer tabs heartbeat every 25 s (paused while the tab is hidden); signed-in staff get the same pill read-only every 30 s. No Supabase → no pill (it never fakes a number).
- Popover: rolling big number with trend, sparkline, per-page bars (Live / Recent / Stats / Match pages / Other), "watching this match", today's peak (IST), freshness and a privacy line.
- Limit: with an anonymous public key anyone can send fake heartbeats; a 20 000-session flood guard protects the DB but the number is a social-proof indicator, not an audited analytics figure.
- Tests: `web/tests/presence.test.js`; `attack-suite.sh` has 6 new presence checks (needs a Postgres with the migration to run).

## UI/UX upgrade (rev 2.5)
See `UIUX-AUDIT.md`. New: `web/luxe.css`, `web/luxe.js`, `web/tests/luxe.test.js`. Tests: 171 passing. SW cache → `phccl2-v15-luxe`.
