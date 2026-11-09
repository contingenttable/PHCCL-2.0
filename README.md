# local — Premium Cricket Scorer (revision 9)

Offline-first tennis-ball cricket scoring with a Cricbuzz / CricHeroes-style interface. Works on phone, tablet and desktop, in dark and light themes. **This is source code — not a compiled APK, not a deployed site and not a certified scoring service.**

## One assigned scorer per match (rev 15)

Whoever creates a match (Admin, Team Admin of a playing team, or a Scorer for their own match) names **one** scorer. The database lets only that account publish that match, from one device at a time, and locks the result once it is finished. Change scorer / hand over / cancel / re-open are audited. Super Admin → Settings has **Match rules**, **Health check** and **Audit log**. Run `010_match_assignments.sql`, then redeploy. Details: `FIXES.md` Round 8.

## Roles: Team Admin / owner who is also a Player (rev 14)

One account can be Team Admin **and** Player **and** Scorer. Three separate things are tracked: **roles** (what you may do), **team membership** (Team Admin of A, only Scorer for B) and **player identity** (which squad slot you are). A Team Admin may link themselves — or any player of a team they manage — to a login without a league admin (Player page → *Link a login*, or My account → *Link me to a player*). The approval sheet has *Owner also plays as …*. Run migrations `008_owner_player_roles.sql` and `009_player_portal_link_safety.sql` for these controls.
Team Admins now have visible **Edit team** and **Add player** actions on their team page. Team name and squad-name changes are synced through a team-scoped database RPC. Linked players see stats and recent performances from matches intentionally published with **Go live** under *My account*; unpublished/private matches are not exposed to player accounts.

## Security notes (rev 12)

* **Signed in ≠ Scorer.** A signed-in account only gets a role when an admin grants one (or a confirmed team owner / linked player signs in). Accounts with no role see only *My account*; the studio, *Go live* and league sync need a real Scorer / Team Admin / Admin / Super Admin role, and the database enforces it with RLS regardless of what the page shows.
* **Email/Mobile Privacy (rev 15.1).** Only super admins and users themselves can see email addresses and mobile numbers (migration 012). All admin functions show `***@***.***` for other users' emails unless you're a super admin. Registration contact info (which may contain phone numbers) is also redacted. See `PRIVACY.md` for details.
* Turn **off** *Allow new users to sign up* and turn **on** *Confirm email* in Supabase → Authentication → Providers → Email. People who need access are created by a Super Admin (Settings → Super Admin → Create user).
* Run `supabase/diagnostics.sql` after every deploy: it lists who holds which role and flags any leftover default password, auto-grant trigger or over-open table.
* Never commit a password. The old default password was published in earlier copies of this repo — treat it as compromised and rotate it.
* `001_complete.sql` is for the very first run only and now refuses to run again once 002+ exist.

## Rev 8.1 — live arena polish

* Fixed missing team logos in the live viewer: public match snapshots now carry validated, size-limited raster team logos, and the live, upcoming, recent and match-detail views render them. Earlier published rows do not contain logos; they gain them when the scorer next publishes an update.
* Team logos are local by default. When a match is broadcast, its logos are sent with the public score snapshot, so only use logos you are comfortable sharing publicly.
* Refined live-score hierarchy with a clear batting-team highlight, cleaner logo framing, tighter small-screen score spacing, and smoother ball-arrival / card feedback. Motion continues to respect the device reduced-motion preference.

## Run it

```bash
cd web
npm install
npm run dev        # Vite dev server  → http://localhost:5173
npm run build      # production build → dist/   (serve dist/ with any static server)
```
> **Note (rev 16):** a plain `python -m http.server` on `web/` no longer works — the app imports `qrcode-generator` as a bare module, which only Vite can resolve (you would see “Loading…” forever). Always run through Vite, or serve the built `dist/`.
Open **Settings → Load demo league** (or Home → Load demo league) to explore every screen with 4 teams, 7 matches and 32 players.

## What's new in revision 16 — passwords for everyone, one account menu

