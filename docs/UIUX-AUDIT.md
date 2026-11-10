# PHCCL 2.0 — UI/UX audit and upgrade (rev 2.5)

Reviewed in headless Chromium (390 px phone, 1360 px desktop, dark + light) on the demo league.

## Screen map
- **Viewer arena (public):** `#/v/live`, `recent`, `stats`, `match/<id>`, `register`, `broadcast/<id>`, `toss`, `score-invite`. Nav: Live · Recent · Stats.
- **Gate:** `#/login` — device PIN pad, or email/password / email code with Supabase.
- **Scorer studio:** Home, Score, Matches, Match centre, Teams, Team, Player, Cups, Stats, Settings, My account. Phone nav: Home · Matches · Score · Stats · More (Teams, Cups, Settings under More). Visibility is role-based.
- **In-page tabs:** Matches filter; Match centre (Summary, Scorecard, Commentary, Analysis, Squads); Team (Overview, Squad, Matches, Stats & manage); Player (Overview, Batting, Bowling, Fielding, Matches); Stats (Leaders, Batting, Bowling, Teams, Records, Points).

## Defects found and fixed
| # | Problem | Fix |
|---|---------|-----|
| 1 | `.pad` meant both "padding utility" and "4-column keypad grid", so every `card pad` became a 4-col grid (Roles card crushed) | Keypad renamed `.keypad` in `styles.css`, `pro.css`, `ux.css`, `views.js`; `.card.pad{display:block}` safeguard |
| 2 | Tab strips clipped with no hint | `luxe.js` + mask fades, active tab centred, scroll-snap |
| 3 | Wide tables clipped silently | Same edge fades on `.tscroll` |
| 4 | Viewer (emerald/indigo) and scorer (lime) looked like two products | Viewer adopts the lime accent tokens in both themes |
| 5 | Match centre repeated team names (H1 + hero); Delete as loud as Share | H1 visually hidden (kept for screen readers); Delete demoted to a quiet text action |
| 6 | Home: 5 tiles + 3 identical cards | One "pulse" strip + one "League leaders" card |
| 7 | Team cards repeated a 4-box grid | Slim card: record, win %, form |
| 8 | Player-of-the-match name collided with its breakdown | Stacked layout |
| 9 | Player Overview showed empty "—" blocks | Collapsed to "No data yet" |
| 10 | Settings opened with a wall of steps; list stopped at 010 | Collapsible guide, lists through 013 |
| 11 | Score button covered the last content on phones | Extra bottom padding |

## Not changed (recommendations)
- `public-config.js` ships a live Supabase URL + anon key. Anon keys are meant to be public; confirm RLS with `supabase/diagnostics.sql`.
- Default PIN the built-in default is in the source and README; change it on first use.
- Ten stylesheets (~4,000 lines) layer overrides on each other; consolidating them into one token file is the next big maintainability win.
- Scorer Stats and Viewer Stats are separate implementations of near-identical screens.

## Rev 2.6 — fewer repeats, luxe finish
**Removed duplicates (each action now lives in exactly one place)**
- Settings: only in the account menu (removed from the side/bottom nav and the *More* sheet). *More* on phones is now just Teams and Cups.
- My account: only in the account menu (removed from *More*).
- Public viewer: one eye icon in the top bar (removed from the account menu; shown on phones too).
- Team page: *Edit team* / *Add player* / *Delete team* live only in the banner action bar. The Squad tab keeps only squad-specific *Release desk*. The *Manage* card is gone.
- Team tabs 4 → 3: Overview (now lists all matches) · Squad · Stats. A saved `teamTab` of `matches` falls back to Overview.

**Luxe v2 (appended to `luxe.css`, presentation only)** — champagne-gold hairlines, frosted top bar and nav, gradient-edge cards with hover lift, glowing active tab pill, sheen on primary buttons, tabular numerals, staggered page entrance (respects reduced motion). SW cache bumped to `phccl2-v17-lux`.

## Rev 2.7 — Settings inside My account, Luxe Ultra
- **Settings now lives under My account** as a second tab (*Account · Settings*, with the pending-registrations count). `#/settings` redirects to it, so old links and the device-PIN studio still work. The account menu has one row: *My account* (PIN mode: *Settings*).
- **Luxe Ultra (luxe.js + luxe.css)** — cursor spotlight on cards, subtle 3-D tilt on team/player cards and banners, button ripples, scroll-reveal for content below the fold, count-up stat numbers, scroll-progress hairline in the top bar, smooth light/dark cross-fade, drifting aurora (desktop), live pulse on LIVE badges and Go-live, springy sheets and toasts, glowing input focus, themed scrollbars. Live refreshes (`#view[data-stable]`) never replay animations. Everything is disabled under `prefers-reduced-motion`; mouse-only effects are skipped on touch. SW cache `phccl2-v18-ultra`.
