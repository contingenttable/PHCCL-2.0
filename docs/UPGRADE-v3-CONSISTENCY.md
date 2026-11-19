# v3 consistency upgrade

## Audit findings
- 22 stacked stylesheets (285 kB CSS), each adding its own tokens: `--lx-*`, `--vp-*`, `--ease-*`, `--dur-*`.
- 20+ distinct border-radius literals (3px … 28px); 10 different transition durations; ~20 magic z-index values.
- Tabular numerals applied in only 9 of 22 files, so live scores could jitter.
- Reduced-motion handled in 15 places, forced-colors / high-contrast / print barely at all.
- exporter.js is both statically and dynamically imported (Vite warning; harmless but defeats the lazy chunk).
- One 518 kB JS chunk (Hindi packs and QR library bundled into the main chunk).

## Changes
- `web/tokens.css` (loaded first): 4px spacing grid, 6-step radius, type scale, motion durations and curves, 3 elevations, named z-layers, 44px hit target.
- `web/consistency.css` (loaded last): re-points every legacy namespace to the token scale; one focus ring; 44px touch targets; shared radii on primitives; tabular numerals on scores and tables; one reduced-motion rule; prefers-contrast and forced-colors support; hover only on hover-capable devices; safe-area padding; print stylesheet for scorecards.
- `vite.config.js`: separate `vendor-qr` and `lang-hi` chunks (main JS 518 kB to 468 kB, better cache reuse).
- `sw.js`: cache bumped to `phccl2-v37-consistency`.
- `tests/consistency.test.js` (6 new tests); `tests/prestige.test.js` updated for the new final layer.

## Verification
- `npm test`: 453 / 453 pass. `npm run build`: passes.
- Headless Chromium, phone 390 px dark and desktop 1280 px light: renders, zero page errors.
- Not done: physical devices, live Supabase, and a pixel-level visual regression across every screen.

## Next steps (deliberately not done in one pass)
1. Merge the 22 stylesheets into ordered layers (`@layer tokens, base, components, views, overrides`), deleting the `!important` overrides (~80).
2. Migrate the 20 radius literals and 10 durations in each file to the tokens, one file at a time with screenshot diffs.
3. Split the studio (scorer) and public viewer into separate entry chunks so spectators never download scorer code.
4. Rotate any credential that was ever committed (see README, Security essentials).

## Addendum: runtime polish
- `web/update.js`: "A new version is ready — Refresh" bar on a service-worker upgrade (never auto-reloads a scorer mid-over; not shown on first install).
- First paint now shows a skeleton instead of a bare "Loading…" card; `aria-busy` is cleared when the first real view renders.
- `<meta name="color-scheme" content="dark light">` avoids a white flash before the theme boots.
- Tests: 457 passing (4 new in `tests/update.test.js`). Build passes; headless Chromium (phone) shows zero page errors, skeleton replaced by the real view.

## Addendum: team fixtures + Quick Match cards
- `web/fixture-card.js` (new): team-page "Upcoming matches" are now cards — date block, both team crests (logo or initials), Today / Tomorrow / In N days chip, time, venue, round label, Playing-XI state and the same `declarexi` action as before. Status colours: amber = today and XI still pending, green = XI ready, red = postponed / past due. Dates are parsed by hand, so "YYYY-MM-DD HH:mm" works on Safari too. No Home / Away wording (project rule).
- `web/qm-ui.js`: Quick Match cards get team crests (local team logos are looked up by name in `assign-ui.js`), a Time · Toss · Backup readiness meter, an accessible card name, and an animated top edge while live. All buttons and `data-act` hooks are unchanged. The open-queue card gets crests too.
- `web/cards.css` (new): token-only styling, dark and light, reduced-motion and no-hover-on-touch aware; linked between `match-tabs.css` and `prestige.css`.
- Tests: 468 passing (11 new in `tests/cards.test.js`). Visual check in headless Chromium: phone dark and desktop light.

## Addendum: result cards, tournament fixtures, home rows, Hindi
- **Result / live match card** (`ui.js` `matchCard`): trophy mark on the winning side; a live chase strip with progress bar (target reached %), CRR and RRR; `data-state` (live / done / upcoming / postponed) for styling; group role and "A versus B" accessible name. Existing score rows, buttons and `data-act` hooks are unchanged.
- **Tournament fixtures** (`views2.js`): each row has a calendar tile, a status accent bar (played / live / postponed / cancelled) and the result line with trophy for played fixtures. Rows with Playing-XI buttons move the actions to their own line so team names never wrap.
- **Home "Upcoming fixtures"** (`views.js`): the raw date text became a "Today · 4:30 pm" / "In 3 days · 9:00 am" chip, amber for today and red when past due.
- **Shared pieces** in `fixture-card.js`: `dateBlock`, `whenLabel`, `whenParts`, `dayDistance`.
- **Hindi**: every new label is translated, plus previously untranslated ones that these screens show (Start scoring, Toss, Time, Backup, Set winner, Start, Match not started, Today, Tomorrow, "In N days" and the Playing XI labels).
- **Tests**: 471 passing (14 new in `tests/cards.test.js`). Verified by rendering the real views with the demo league in headless Chromium (phone dark, desktop light).

## Addendum: end-to-end + visual safety net (`npm run e2e`)
- `web/scripts/e2e.mjs`: serves `dist/`, opens the real app headless in local mode (no Supabase) with the demo league and a frozen clock, and visits 14 screens on a phone (dark) and a desktop (light) = 28 checks. Fails on uncaught/console errors, content past the screen edge, icon-only controls with no accessible name, images without alt, and visual change against `web/visual/baseline/` (0.02% pixel tolerance).
- Verified it is not vacuous: two clean runs give 0 diffs; a deliberately changed chip radius and a deliberately oversized heading are both caught.
- First real finding: the tournament fixture edit / swap / delete buttons had no accessible name. Fixed (`aria-label` + title, English and Hindi).
- Fixed in the runner itself: the app sets `overflow-x: clip`, so `scrollWidth` can never show overflow; the check now measures every element instead.
- Public viewer cards (live / result / upcoming) now carry the same `data-state` hooks as the studio cards, and upcoming ones show a "Today · 4:30 pm" chip.
- New dev dependencies: `playwright-core`, `pngjs`, `pixelmatch`. See `web/visual/README.md`. Baselines are only comparable on the same OS/browser; record your own with `npm run e2e:update` first.
- Tests: 473 passing.
- Deliberately NOT done: splitting the scorer code out of the spectator bundle. About 386 KB of the 722 KB source graph is studio-only, but `app.js` imports it all statically and uses it from about 40 handlers; splitting needs an interaction test suite (create team, start match, score balls) first, because this net only covers rendering.
