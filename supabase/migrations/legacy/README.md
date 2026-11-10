# Legacy migrations - NOT part of a fresh install

`001_phccl`, `002_live_publish`, `003_admin_roles`, `004_league_sync` are the superseded first line (they share numbers with the current files,
which made it easy to run the wrong one). They are kept only so older databases can be understood. `003_admin_roles.sql` refuses to run until you
set your own password inside it. Fresh installs: use the numbered files one folder up, starting with `001_complete.sql`.
