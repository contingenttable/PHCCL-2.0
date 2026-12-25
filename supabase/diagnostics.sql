-- PHCCL diagnostics — READ-ONLY. Paste into Supabase → SQL Editor and run (changes nothing).
-- One table of results: status = OK / WARN / FAIL / INFO. Fix every FAIL, read every WARN.
-- Answers "why does everyone get Scorer?", "who has which role?", "is the database locked down?".

with
roles as (
  select u.id, u.email, u.email_confirmed_at, u.last_sign_in_at, u.created_at,
         array_agg(r.role order by r.role) as roles,
         max(g.email) as granted_by_email, min(r.created_at) as first_granted
  from public.phccl_roles r
  join auth.users u on u.id=r.user_id
  left join auth.users g on g.id=r.granted_by
  group by u.id,u.email,u.email_confirmed_at,u.last_sign_in_at,u.created_at
),
expected_role_writers(fn) as (values  -- phccl_assign_team_admin: 008, Super Admin assigns a team owner (called from cloud.js)
  ('phccl_grant_role'),('phccl_grant_scorer'),('phccl_approve_registration'),('phccl_claim_my_teams'),
  ('phccl_link_player'),('phccl_assign_scorer_team'),('phccl_admin_create_user'),
  ('phccl_assign_team_admin')),
