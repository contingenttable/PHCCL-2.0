# PHCCL fixes — registration → team, roles, super-admin login

## RUN ORDER (Supabase → SQL Editor)
1. `001_complete.sql` (first install only — edit the password in section 5 first; it refuses to re-run)  2. **`002_roles_teams_fix.sql`**  3. **`003_hardening.sql`**  4. **`004_player_email_link.sql`**  5. **`005_superadmin_users.sql`**  6. **`006_security_hardening.sql`** (002–006 are safe to re-run; always in this order). Then run **`supabase/diagnostics.sql`**.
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
