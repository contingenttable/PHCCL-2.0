-- ═══════════════ 017 · FAN ZONE RESET (admin only) ═══════════════
-- Clears the predictions and reactions of one match (for example after spam or a test run).
-- Needs migration 016. Only admins / super admins can call it; viewers cannot.
create or replace function public.phccl_fan_reset(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_p int; v_r int;
begin
  if not public.phccl_is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  delete from public.phccl_predictions where match_id = p_match; get diagnostics v_p = row_count;
  delete from public.phccl_reactions   where match_id = p_match; get diagnostics v_r = row_count;
  delete from public.phccl_react_rate  where match_id = p_match;
  return jsonb_build_object('predictions', v_p, 'reactions', v_r);
end $$;
revoke all on function public.phccl_fan_reset(uuid) from public, anon;
grant execute on function public.phccl_fan_reset(uuid) to authenticated;