* **Every signed-in role can change its own password** (Admin, Team Admin, Scorer, Player — not only Super Admin): account button (top-right, all screen sizes) → **Change password**, or **My account → Security**. The current password is re-checked first; strength meter, show/hide, live “passwords match” hint; you stay signed in. Kill-switch: `ALLOW_SELF_PASSWORD` in `cloud.js`.
* **Forgot password** on the sign-in page. Real e-mail accounts get a one-time code (set the code + new password on the same screen). **Username accounts (`…@phccl.example`) have no mailbox**, so they are told to ask a Super Admin (Settings → Manage users → Set password). For e-mail codes, Supabase → Authentication → Email Templates → *Reset Password* must contain `{{ .Token }}` (the default template only has a link).
* **Temporary-password nudge** (`014_password_nudge.sql`, optional): accounts a Super Admin creates or resets are flagged and the person is asked to choose their own password at next sign-in. It is a prompt, not a lock — see the comment at the top of the migration. The migration was not run against a live Postgres when it was written: try it on a staging project first.
* **One account menu on tablet and desktop too.** “My account” used to be reachable only from the phone’s *More* sheet; it now lives behind the account button everywhere. The header no longer carries separate Sign-out / Viewer icons; Settings lost its duplicate *Scorer account* card, *Go live* button and *Change my password* button.
* Fixed: three missing icons (`link`, `settings`, `mail`), an unhandled “Transition was skipped” rejection, duplicated *Quick match* on Matches, stale migration list in Settings. Tests: 179 (was 171).

## What's new in revision 8 — admin login, Vercel-ready, effects

* **Admin login by username.** Sign in with username `vikash` (the app turns it into `vikash@phccl.example`) and the password **you chose in `001_complete.sql` section 5** before running it (the file refuses to run with the placeholder). The password lives only in Supabase — it is not in the web code. Change it any time in Settings → Super Admin → *Change my password*.
* **Roles enforced by the database.** New `phccl_roles` table: only `admin` / approved `scorer` accounts can publish live scores (RLS), so open sign-ups can no longer publish. Admins get Settings → *Scorers* to approve / remove scorers.
* **Vercel-ready.** `web/vercel.json` (security headers, immutable asset caching, no-cache service worker) and a build step that writes `public-config.js` from `SUPABASE_URL` / `SUPABASE_ANON_KEY` environment variables.
* **Effects (`fx.js` + end of `premium.css`):** touch ripples, route progress line, rotating aurora border + 3D tilt on the sign-in card, magnetic primary buttons, tennis-ball confetti (sign-in, six, match result), springy sheets, live-chip heartbeat, richer page / shared-card / studio-morph transitions. All disabled under `prefers-reduced-motion`.

### Deploy to Vercel
1. Supabase → SQL Editor: run `001_complete.sql`, then `002_roles_teams_fix.sql`, `003_hardening.sql`, `004_player_email_link.sql`, `005_superadmin_users.sql`, `006_security_hardening.sql`, optionally `007_lock_legacy_tables.sql`, then `008_owner_player_roles.sql`, `009_player_portal_link_safety.sql`, `010_match_assignments.sql`, `011_qwick_match.sql`, `012_email_mobile_privacy.sql`, `013_presence.sql` and (optional) `014_password_nudge.sql` (in that order). Run `supabase/diagnostics.sql` and review any FAIL. Auth → Providers → Email: turn **off** "Allow new users to sign up" and turn **on** "Confirm email".
2. Push this folder to GitHub.
3. Vercel → Add New Project → import → **Root Directory = `web`**.
4. Environment Variables: `SUPABASE_URL` = `https://PROJECT.supabase.co`, `SUPABASE_ANON_KEY` = publishable / anon key (never service_role). Optional `PHCCL_USER_DOMAIN` (default `phccl.example`, must match the SQL).
5. Deploy → *Scorer login* → `vikash` + the password you chose in step 1.

## What's new in revision 7 — ultra-premium polish