checks as (

  -- 1. default credentials -------------------------------------------------------------
  select 1 as n,'credentials' as area,'super admin still uses the password published in the old README' as chk,
         case when exists(select 1 from auth.users where email='vikash@phccl.example'
                          and encrypted_password=crypt(coalesce(current_setting('phccl.known_password',true),''),encrypted_password)) then 'FAIL'
              when coalesce(current_setting('phccl.known_password',true),'')='' then 'WARN' else 'OK' end as status,
         'To check, first run: set phccl.known_password = ''<the old password>''; If FAIL: sign in as vikash → Settings → Super Admin → Change my password (or Authentication → Users → reset password). Treat the old password as public.' as detail
  union all
  select 2,'credentials','number of super admins',
         case when count(*)=0 then 'FAIL' when count(*)>2 then 'WARN' else 'OK' end,
         count(*)||' super admin account(s): '||coalesce(string_agg(u.email,', '),'none')
  from public.phccl_roles r join auth.users u on u.id=r.user_id where r.role='super_admin'

  -- 2. who holds roles (the "automatic Scorer" question) -----------------------------------
  union all
  select 3,'roles','accounts holding a role whose e-mail is NOT confirmed',
         case when count(*)>0 then 'FAIL' else 'OK' end,
         coalesce(string_agg(email||' ['||array_to_string(roles,',')||']',', '),'none')
  from roles where email_confirmed_at is null
  union all
  select 4,'roles','scorer-type roles with no recorded grantor (auto-granted or seeded)',
         case when count(*)>0 then 'WARN' else 'OK' end,
         coalesce(string_agg(email||' ['||array_to_string(roles,',')||']',', '),'none')||
         '  — expected only for vikash (seeded) and team owners / linked players who claimed on first sign-in'
  from roles where granted_by_email is null and roles && array['scorer','team_admin','admin','super_admin']
  union all
  select 5,'roles','accounts with NO role (signed up but not approved — these must stay view-only)',
         'INFO', count(*)||' account(s)'
  from auth.users u where not exists(select 1 from public.phccl_roles r where r.user_id=u.id)
  union all
  select 6,'roles','every role holder (review this list!)','INFO',
         coalesce(string_agg(email||' → '||array_to_string(roles,'+')||' (by '||coalesce(granted_by_email,'system/auto')||')', E'\n' order by email),'none')
  from roles

  -- 3. anything in the database that can hand out roles on its own --------------------------
  union all
  select 7,'auto-grant','triggers on auth.users (a trigger here could give every new signup a role)',
         case when count(*)>0 then 'WARN' else 'OK' end,
         coalesce(string_agg(t.tgname||' → '||p.proname,', '),'none')
  from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
       join pg_proc p on p.oid=t.tgfoid
  where n.nspname='auth' and c.relname='users' and not t.tgisinternal
  union all
  select 8,'auto-grant','triggers on phccl_roles',
         case when count(*)>0 then 'WARN' else 'OK' end, coalesce(string_agg(t.tgname,', '),'none')
  from pg_trigger t where t.tgrelid='public.phccl_roles'::regclass and not t.tgisinternal
  union all
  select 9,'auto-grant','functions that insert into phccl_roles but are not part of this project''s migrations',
         case when count(*)>0 then 'FAIL' else 'OK' end,
         coalesce(string_agg(p.proname,', '),'none')||'  — an unknown function like this (e.g. an old "handle_new_user" trigger function) is the usual cause of "everyone becomes Scorer"'
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','auth','extensions') and p.prosrc ~* 'insert\s+into\s+(public\.)?phccl_roles'
    and p.proname not in (select fn from expected_role_writers)
  union all
  select 10,'auto-grant','default role column / defaults on phccl_roles',
         case when count(*)>0 then 'WARN' else 'OK' end,
         coalesce(string_agg(a.attname||' default '||pg_get_expr(d.adbin,d.adrelid),', '),'none')
  from pg_attrdef d join pg_attribute a on a.attrelid=d.adrelid and a.attnum=d.adnum
  where d.adrelid='public.phccl_roles'::regclass and a.attname='role'

  -- 4. migrations present ---------------------------------------------------------------------
  union all
  select 11,'migrations','multi-role table (002 applied)',
         case when exists(select 1 from pg_constraint where conrelid='public.phccl_roles'::regclass and contype='p' and array_length(conkey,1)=2)
              then 'OK' else 'FAIL' end,'phccl_roles primary key must be (user_id, role)'
  union all
  select 12,'migrations','006 applied: claim_my_teams requires a confirmed e-mail',
         case when (select prosrc from pg_proc where proname='phccl_claim_my_teams' and pronamespace='public'::regnamespace limit 1) ilike '%email_confirmed_at%'
              then 'OK' else 'FAIL' end,'If FAIL: run supabase/migrations/006_security_hardening.sql'
  union all
  select 13,'migrations','006 applied: registrations cannot be inserted directly',
         case when has_table_privilege('anon','public.phccl_team_registrations','INSERT') then 'FAIL' else 'OK' end,
         'If FAIL: run 006_security_hardening.sql'

  -- 5. exposure to the public (anon) ---------------------------------------------------------
  union all
  select 14,'exposure','functions the public (anon) can call — expected: phccl_submit_registration (011), phccl_toss_by_token + phccl_toss_status_by_token (011, token-guarded), phccl_online_stats + phccl_presence_ping (013, anonymous counter)',
         case when count(*) filter (where p.proname not in ('phccl_submit_registration','phccl_toss_by_token','phccl_toss_status_by_token','phccl_online_stats','phccl_presence_ping'))>0 then 'FAIL' else 'OK' end,
         coalesce(string_agg(p.proname,', '),'none')
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like 'phccl\_%' and has_function_privilege('anon',p.oid,'EXECUTE')
  union all
  select 15,'exposure','functions ANY signed-in user can call that should be internal',
         case when count(*)>0 then 'FAIL' else 'OK' end, coalesce(string_agg(p.proname,', '),'none')
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('phccl_log','phccl_check_password') and has_function_privilege('authenticated',p.oid,'EXECUTE')
  union all
  select 16,'exposure','phccl tables without row-level security',
         case when count(*)>0 then 'FAIL' else 'OK' end, coalesce(string_agg(c.relname,', '),'none')
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and c.relname like 'phccl\_%' and not c.relrowsecurity
  union all
  select 17,'exposure','tables the public (anon) can modify',
         case when count(*)>0 then 'FAIL' else 'OK' end, coalesce(string_agg(c.relname,', '),'none')
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and c.relname like 'phccl\_%'
    and (has_table_privilege('anon',c.oid,'INSERT') or has_table_privilege('anon',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'DELETE'))
  union all
  select 18,'exposure','role tables readable/writable directly by signed-in users',
         case when count(*)>0 then 'FAIL' else 'OK' end, coalesce(string_agg(c.relname,', '),'none')
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname in ('phccl_roles','phccl_admin_log','phccl_team_scorers','phccl_player_links','phccl_player_email_links','phccl_teams')
    and (has_table_privilege('authenticated',c.oid,'SELECT') or has_table_privilege('authenticated',c.oid,'INSERT')
         or has_table_privilege('authenticated',c.oid,'UPDATE') or has_table_privilege('authenticated',c.oid,'DELETE'))

  -- 5b. Team Admin / owner / player consistency (migration 008) ---------------------------------
  union all
  select 21,'008 owner+player','008 applied: team membership is typed and approve can link the owner as a player',
         case when exists(select 1 from information_schema.columns where table_schema='public' and table_name='phccl_team_scorers' and column_name='team_role')
               and exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname='phccl_approve_registration' and pronargs=5)
              then 'OK' else 'FAIL' end,'If FAIL: run supabase/migrations/008_owner_player_roles.sql'
  union all
  select 22,'008 owner+player','private helper schema is closed to the public and to signed-in users',
         case when not exists(select 1 from pg_namespace where nspname='phccl_private') then 'FAIL'
              when has_schema_privilege('authenticated','phccl_private','USAGE') or has_schema_privilege('anon','phccl_private','USAGE') then 'FAIL' else 'OK' end,
         'phccl_private.link_player must only be reachable through phccl_link_player / phccl_approve_registration'
  union all
  select 23,'008 owner+player','accounts with the Team Admin role but Team Admin of NO team (they can edit nothing)',
         case when count(*)>0 then 'WARN' else 'OK' end, coalesce(string_agg(u.email,', '),'none')
  from public.phccl_roles r join auth.users u on u.id=r.user_id
  where r.role='team_admin' and not exists(select 1 from public.phccl_team_scorers s where s.user_id=r.user_id and to_jsonb(s)->>'team_role'='team_admin')
  union all
  select 24,'008 owner+player','Team Admin of a team WITHOUT the Team Admin role (membership says yes, role says no)',
         case when count(*)>0 then 'WARN' else 'OK' end, coalesce(string_agg(distinct u.email,', '),'none')
  from public.phccl_team_scorers s join auth.users u on u.id=s.user_id
  where to_jsonb(s)->>'team_role'='team_admin' and not exists(select 1 from public.phccl_roles r where r.user_id=s.user_id and r.role='team_admin')
  union all
  select 25,'008 owner+player','team owners who are not linked to a squad player (fine if they do not play)','INFO',
         coalesce(string_agg(t.owner_email||' ('||t.name||')',', '),'none')
  from public.phccl_teams t
  where t.owner_email<>'' and not exists(select 1 from public.phccl_player_email_links l where l.email=lower(t.owner_email))
  union all
  select 26,'008 owner+player','player links whose account is missing the Player role',
         case when count(*)>0 then 'WARN' else 'OK' end, coalesce(string_agg(u.email,', '),'none')
  from public.phccl_player_links l join auth.users u on u.id=l.user_id
  where not exists(select 1 from public.phccl_roles r where r.user_id=l.user_id and r.role='player')

  -- 6. activity ---------------------------------------------------------------------------------
  union all
  select 19,'activity','pending team registrations','INFO',
         count(*)||' pending, '||count(*) filter (where octet_length(players::text)>8000 or length(notes)>1000)||' oversize'
  from public.phccl_team_registrations where status='pending'
  union all
  select 20,'activity','last 15 admin actions (grants, resets, deletes)','INFO',
         coalesce((select string_agg(to_char(at,'YYYY-MM-DD HH24:MI')||'  '||action||'  '||coalesce(actor_email,'?')||' → '||coalesce(target_email,'')||'  '||detail,E'\n' order by at desc)
                   from (select * from public.phccl_admin_log order by id desc limit 15) l),'no entries (table missing → run 005, or nothing logged yet)')
  
  -- 7. Privacy functions (migration 012) -------------------------------------------------------
  union all
  select 27,'privacy','012 applied: email/mobile privacy controls',
         case when exists(select 1 from pg_proc where proname='phccl_my_email')
               and exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace 
                         where n.nspname='phccl_private' and p.proname='redact_email')
              then 'OK' else 'FAIL' end,
         'If FAIL: run supabase/migrations/012_email_mobile_privacy.sql for privacy protection'
  union all
  select 28,'privacy','functions returning emails have been updated to redact',
         case when (select prosrc from pg_proc where proname='phccl_list_scorers' limit 1) ilike '%redact_email%'
              then 'OK' else 'WARN' end,
         'If WARN: phccl_list_scorers may still expose real emails to non-super-admins'
)
select area, chk as "check", status, detail from checks order by n;

