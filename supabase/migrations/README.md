# Migration run order

Two numbers are reused (`001`, `002`, `003`, `004`) because the project grew from an older "live publish" setup into the full role system.
**Do not rename applied files** — the app's error messages and the README refer to them by name. Use this table instead.

| Order | File | Notes |
|---|---|---|
| 1 | `001_complete.sql` | Base schema (new installs start here) |
| 2 | `002_roles_teams_fix.sql` | |
| 3 | `003_hardening.sql` | |
| 4 | `004_player_email_link.sql` | |
| 5 | `005_superadmin_users.sql` | |
| 6 | `006_security_hardening.sql` | |
| 7 | `007_lock_legacy_tables.sql` | |
| 8 | `008_owner_player_roles.sql` | |
| 9 | `009_player_portal_link_safety.sql` | |
| 10 | `010_match_assignments.sql` | |
| 11 | `011_qwick_match.sql` | Quick Match (the file name keeps its original spelling) |
| 12 | `012_email_mobile_privacy.sql` | |
| 13 | `013_presence.sql` | |
| 14 | `014_password_nudge.sql` | optional |
| 15 | `015_league_directory.sql` | **Players see all teams + squads** (read-only directory, admin team backfill) |
| 16 | `016_fan_zone.sql` | optional · **Predict the winner + live reactions** for viewers (anonymous, rate-limited) |
| 17 | `017_fan_reset.sql` | optional · needs 016 · lets an admin clear one match's predictions and reactions (spam / test runs) |

**Not part of a fresh install:** the older line (`001_phccl`, `002_live_publish`, `003_admin_roles`, `004_league_sync`) now lives in `legacy/` so the numbers no longer clash.
Run only the ones your database is missing, and run `supabase/diagnostics.sql` afterwards.
