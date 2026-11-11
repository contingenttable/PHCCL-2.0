-- PHCCL 014 — "temporary password" nudge.
-- When a Super Admin creates an account or resets someone's password, the account is marked
-- user_metadata.must_change_password = true. The web app then asks the person to choose their own password at
-- next sign-in and clears the marker once they do (PUT /auth/v1/user from the app).
--
-- This is a USABILITY marker, not a security control: users can edit their own user_metadata, and the app only
-- uses it to show a prompt. It does NOT block access. Real protection = a strong temporary password + the sign-out-everywhere
-- that phccl_admin_set_password already performs.
--
-- Safe to re-run. Both functions below are byte-for-byte copies of 005_superadmin_users.sql with ONE added field each
-- (marked "-- 014"). Signatures, grants and security settings are unchanged, so nothing else needs to be touched.
-- NOT tested against a live Postgres in the environment where this file was written — run it on a staging project first.

create or replace function public.phccl_admin_set_password(p_email text, p_password text) returns void
language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  perform public.phccl_check_password(p_password);
  select id into uid from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email'; end if;
  update auth.users set encrypted_password=crypt(p_password,gen_salt('bf')),
         raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('must_change_password',true),   -- 014
         updated_at=now() where id=uid;
  -- sign the user out everywhere (best effort: table layout differs a little between Supabase versions)
  begin delete from auth.refresh_tokens where user_id::text=uid::text; exception when others then null; end;
  begin delete from auth.sessions where user_id=uid; exception when others then null; end;
  perform public.phccl_log('set_password',em,'');
end $$;

create or replace function public.phccl_admin_create_user(p_email text, p_password text, p_roles text[] default array['player'])
returns uuid language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid:=gen_random_uuid(); iid uuid; em text:=lower(trim(coalesce(p_email,''))); r text; roles text[]:=coalesce(nullif(p_roles,'{}'),array['player']);
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Enter a valid username or e-mail'; end if;
  perform public.phccl_check_password(p_password);
  foreach r in array roles loop
    if r not in ('super_admin','admin','scorer','team_admin','player') then raise exception 'Unknown role %', r; end if;
  end loop;
  if exists(select 1 from auth.users where lower(email)=em) then raise exception 'An account with that email already exists'; end if;
  select id into iid from auth.instances limit 1;
  if iid is null then raise exception 'Supabase Auth instance is unavailable; create users through the Admin Auth API or check the Auth schema'; end if;
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
     created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change,email_change_token_current,
     phone_change,phone_change_token,reauthentication_token)
  values(iid,uid,'authenticated','authenticated',em,crypt(p_password,gen_salt('bf')),now(),
     '{"provider":"email","providers":["email"]}',jsonb_build_object('username',split_part(em,'@',1),'must_change_password',true),now(),now(),'','','','','','','','');   -- 014
  insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
  values(gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',em,'email_verified',true),'email',now(),now(),now());
  foreach r in array roles loop
    insert into public.phccl_roles(user_id,role,granted_by) values(uid,r,(select auth.uid())) on conflict do nothing;
  end loop;
  perform public.phccl_log('create_user',em,array_to_string(roles,','));
  return uid;
end $$;
