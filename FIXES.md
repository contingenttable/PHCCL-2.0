# PHCCL fixes — registration → team, roles, super-admin login

## RUN ORDER (Supabase → SQL Editor)
1. `001_complete.sql` (first install only — edit the password in section 5 first; it refuses to re-run)  2. **`002_roles_teams_fix.sql`**  3. **`003_hardening.sql`**  4. **`004_player_email_link.sql`**  5. **`005_superadmin_users.sql`**  6. **`006_security_hardening.sql`**  7. *(optional)* `007_lock_legacy_tables.sql`  8. **`008_owner_player_roles.sql`**  9. **`009_player_portal_link_safety.sql`** 10. **`010_match_assignments.sql`** (run in order; 009 and 010 are safe to re-run). Then run **`supabase/diagnostics.sql`**.
Then redeploy the web app. Sign in with the **password** tab: username `vikash` + the password you set in 001 (rotate it if it was ever `Vikash@9`).

## Why registrations / teams never showed
1. Settings → "Team registrations" was gated by `isAdmin()` = role **exactly** `admin`. Super admin (vikash) never saw it.
2. Approve ran 3 separate steps. Step 2 called `phccl_grant_scorer`, which did not exist in the database → error → step 3 (create the team) never ran, but step 1 had already marked the registration *approved* (so it left the pending list). Team lost.
3. Teams lived only in the approving admin's private `phccl_league_state` row — no other admin/owner/device could ever see them.
Fix: `phccl_approve_registration` now approves + creates the team + attaches the owner in ONE transaction into a shared `phccl_teams` table; the app merges those teams into the league on every sign-in; pending count badge + toast for admins.

## Other bugs fixed
- 9 RPCs called by the app did not exist (grant/revoke/list scorers, assign/unassign team, my_teams, link_player, my_profile, list_all_users) and migrations 002–005 named in the README were missing.
- One role per account (PK on user_id) and granting "scorer" overwrote "admin" (silent demotion). Now multi-role: any mix of player / scorer / team_admin / admin / super_admin.
- Role was wiped on every token refresh (~1 h) so admin buttons vanished. Preserved now.
- Login defaulted to the e-mail-code tab; `vikash@phccl.example` has no mailbox. Default is now password.
- Seeded auth user left token columns NULL → "Database error querying schema" on newer Supabase. 002 normalises them.
- Page access was only hidden in the nav, not enforced. Now enforced, union of all roles.
- New "My account" page (roles, linked player, my teams).

## Security
The old default super-admin password was printed in the README/SQL (now removed) and the Supabase anon key is in `public-config.js` (anon is fine; the password is not). Change the password in Authentication → Users now, and turn OFF "Allow new users to sign up".

## Round 2 (hardening)
- Registration form: field/size limits, max 40 players, duplicate-team guard, 500-pending cap (stops spam floods).
- Anonymous users can no longer call admin functions at all (only `phccl_submit_registration` is open to them).
- A signed-in account with no role can only open "My account" — not the studio screens.
- 8 new tests (roles, multi-role, refresh, fallback). Total 51 passing; build passes.
- Verified: SQL 001→002→003 runs and re-runs cleanly on PostgreSQL 16 with a stubbed Supabase auth schema.

## Known limits (not changed)
- Live scores poll every 5 s (no websockets). Per-ball server validation needs Edge Functions.
- The shared schedule row is owned by whoever publishes first; other non-admin scorers' schedule publishes are rejected by RLS (admins can overwrite).
- Free Supabase e-mail is rate-limited (a few codes/hour): use passwords, or add custom SMTP, for e-mail-code login.
- Not tested against your live Supabase project or on a physical device.

## Round 3 — player identity + e-mail login
- **Bug:** a player was identified by NAME across the whole league, so typing "Vikash" for a second team re-used the first team's Vikash (one record, two teams, shared stats).
- **Fix:** players are now people. A same-name player is re-used only if he is already in THAT team or is free (in no team); otherwise a new person is created. Same name inside one team is still blocked.
- **Existing duplicates:** the player profile shows a warning + **Split players** button (you choose which team keeps the original record and career; the other team gets a new player and its past innings move to it).
- **Adding a player who is already in another team** now asks you to confirm it is the same person.
- **Player e-mail:** Edit profile → "E-mail / login". Validated, lower-cased, unique. Admin saving it links the account (or marks it pending and links automatically at first sign-in). Never published on the scoreboard.
- 7 new tests (58 total) + SQL tested for existing-account, pending-account, bad e-mail and anon access.