* **Device PIN pad.** Without Supabase the scorer gate is now a tactile 0–9 keypad with dot indicators (physical keyboard works too). **First time on a device the PIN is the built-in default.** After that: *Settings → Security → Change PIN* (needs the current PIN, 4–8 digits, the factory PIN can't be re-chosen). Stored as a salted PBKDF2 hash; wrong attempts back off (2 s, 4 s, 8 s …). Unlock plays a short ball-spin / fade, wrong PIN shakes the dots and vibrates on Android.
* **Viewer arena now follows the theme.** It used to be dark-only; it now has a full light palette, and a theme button in its header. Light-theme contrast bug fixed (batting-team name was white on white).
* **Theme switch transition:** the new theme grows as a circle from the toggle button.
* **Directional page transitions:** tabs slide left/right depending on where you are going; chrome stays still.
* **Ambient art:** slow aurora glow + film grain behind everything; tennis ball now has felt-fuzz texture and rim light; cards have a pointer-following spotlight; primary buttons have a sheen sweep; staggered entrance on every route (not replayed on same-page refreshes like each scored ball or 5 s polling).
* **Alignment:** audited 11 screens × phone/tablet/desktop × dark/light for horizontal overflow. Fixed: tablet header overflow, Points-table overflowing on phones, lone live-match card not filling its row.
* All new styling lives in `web/premium.css` (loaded after `styles.css`); respects `prefers-reduced-motion`.

> The default PIN is in the source on purpose (you asked for it), so treat it as a *convenience lock*: change it on first use. Real access control is still Supabase auth + RLS.

## What's new in revision 6 — two separate apps in one

| | **Viewer arena** (public, no login) | **Scorer studio** (sign-in required) |
|---|---|---|
| Routes | `#/v/live` · `#/v/recent` · `#/v/stats` · `#/v/match/<id>` | `#/home`, `#/score`, `#/teams` … (anything else) |
| Look | Deep-charcoal glass UI, own bottom nav | Existing embossed scorer UI |
| Data | Read-only published snapshots (polled every 5 s; falls back to a preview of this device's matches when Supabase isn't connected) | Local data on the scorer's device |
| Can write? | **No** — there is no scoring control in the viewer bundle path | Yes, and can **Go live** |

* **Login-gated scoring.** Opening any studio route while signed out redirects to the gate. With Supabase configured the gate takes email + password or a passwordless **email code**; "Keep me signed in" moves the session from `sessionStorage` to `localStorage`. Without Supabase it falls back to a device PIN (PBKDF2, 150k iterations, back-off after wrong attempts).
* **Go live** (scorer header): after confirming, every recorded ball is pushed (debounced ~1 s) as a public snapshot — teams, scores, batters/bowlers, last balls, commentary. Stopping the broadcast un-publishes the match. A glowing bar on top of the studio shows state: emerald = live & synced, topaz flow = syncing/offline, ruby = error.
* **Viewer arena:** Live window with slot-machine rolling digits, emerald/ruby flash on runs/wickets; Recent gallery (scroll-snap carousel with tilt/scale physics, card → full page shared-element transition); Statistics hub (top scorers, wickets, sixes, team analytics) computed from every published match.
* **Transitions:** View Transitions API — slide for tabs, shared element for match cards, a liquid circle from the tap point when entering/leaving the studio. Skipped automatically for `prefers-reduced-motion` and browsers without the API.
* **Balls:** every ball chip, the logo, hero and empty states are now lit tennis-ball spheres with seams (red stitched ball for a wicket, blue for a four, amber for extras).
* **Haptics:** short vibration on keypad taps (Android; iOS Safari ignores `navigator.vibrate`).

**Security honesty:** the real access control is Supabase RLS (`002_live_publish.sql`): the public can only `SELECT` published rows; only the signed-in owner can insert/update their own rows. The sign-in gate and the device PIN are front-end gates — they keep casual users out of the studio but cannot stop someone who edits the page in dev-tools from seeing the studio *UI* (they still cannot publish without a valid Supabase session). Public rows are type-coerced before rendering and everything is HTML-escaped. Not implemented: server-side validation of each ball (needs Edge Functions), realtime websockets (polling instead), league-admin scorer approval.

## What's in revision 5

**Design system** — dark/light/auto theme, embossed (raised) buttons, nav tabs, segmented controls and keypad; debossed inputs; glass cards. Layouts: phone = bottom bar with centre Score button, tablet = left rail, desktop = top tray. Free assets only: Lucide icons (ISC), Manrope + DM Sans (OFL), no tracking.

**Scorer console** — big keypad (0–6, W), extras sheet (wide / no-ball with runs from bat/bye/leg-bye / byes / leg-byes), wicket sheet (7 dismissal types, who is out, fielder, run-out runs), automatic next-batter and new-bowler prompts, no bowling consecutive overs, optional max-overs-per-bowler, free-hit rule, undo with reason (reopens a finished innings/match), chase meter (target, need, RRR), keyboard scoring on desktop (0–6, W, U), toss + players-per-side in Quick Match.

**Match centre** — Summary (player of the match, top performers), full Scorecard (dismissals, extras, did-not-bat, fall of wickets), Commentary by over with filters, Analysis (Worm, Manhattan, scoring-shot donut, partnerships), Squads. Share to WhatsApp / copy.

**Profiles** — Player: role, MVP points, career tabs (batting / bowling / fielding / matches), form chart, innings & spell logs, achievement badges. Team: win-rate ring, form, record, top batter/bowler, squad cards, matches, head-to-head, manage.

**Statistics** — 9 leaderboards (runs, wickets, sixes, fours, strike rate, average, economy, fielding, MVP), batting and bowling tables, team table, records, points tables with form; every view can be filtered by tournament.

**Tournaments** — single/double round-robin, fixtures with Start / Edit (reason audited), points table, orange/purple cap leaders.

**Fixes carried in this revision** — Vite `build` script now runs `vite build`; static files (service worker, manifest, public-config) are copied to `dist`; service worker no longer fails to install on hashed build assets; Settings pointed at the wrong SQL file; live-page polling pauses in background tabs and fetches 20 rows instead of 60; content-security-policy added.

## Code map (`web/`)
`engine.js` scoring rules · `insights.js` analytics (MVP, leaderboards, profiles) · `charts.js` SVG charts · `views.js`, `views2.js` pages · `sheets.js` dialogs · `app.js` router + actions · `styles.css` design system · `demo.js` demo league · `cloud.js` Supabase publishing.

## Tests
```bash
cd web && node --test tests/*.test.js     # 128 tests: engine, permissions, player portal, public snapshots + viewer aggregation
```
Tests cover the scoring engine and that analytics reconcile with it (over series, partnerships, run breakdown, team W/L/T, leaderboards). They do **not** certify full cricket-law correctness, Supabase RLS, or Android builds. UI was exercised in headless Chromium on phone / tablet / desktop in both themes.

## Known limits
The full scoring league backup remains per-account; the shared server sync covers team name/squad names, while Player accounts see only scorecards intentionally published with **Go live**. Keep exported backups. DLS, super-over, substitutes and wagon-wheel (needs shot-direction input) are not implemented. Publishing is manual and polling-based. Not for paid/official tournaments without further testing.

## Supabase public scoreboard (manual publication)

1. Create a Supabase project on the current Free plan; obtain the **Project URL** and **publishable / anon key**. Never enter a `service_role` or secret key in a browser.
2. Run **only** `supabase/migrations/002_live_publish.sql` in SQL Editor for the new public scoreboard feature. The older `001_phccl.sql` is an incomplete experimental schema and is not needed by this feature.
3. In Supabase Auth create the scorer users (and disable open sign-ups). Email-code sign-in also needs "Confirm email" / OTP enabled. In the web app Settings enter the project URL and publishable key; the studio then asks scorers to sign in.
4. Create a Quick Match and tap **Go live** in the studio header; confirm the public publication of player names/scores.
5. Any visitor to the same hosted site who has the same Supabase URL and public key saved on their device can view the Live Website tab. **Important**: this client-local configuration is not distributed to public visitors automatically. To make it publicly accessible on Vercel, edit `web/public-config.js` to set the **public project URL and publishable / anon key** before deploying; do not include secret keys. Without this step first-time visitors cannot see matches.
6. Viewers poll every 5 seconds while the arena is open. The scorer session lives in `sessionStorage` (until the tab closes) or `localStorage` if "Keep me signed in" is ticked.

**Security note:** RLS restricts publication to the authenticated user who owns the row. This is NOT league-wide admin approval. Any Supabase Auth user you allow to register could publish a score **under their own match ID**. For a public league, disable open signup and provision authorized scorer accounts yourself. Publish only non-sensitive, consented names and match information. Configure authentication rate limits, HTTPS, and backups in Supabase.

## Vercel deployment

Vercel project Root Directory = `web`; install command = `npm install`; build command = `npm run build`; output directory = `dist`. The website can also be hosted as static HTML+JS+CSS without any database. Note Vercel Hobby's non-commercial conditions and usage limits.

## Android app (Capacitor packaging)

Install Node 22+, Android Studio and the Android SDK on your computer. Within `web`:

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Build a debug APK in Android Studio (Build > Build APK[s]) or from `web/android` with `gradlew assembleDebug`. Expect `web/android/app/build/outputs/apk/debug/app-debug.apk` after a successful build. **The `web/android` directory has not been generated or compiled in this environment.** Capacitor packages the web UI in a native Android shell; it is not a full native Kotlin/Compose rewrite. A previous incomplete Kotlin source starter remains under top-level `android/` for reference and is not the deployment path recommended here.

## Tests

```bash
cd web
node --test tests/*.test.js
node --check app.js
node --check cloud.js
```

In the supplied environment, all **12 scoring-engine tests passed**. Browser automation and Android compilation were **not** completed due environment restrictions. These tests do not certify complete cricket-law correctness, UI behaviour, sync conflicts or Supabase RLS enforcement in a live project.

## Known work still needed for a production Cricbuzz-like service

- Secure centrally managed match IDs and approved scorer roles / team admins.
- Incremental, authenticated, conflict-resistant event-by-event server sync with strict ball validation and immutable server-side audits.
- Real Supabase Realtime subscriptions rather than the current polling.
- Public-config deployment so first-time viewers see the live scoreboard without manually configuring Supabase.
- Correct handling of every local tennis-ball rule variant: penalty/free hit edge cases, run-out crossing, retired hurt/re-entry, substitutes, super-over, DLS, rain interruptions and detailed umpire rules.
- Android device/emulator testing, backup/restore reliability, production accessibility review and league-specific QA.

## Security references

Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security

Supabase Realtime Postgres Changes: https://supabase.com/docs/guides/realtime/postgres-changes

Capacitor Android: https://capacitorjs.com/docs/android

Vercel Hobby Plan: https://vercel.com/docs/plans/hobby
