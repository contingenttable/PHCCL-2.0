# PHCCL rev 16 — audit, password provision, account menu, cleanup

Tested in headless Chromium at phone 390 · tablet 820 · desktop 1360, 6 roles (Super Admin, Admin, Team Admin+Player,
Scorer, Player, no role) × ~16 screens, against a **fake** Supabase (your live project was never contacted).
Result: 213 screens audited, 0 horizontal overflow, 0 JS errors · 179 unit tests (was 171) · 218-check end-to-end matrix.

## 1. Password provision (every user)
| What | Where |
|---|---|
| Change own password — all roles | account button → *Change password*, or *My account → Security* |
| Current password re-checked first, strength meter, show/hide, live "match" hint, stays signed in | `account-ui.js`, `account.js` |
| Forgot password (e-mail code + new password on one screen; code only spent after the password passes checks) | sign-in page |
| Username accounts (`…@phccl.example`, no mailbox) get a clear "ask your Super Admin" card instead of a mail that never arrives | `canEmailReset` |
| Temporary-password nudge for admin-created / admin-reset accounts (optional) | `supabase/migrations/014_password_nudge.sql` |
| Kill-switch back to "Super Admin only" | `ALLOW_SELF_PASSWORD` in `cloud.js` |

**Needs your action:** (a) for e-mailed codes, Supabase → Auth → Email Templates → *Reset Password* must include `{{ .Token }}`;
(b) run `014_password_nudge.sql` only if you want the nudge — it was **not** executed on a real Postgres, try it on staging first.
The nudge is a prompt, not a security control (users can edit their own metadata).

## 2. Structural bug fixed
"My account" was reachable **only** from the phone's *More* sheet — on tablet and desktop no role could open it.
Now a single account button (initials avatar, top-right) works at every size for every role.

## 3. Repeated tabs / buttons removed
- Header: separate *Sign out* and *Viewer* icons → inside the account menu
- Phone *More* sheet: dropped *Viewer mode* and *Sign out* (account menu has them)
- My account: dropped duplicate *Matches assigned* card (Home has it) and the *Open viewer / Sign out* card
- Settings: dropped *Scorer account* card, *Go live* button (header has it), *Change my password* (moved)
- Matches: *Quick match* showed twice on tablet/desktop → page button now phone-only
- Sign-in: *Register* showed twice → header copy hidden while the gate is open
- Confusing "Needs a scorer" button → "Find a match to score"
- **Settings ↔ My account overlap (follow-up):** My account lost its *Open admin tools* card (it only linked to Settings) and its role chips (the profile card already shows them; the list is now "What your roles allow"). Settings is now three tabs — **General** (appearance, data, release log, PIN) · **People** (one merged *People & access* card) · **System** (match rules, health, audit, Supabase connection). The separate *Create user* and *Grant role* buttons are gone because **Manage users** already has Create user, per-user + Role, Set password and Delete. Plain Admins keep *Approve scorer / View scorers*; Super Admins reach those through Manage users. The device-PIN card lives only in Settings → General.
- **Premium Settings redesign:** glass hero with live sync status + Teams/Players/Matches counters; pill tabs with icons and a red *pending registrations* badge on People; every card has an icon tile and every action is a tile (icon · label · one-line hint · chevron) instead of a row of plain buttons; Appearance is now a visual Auto/Dark/Light preview picker; backup and restore are primary tiles while *Load demo / Erase all / Delete unassigned* sit inside a collapsed **Advanced & danger zone** (fewer accidental taps); the Supabase key field has a show/hide eye; staggered entrance motion (off when the device asks for reduced motion). New files: `settings-ui.js` (+ styles at the end of `luxe.css`). All existing buttons/handlers are unchanged.
Intentionally kept: theme toggle in header **and** Settings (Settings also has *Auto*); breadcrumb "‹ Teams" beside the nav tab.

## 4. Other defects fixed
Missing icons `link`, `settings`, `mail` · unhandled "Transition was skipped" rejection · stale migration list and "rev 15" in Settings ·
README claimed `python -m http.server` works (it cannot: bare `qrcode-generator` import needs Vite).

## 5. Not done / known limits
- "Ultra pro max luxe" was applied to the account/security surfaces and sign-in (avatar, glass menu, meter, light + dark). I did **not** redesign the existing screens — they were already consistent; a wider restyle would be a separate, reviewable change.
- Not covered: toss/invite pages, every pop-up sheet, a full tap-target pass (many inline text links are 17–25px tall; unchanged).
- Real e-mail delivery of the reset code was simulated, not sent.
- Existing browser caches pick up the new build via the bumped service-worker cache (`phccl2-v16-account`).