## Round 4 — permissions + Super Admin portal
- **Team / player edit rights** (`web/perms.js`): Super Admin + Admin = every team & player; Team Admin = only their own team and its players; Scorer / Player = view only. Demo-league and Erase-all are Super Admin only. UI guard only — real enforcement needs shared server tables.
- **Super Admin portal** (Settings → Super Admin card): Manage users (search, add/remove roles, set password, delete), Create user, Grant role, Change my password. Backed by `005_superadmin_users.sql`: every function re-checks `phccl_is_super_admin()` in the database, passwords are bcrypt-hashed in Postgres (8–72 chars), the user is signed out everywhere after a reset, you cannot delete yourself / the last super admin, every action is written to `phccl_admin_log`.
- **Only a Super Admin can change passwords** (`ALLOW_SELF_PASSWORD=false` in `cloud.js`). Set it to `true` to let every account change its own password.
- **Rotate the seeded password now**: sign in as `vikash` → Settings → Super Admin → *Change my password*.

## Round 5 — "everyone is a Scorer" + security review
**Cause (front end):** in Supabase mode `isScorer()` was simply `loggedIn()`. Any account that could sign in — including one with no role, or one that just self-registered while sign-ups were open — passed the studio route guard, the header said "Scorer · name", the *Go live* button was shown, and league sync / schedule publishing ran (the database refused the writes, but the UI behaved as if the account were a scorer). The "no role → My account only" redirect also waited for the role lookup and skipped it if the lookup failed.
**Fix:** `gate.js` now separates `isSignedIn()` (may enter the account shell) from `isScorer()` (has scorer / team_admin / admin / super_admin). The router and `canAccessPage` fail closed (no roles ⇒ only *My account*), the header shows real roles, *Go live* is hidden and refused for non-scorers, and `publish`, `publishSchedule`, `pushLeague`, `pullLeague` and `deletePublished` do nothing without a scoring role. Tests: `tests/scorer-gate.test.js` (78 total pass).

**Cause (database) — found by running the SQL with an attacker's eyes (44 checks, `anon` + `authenticated`):**
| # | Hole in 001–005 | Fixed in 006 |
|---|---|---|
| 1 | An **unconfirmed** e-mail that matched a team owner / linked player was auto-given Team Admin + Scorer on first sign-in (account takeover when sign-ups are open) | claim requires a confirmed e-mail |
| 2 | `phccl_grant_role` attached roles to unconfirmed accounts | refused |
| 3 | Anyone could `INSERT` into `phccl_team_registrations` directly, bypassing the 40-player / size / duplicate / 500-pending limits | direct insert revoked; only the RPC |
| 4 | Re-running 003 re-granted internal helpers (`phccl_log`) to every user → forged audit rows | 003 + 006 keep them private |
| 5 | Role grants were not audited | every grant, and every automatic claim, goes to `phccl_admin_log` |
| 6 | The shared fixtures row belonged to the first scorer who published it | only admins may write it |
| 7 | `owner_id` (auth user id) of every published score was public | hidden from `anon` |
| 8 | Re-running 001 silently downgraded 002's functions and broke multi-role accounts; 001 contained a known password | 001 refuses to re-run and no longer contains a password |

**Not fixable from code — do in Supabase:** turn OFF *Allow new users to sign up*, turn ON *Confirm email*, rotate the old default password, then run `diagnostics.sql`.


**Live-database findings (round 5b):** the first diagnostics run showed anon could still EXECUTE 12 phccl_ functions (002 re-created them after 003) → 006 now re-applies the grant loop itself, so order no longer matters. It also found four leftover tables (`phccl_scoring_assignments`, `phccl_profiles`, `phccl_matches`, `phccl_events`) writable by the public → optional `007_lock_legacy_tables.sql`.


## Round 6 — Team Admin / Owner who is also a Player ("mind the gap")
**Model.** An account holds three independent things, and 001–007 blurred them: **role** (what it may do), **team membership** (which team it manages / scores for) and **player identity** (which squad slot it is). Every gap below came from one being used as a stand-in for another. Each was reproduced against a real PostgreSQL 16 before fixing (`supabase/tests/owner-player-suite.sh`, 51 checks; the old 44-check `attack-suite.sh` still passes).