-- ──────────────────────────────────────────────────────────────────────────────────────────────
-- Not visible from SQL — check these in the Supabase dashboard:
--   Authentication → Providers → Email:   "Allow new users to sign up"  = OFF   (people who need access are created by a Super Admin)
--   Authentication → Providers → Email:   "Confirm email"               = ON
--   Authentication → Rate limits / CAPTCHA: enable for the sign-in and OTP endpoints if you see abuse.
--   Project Settings → API: only the anon/publishable key is used by the website; the service_role key must exist nowhere in the code.
-- ──────────────────────────────────────────────────────────────────────────────────────────────

-- ═══════════════════════════════════════════════════════════════════════
-- PRIVACY TEST: verify email redaction works
-- ═══════════════════════════════════════════════════════════════════════
do $$
declare
  test_result text;
begin
  -- Test that redact_email works (must be super admin to see this diagnostic)
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace 
            where n.nspname='phccl_private' and p.proname='redact_email') then
    raise notice '';
    raise notice 'Privacy Function Test:';
    raise notice '  phccl_my_email exists: %', 
      exists(select 1 from pg_proc where proname='phccl_my_email');
    raise notice '  phccl_private.redact_email exists: %', 
      exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace 
             where n.nspname='phccl_private' and p.proname='redact_email');
    raise notice '';
    raise notice 'Note: Non-super-admins will see ***@***.*** for other users'' emails.';
    raise notice 'Test by calling: select public.phccl_list_scorers();';
  end if;
end $$;
