# Fan zone (optional) — predict the winner + live reactions

Run `supabase/migrations/016_fan_zone.sql` once in the database editor. Until then the feature stays hidden; nothing else changes.

* Viewers pick a winner (can change until the match ends) and tap FOUR / SIX / WICKET / 👏 / 🔥 on the match page.
* Anonymous: only a random device id from the viewer's own browser and the match id are stored. No name, no IP.
* Tables are closed; three functions are the only door. Reactions are 5 counter rows per match; max 30 taps per device per match per 10 s.
* Limit (by design, no accounts): a determined person can clear their browser data to get a new device id and vote again. It is a fun feature, not a ballot. To reset a match: `delete from phccl_predictions where match_id = '<id>'; delete from phccl_reactions where match_id = '<id>';`
* Cost: one tiny request every 30 s per viewer on a match page (not cached). Direct mode keeps this off Vercel.

Player pages (`#/v/player/<name>`) need no setup: they are built from published matches (latest 40) and matched by player name.

## Admin reset (migration 017)
Run `017_fan_reset.sql` (after 016). Admins then see **Reset fan zone** on the scoring page of a match; it clears that match's predictions and reactions. Viewers and scorers cannot call it. Tested on a local Postgres engine: anon blocked, non-admin blocked, admin clears.