| # | Gap | Fix |
|---|---|---|
| 1 | An owner who also plays could not become a Player: `phccl_link_player` was admin-only, the UI told Team Admins "an admin must press Link player account" (a button they cannot reach — Settings is admin-only), and approving a registration never linked the owner to a squad slot | Admin **or the Team Admin of that team** (themselves included) may link/unlink. Approve sheet: **Owner also plays as …** → one atomic step makes the owner Team Admin + Scorer + Player and adds them to the squad if the registration list missed them. Player page → *Link a login*; My account → *Link me to a player* |
| 2 | Membership was untyped: Team Admin of A who the admin merely *assigned as scorer* to B was treated as Team Admin of B (role is global, "a team id" had no type) → could edit B and its players | `phccl_team_scorers.team_role` (`team_admin`/`scorer`); `phccl_my_teams()` returns it; `perms.js` uses only Team-Admin teams. New `phccl_assign_team_admin`; Settings → *Assign scorer / Team Admin*. One-time backfill keeps everyone's existing access (owners → team_admin; legacy manual Team Admins keep theirs) |
| 3 | `phccl_approve_registration`, `assign_scorer_team`, `link_player` attached roles to **unconfirmed** e-mail accounts (006 fixed only `grant_role` and the claim) — takeover route when sign-ups are open | Confirmed accounts only; otherwise the claim applies it after the e-mail is confirmed (tested) |
| 4 | Removing Team Admin from an owner, or un-assigning them, was **undone at their next sign-in** (`claim_my_teams` re-granted from `teams.owner_email`) | Revoke / un-assign clear `owner_email` and downgrade the membership, so it sticks. Revokes are now audited |
| 5 | My account / Player link matched the player **by name only** → with two different "Vikash" (the Round 3 bug) the wrong person's career was shown | `identity.js: resolveLinkedPlayer` matches the linked team first, refuses to guess between same-name players |
| 6 | Teams page "Your team" chip compared the **local** id with server ids, so it never showed for server-created teams; a Team Admin could not see their own player's login e-mail | Fixed; chip now says *You manage this* / *You score* |

**Security notes on the new link right.** A Team Admin can only link into a team they are Team Admin of (checked in the database, not just the page), cannot take over an e-mail already linked to another team, and the helper that writes links lives in a private schema (`phccl_private`) that the grant loops in 003/006/008 cannot expose — re-running 006 after 008 is tested. All link/unlink/assign actions are written to `phccl_admin_log`.

