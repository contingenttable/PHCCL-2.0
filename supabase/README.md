# Database setup (the schema this app's UI is built for)
1. New / empty Supabase project -> SQL Editor -> open `setup_all.sql`, replace `CHANGE-ME-BEFORE-RUNNING` (section 5) with your own 12+ char password, run once.
2. If `100_fresh_start_v2.sql` was ever run on the project: run `RESET_public_schema.sql` first (wipes the public schema), then step 1.
3. Login: username `vikash` (email vikash@<PHCCL_USER_DOMAIN>) + that password. Make sure PHCCL_USER_DOMAIN matches the domain the SQL used (phccl.example by default in 001).
`migrations/` holds the same files one by one (001-015). `diagnostics.sql` is a read-only health check.
