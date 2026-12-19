# Database setup (the schema this app's UI is built for)
**New / empty Supabase project:** SQL Editor -> open `setup_all.sql`, replace `CHANGE-ME-BEFORE-RUNNING` (section 5) with your own 12+ char password, run once. It contains migrations 001-016.
**Project where `100_fresh_start_v2.sql` was ever run:** run `RESET_public_schema.sql` first (wipes the public schema), then the step above.
**Project that already has 001-015:** run only `migrations/016_indexes_and_retention.sql` (safe to repeat). Never re-run `setup_all.sql` on it.
Login: username `vikash` (email vikash@<PHCCL_USER_DOMAIN>, default domain `phccl.example`) + the password you set. PHCCL_USER_DOMAIN in web/.env.local and web/public-config.js must match.
`diagnostics.sql` is a read-only health check. Future changes = a new numbered file in `migrations/` (017, 018 ...); regenerate setup_all.sql by concatenating them in order.