**Not changed on purpose.** One account links to **one** player record (one person ↔ one record; if an owner is really the same person in two teams, that is one shared record). Linked players are still view-only — I did not add "edit my own profile" because that is a policy choice. Team rights are still enforced by the page only for *editing league data* (the league lives in each scorer's private row — same limit as Round 4).

**Tests.** `web/tests/owner-player.test.js` (14, total 102 pass) · `supabase/tests/owner-player-suite.sh` (51) · `supabase/tests/attack-suite.sh` (44) · `npm run build` passes (dist rebuilt).
**How the SQL was tested:** scratch PostgreSQL 16 → `tests/stub-supabase.sql` → 001 (placeholder password replaced) → 002 … 008, then both suites; 008 re-run twice; 008 applied on top of existing data (backfill checked); diagnostics run before and after 008.

## Round 7 — Team Admin editing + linked-player dashboard
- Team pages surface **Edit team** and **Add player** immediately. Existing profile edit buttons remain limited to Admins or Team Admins of the player's team(s).
- Team name and squad names synchronize through new database RPCs. Admins can create shared teams; Admins and the assigned Team Admin can update the exact team's name and roster. Migration 009 enforces the server-side scope.
- A linked Player account sees their published runs, batting average/strike rate, wickets, economy, and recent match performances under **My account**. This uses matches intentionally published with **Go live**; private/offline matches are not exposed.
- Changing a player's login replaces the previous same-player link in one database transaction. Migration 009 backfills legacy user-id links so Team Admin cross-team checks cover old installations as well.
- Team Admin edits to a player shared with an unmanaged team are blocked to prevent unintended cross-team profile changes.
- Run migration 009 and redeploy the web files. The supplied archive was not connected to or deployed against the live Supabase project; updating source files alone does not change the hosted account/database.

## Round 8 — one assigned scorer per match + Settings upgrade (migration 010, rev 15)

**Problem found.** A match id was only a client-made UUID. The first Scorer to publish it became its owner and *any* Scorer could publish *any* new id, so: two scorers could publish the same fixture, a scorer could invent a match, the creator could not hand a match to a chosen person, a finished result could be overwritten, and one account on two phones could push two different scoreboards.

**How similar apps solve it (researched).** Play-Cricket PCS, MyCricket, PlayHQ and CricHeroes all allow many people to *score* but exactly **one live scorer** whose data reaches the server; others see a "Match locked" prompt or score offline only. Hand-over is explicit (Save & Close / *Transfer Scoring Access*; CricHeroes also lets the same login resume on a new device). CrickPro lets the organiser choose "any match" or "only assigned fixtures" per scorer. The pattern adopted here: organiser/creator **assigns**, the server **enforces**, hand-over is **audited**.

| Rule (enforced in Postgres, not just the page) | Where |
|---|---|
| A match is registered with ONE assigned scorer (`phccl_match_assignments`) | `phccl_register_match` |
| Admin / Team Admin of a playing team may name anyone; a plain Scorer may only name themselves (switchable) | same |
| Only the assigned scorer can publish THAT match; every other match is refused | `phccl_publish_score` (direct table writes by scorers removed) |
| One active device per match; the assigned scorer can **take over** from a dead phone; lock expires (default 90 s) | `phccl_claim_scoring`, `p_session` |
| Change scorer / hand over: Admin, creator, Team Admin or current scorer; reason required; old scorer locked out at once; audited | `phccl_reassign_match` |
| Finished results are locked; only Admin / creator / Team Admin can re-open; Admin can override (logged) | `phccl_reopen_match` |
| Cancel a match (taken off the public page) | `phccl_cancel_match` |
| Existing published matches keep working (backfilled: publisher = scorer) | migration section 5 |

**App.** Starting a Quick Match or a fixture asks *Who will score this match?* (Admin / Team Admin) or auto-registers you (plain Scorer). The assigned scorer sees **Matches assigned to you → Start scoring** (Home, Score, My account); it opens the match with the *same id and squads*. Go live claims the device lock and offers *Take over here*. If scoring rights are lost mid-match the broadcast stops with a plain message and scoring continues offline. A creator who assigned someone else cannot score it locally.

**Settings page — diagnosis.** (1) Setup steps said "001–006" while the footer list said "…009" — now one list to 010. (2) The device-PIN card showed even when Supabase is connected, where the PIN is unused — hidden. (3) Any Admin could re-point the app at a different Supabase project/key — now Super Admin only once connected. (4) No way to see whether the database was safe — **Health check** button (`phccl_system_health`: default password, super-admin count, unconfirmed role holders, anon-callable functions, tables without RLS / public-writable, strict mode, unassigned published scores, matches whose scorer lost the role, stale live matches, migration presence). (5) Audit trail existed but was only readable in SQL — **Audit log** viewer with filter. (6) New **Match rules** (Super Admin): require assignment · scorers may self-assign · lock finished results · device-lock seconds. (7) **Match assignments** list for Admin / Team Admin / Scorer (change scorer, hand over, cancel). (8) Footer said rev 9 → rev 15.

**Tests.** `supabase/tests/match-assignment-suite.sh` (78 checks, real PostgreSQL 16) · `attack-suite.sh` (44; one check updated: scorers can no longer write scores directly) · `owner-player-suite.sh` (51) · `web/tests/assign.test.js` (11) + `match-flow.test.js` (11) → 128 JS tests · `npm run build` passes. 010 was applied twice in a row on top of 001→009 with no errors. Bugs the new suite caught while writing it: output-column name clash inside the health function (fixed with `#variable_conflict use_column`).

**Not changed on purpose / limits.** The device lock is server-side but cooperative: a scorer who clears app data gets a new device id and must *Take over* (allowed, audited). Offline scoring still works locally; publishing needs the connection. Not tested against your live Supabase project or a physical phone. After running 010, **redeploy the web files**: the old front end cannot publish once direct writes are closed. New front end on an old database still works (falls back to the old behaviour).
