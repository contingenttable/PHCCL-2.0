# Email and Mobile Number Privacy Policy

## Overview

As of migration **012_email_mobile_privacy.sql**, the PHCCL system implements strict privacy controls to ensure that user email addresses and mobile numbers are only visible to authorized parties.

## Privacy Rules

### Super Admins
- **Can see**: All email addresses and contact information across the system
- **Reason**: System administration and user management requires full visibility

### Regular Users (Admin, Team Admin, Scorer, Player)
- **Can see**: ONLY their own email address via the `phccl_my_email()` function
- **Cannot see**: Email addresses of other users (shown as `***@***.***`)
- **Reason**: Privacy protection while maintaining functional access

### Anonymous Viewers (Public)
- **Can see**: Published match data, team names, player names
- **Cannot see**: Any email addresses or contact information
- **Reason**: Public viewing should not expose personal contact data

## What's Protected

### Email Addresses
Protected in the following contexts:
- ✅ User account emails in admin panels
- ✅ Team owner emails in team listings
- ✅ Scorer emails in match assignments
- ✅ Registration contact information (may contain email or phone)
- ✅ Created-by emails in match history

### Mobile Numbers
- Team registrations may contain mobile numbers in the `contact` field
- This field is redacted for non-super-admins (shown as `***@***.***`)
- No mobile number fields exist in player profiles

### What's NOT Protected (Never Was)
- Player names (publicly visible in directory and scorecards)
- Team names (publicly visible)
- Match statistics (publicly visible when published)
- Player roles and designations

## Technical Implementation

### Database Level
1. **RLS Policies**: All sensitive tables have Row Level Security enabled
2. **Security Definer Functions**: Access controlled through PostgreSQL functions
3. **Email Redaction Helper**: `phccl_private.redact_email()` automatically redacts emails for non-super-admins

### API Functions with Email Redaction

| Function | Returns | Who Can Call | Email Visibility |
|----------|---------|--------------|------------------|
| `phccl_my_email()` | User's own email | Authenticated users | Own email only |
| `phccl_list_scorers()` | List of scorer accounts | Admins | Redacted unless super admin |
| `phccl_list_all_users()` | All user accounts | Super admins only | Real emails (super admin only) |
| `phccl_list_teams()` | Team records with owner | Admins + assigned scorers | Owner emails redacted |
| `phccl_list_registrations()` | Team registrations | Admins | Contact/email redacted |
| `phccl_list_match_assignments()` | Match assignments | Scorers | Scorer emails redacted |
| `phccl_my_assigned_matches()` | User's own matches | Scorers | Only own data |

### Frontend Implementation
The web UI respects these privacy rules automatically because it calls the protected API functions. No additional frontend filtering is needed.

## Migration Path

### Before Migration 012
- Emails were visible to all admins and scorers in various contexts
- Team owner emails visible to anyone assigned to score for that team
- Registration contacts (potentially containing mobile numbers) visible to all admins

### After Migration 012
- Only super admins see real email addresses
- All other users see `***@***.***` for other users' emails
- Users can retrieve their own email via `phccl_my_email()`
- User sees their own email unredacted when it appears in lists

## Testing

Run the privacy test suite to verify:

```bash
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_KEY="your-anon-key"
bash supabase/tests/email-privacy-suite.sh
```

The test suite verifies:
1. Super admins see real emails
2. Regular admins see redacted emails
3. Users can see their own email
4. Match assignments redact emails
5. Team listings redact owner emails
6. Registration contacts are redacted

## Verification Checklist

After deploying migration 012:

- [ ] Run `select public.phccl_system_health();` and verify `012_email_mobile_privacy: true`
- [ ] Sign in as super admin → verify emails are visible in user management
- [ ] Sign in as regular admin → verify emails show as `***@***.***`
- [ ] Sign in as scorer → verify own email is retrievable via My Account
- [ ] Check match assignments → verify scorer emails are redacted for non-super-admins
- [ ] Check team listings → verify owner emails are redacted for non-super-admins
- [ ] Run the automated test suite for comprehensive validation

## Security Notes

1. **Super Admin Privilege**: The super admin role has full visibility by design for system administration. Grant this role only to trusted administrators.

2. **No Sensitive Data in Snapshots**: Published match snapshots (`phccl_public_scores`) never contain email addresses or mobile numbers - they only include player names, team names, and match events.

3. **Player Records Are Separate**: Player profiles in the local database (`S.db.players`) have never contained email/mobile fields. Linking between player identities and user accounts is done through separate secure tables.

4. **Session Storage**: The frontend caches the user's own email in session storage after sign-in. This is acceptable since it's the user's own data.

5. **Audit Trail**: All role grants and account links are logged in `phccl_admin_log` for audit purposes.

## For Developers

### Adding New Features
When adding features that display user information:

1. **Never expose `auth.users.email` directly** - always use security definer functions
2. **Call `phccl_private.redact_email(email)` for any email field** returned to non-super-admins
3. **Use `phccl_my_email()` when users need to see their own email**
4. **Test with multiple role levels** to ensure privacy is maintained

### Example: Adding a New List Function

```sql
create or replace function public.phccl_my_new_list()
returns table(name text, email text)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then
    raise exception 'Admins only' using errcode='42501';
  end if;
  
  return query
    select
      u.name,
      phccl_private.redact_email(u.email::text) as email  -- Always redact!
    from my_table u
    order by u.name;
end $$;
```

## Support

If you notice any email leaks or privacy concerns:
1. Check the migration 012 has been applied: `select public.phccl_system_health();`
2. Review the audit log: `select * from public.phccl_admin_log order by created_at desc limit 50;`
3. Run the test suite to identify the specific leak
4. Report the issue with reproduction steps

## Compliance

This privacy implementation ensures:
- ✅ Personal contact information is protected from unauthorized access
- ✅ Users can access their own information
- ✅ Administrators can manage the system without exposing sensitive data to non-privileged users
- ✅ Public viewers cannot enumerate user emails or phone numbers
- ✅ All access is logged for audit purposes

Last Updated: Migration 012


## Live audience counter (migration 013)

The "watching now" pill counts open viewer tabs. Each tab sends a random id (kept in `sessionStorage`, never linked to an account) and the page it is on (`live`, `recent`, `stats` or a match id) every ~25 seconds. **No IP address, user agent, name or e-mail is stored.** A tab counts as online for 45 seconds after its last heartbeat; rows are deleted after 10 minutes. Only the totals are ever returned. Staff see the same totals without counting as a watcher. The tables are closed to `anon`/`authenticated`; only two `SECURITY DEFINER` functions are exposed.


## Fan zone (optional, migration 016)
Predictions and reactions store a random device id (created in the viewer's browser) and the match id. No name, IP address or account is stored.
