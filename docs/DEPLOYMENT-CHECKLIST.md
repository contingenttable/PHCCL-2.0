# PHCCL Deployment Checklist (Migration 012)

Use this checklist when deploying the email/mobile privacy update to production.

## Pre-Deployment

- [ ] **Review PRIVACY.md** - Understand the privacy rules and who can see what
- [ ] **Backup database** - Export current schema and data before migration
- [ ] **Review migration SQL** - Read `012_email_mobile_privacy.sql` completely
- [ ] **Test in staging** - If you have a staging environment, test there first
- [ ] **Communicate to admins** - Let super admins know emails will be redacted

## Database Migration

- [ ] **Run migration 012** in Supabase SQL Editor
  ```sql
  -- Copy and paste: supabase/migrations/012_email_mobile_privacy.sql
  ```

- [ ] **Verify installation** 
  ```sql
  select public.phccl_system_health();
  -- Check: "012_email_mobile_privacy": true
  ```

- [ ] **Run diagnostics**
  ```sql
  -- Run: supabase/diagnostics.sql
  -- Look for: PASS — Privacy functions installed
  ```

## Verification Tests

### Test as Super Admin
- [ ] Sign in as super admin account
- [ ] Go to Settings → Super Admin → Manage users
- [ ] **Verify**: You see real email addresses (not `***@***.***`)
- [ ] Check match assignments
- [ ] **Verify**: Scorer emails are visible

### Test as Regular Admin
- [ ] Sign in as regular admin account (not super admin)
- [ ] Go to Settings → Scorers
- [ ] **Verify**: Emails show as `***@***.***`
- [ ] Try to view team registrations
- [ ] **Verify**: Contact field is redacted

### Test as Team Admin
- [ ] Sign in as team admin account
- [ ] View your team's details
- [ ] **Verify**: Owner email is redacted (unless you are the owner)
- [ ] Check match assignments
- [ ] **Verify**: Other scorers' emails are redacted

### Test as Scorer
- [ ] Sign in as scorer account
- [ ] Go to My Account
- [ ] **Verify**: You can see your own email address
- [ ] Check match assignments list
- [ ] **Verify**: Other scorers show as `***@***.***`
- [ ] **Verify**: Your own email appears unredacted in the list

### Test as Player
- [ ] Sign in as player account
- [ ] Go to My Account
- [ ] **Verify**: You see your own email
- [ ] **Verify**: You don't see other users' emails anywhere

## Frontend Verification

- [ ] **Clear browser cache** - Force reload (Ctrl+F5 / Cmd+Shift+R)
- [ ] **Check privacy.css loads** - Open DevTools → Network, look for privacy.css
- [ ] **Test privacy helpers**
  ```javascript
  // In browser console:
  C.isRedacted('***@***.***')  // Should return true
  C.myEmail()                  // Should return your email
  ```

## Mobile App (if applicable)

- [ ] Rebuild Android APK with updated web code
- [ ] Test privacy on mobile app
- [ ] Verify redaction works on small screens

## Automated Test Suite (Optional)

- [ ] Set environment variables
  ```bash
  export SUPABASE_URL="https://your-project.supabase.co"
  export SUPABASE_KEY="your-anon-key"
  ```

- [ ] Run test suite
  ```bash
  bash supabase/tests/email-privacy-suite.sh
  ```

- [ ] **Verify**: All tests pass (or expected SKIPs for missing test accounts)

## Post-Deployment

- [ ] **Monitor for issues** - Check for error reports from users
- [ ] **Review audit log**
  ```sql
  select * from public.phccl_admin_log 
  order by created_at desc 
  limit 50;
  ```

- [ ] **Document deployment** - Note the date and who performed it
- [ ] **Update version** - Consider updating revision number in README
- [ ] **Notify users** - Let admins know the privacy update is live

## Rollback Plan (if needed)

If critical issues arise:

1. **Immediate**: Restore previous function definitions from backup
2. **Database**: Run rollback SQL
   ```sql
   -- Restore original functions from migrations 002, 008, 010, 011
   -- Drop privacy functions:
   drop function if exists public.phccl_my_email();
   drop function if exists phccl_private.redact_email(text);
   ```
3. **Frontend**: Revert to previous deployment
4. **Investigate**: Determine root cause before redeploying

## Common Issues & Solutions

### Issue: "Function phccl_my_email does not exist"
**Solution**: Migration 012 not run. Execute the migration SQL.

### Issue: Emails still visible to non-super-admins
**Solution**: 
- Clear browser cache
- Check function was updated: `\df public.phccl_list_scorers`
- Verify caller is not super admin

### Issue: User can't see their own email
**Solution**:
- Check user is signed in: verify session exists
- Try calling directly: `select public.phccl_my_email();`
- Check auth.users email is confirmed

### Issue: Test suite shows failures
**Solution**:
- Ensure test accounts exist with correct roles
- Verify accounts have confirmed emails
- Check SUPABASE_URL and SUPABASE_KEY are correct

## Security Checklist

- [ ] **Verify RLS is enabled** on all sensitive tables
- [ ] **Confirm no direct SELECT grants** on auth.users or phccl_roles
- [ ] **Check security definer functions** use proper role checks
- [ ] **Review audit log** for any suspicious activity
- [ ] **Test with SQL injection attempts** (should fail safely)
- [ ] **Verify anonymous users** cannot access email data

## Documentation

- [ ] Update internal wiki/documentation with privacy rules
- [ ] Share PRIVACY.md with team
- [ ] Document who has super admin access
- [ ] Create incident response plan for privacy breaches

## Compliance

- [ ] Privacy policy reflects new controls
- [ ] User agreement mentions data protection
- [ ] GDPR/privacy law requirements met (if applicable)
- [ ] Data processing agreements updated (if applicable)

## Success Criteria

✅ Migration runs without errors
✅ System health shows 012 installed
✅ Diagnostics show PASS
✅ Super admins see real emails
✅ Non-super-admins see redacted emails
✅ Users see their own emails
✅ No functional regressions
✅ Performance is acceptable
✅ All automated tests pass

## Sign-off

Deployed by: ________________  Date: ____________

Verified by: ________________  Date: ____________

Super Admin notified: [ ] Yes  [ ] No

Issues found: [ ] None  [ ] See incident report #_____

---

**Next Review**: Schedule privacy audit after 30 days of operation
