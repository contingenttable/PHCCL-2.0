-- local · rev 9 — allow scorers to hard-delete their own published score rows.
-- Run in Supabase → SQL Editor (as project owner). Safe to re-run.
--
-- Previously the table only had INSERT + UPDATE granted to authenticated users,
-- so deleting a match only removed it from the scorer's device; the Supabase row
-- stayed published and remained visible to all viewers.
-- This migration adds a DELETE path so match deletion is complete.

-- Grant DELETE on the table to authenticated users (RLS still enforces row ownership).
grant delete on public.phccl_public_scores to authenticated;

-- Scorer can delete only their own rows.
drop policy if exists "owner deletes score" on public.phccl_public_scores;
create policy "owner deletes score" on public.phccl_public_scores for delete to authenticated
  using(owner_id = (select auth.uid()) and public.phccl_is_scorer());

-- Admins can delete any row (moderation).
drop policy if exists "admin deletes score" on public.phccl_public_scores;
create policy "admin deletes score" on public.phccl_public_scores for delete to authenticated
  using(public.phccl_is_admin());
