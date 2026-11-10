# Player login: teams + squads fix (rev 2.6)

**Root cause:** teams/squads lived only in the scorer's private league backup and `phccl_list_teams` (admins / assigned scorers only). A Player account therefore opened Teams on an empty local database.

**Fix**
1. Run `supabase/migrations/015_league_directory.sql` (SQL editor). Adds `phccl_league_directory()` (any signed-in account, names only, no e-mail/mobile) and `phccl_sync_teams()` (admin only).
2. Redeploy `web/`. After sign-in, Player accounts load the directory and see every team + squad; re-sync when the tab is reopened.
3. When an Admin / Super Admin signs in, teams that only exist in their private backup are copied to the shared table automatically (so players see them) — **admin must sign in once after running 015**.

**Upgrades:** "Your team" hero + gold-edged own team card on top of Teams, "You" badge on your own squad card (`web/luxe-ultra.css`), clear hint if migration 015 is missing. SW cache `phccl2-v22-player-squads`. Tests: 195 passing.

**Limit:** a player device has no ball-by-ball data, so squad cards show "Yet to play" unless matches were published with Go live (player portal in My account shows those).

# Luxe Ultimate (rev 2.7)
- `web/luxe-ultimate.css` (loaded last): obsidian dark tokens, Manrope/DM Sans hierarchy, refined cards / sticky-header tables / headers, glowing 1px accent border on live matches (`:has(.chip.live)`), zero-CLS rules (fixed-size numerals, aspect-ratio logos, `scrollbar-gutter`, `contain`, `content-visibility` on player grids), touch-scroll tuning, transform-only skeleton shimmer, full button state set (hover / active / focus / disabled / loading).
- Skeleton loaders: live + upcoming (`skelLive`), leaderboards (`skelBoard`), squads (`skelSquad`, shown while the league directory loads).
- Click dispatcher in `app.js` puts a button in a loading state (`data-busy`) when an async action takes >140 ms; it clears when done or when the action opens a sheet. Double-taps are ignored while busy.
- SW cache `phccl2-v23-luxe-ultimate`. Tests: 196.

# Ultimate Player Card (rev 2.8)
- `web/ultimate-card.js` + `ultimate-card.css`: FIFA-style collectible card per player. Six attributes (BAT, PWR, CON, BWL, ECO, FLD) and an overall rating computed from career stats + MVP / Player-of-the-match; tiers Bronze <60, Silver 60, Gold 70, Elite 80, Legend 90+. Players with no matches are an unrated Rookie (50).
- Player page → **Player card** button: 3-D pointer-tilt holographic card (flip-in reveal, glow for Elite/Legend), **Share** (native share sheet with the PNG where supported) and **Save image** (1080×1500 PNG painted on a canvas, no external libraries, works under the CSP).
- Ratings are a fun, transparent formula (see `rate()`), not an official ranking. SW cache `phccl2-v24-ultimate-card`. Tests: 201.
