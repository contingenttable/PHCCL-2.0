# PHCCL 2.0 - Fresh Start Installation Guide

**नया Supabase account के साथ clean deployment के लिए complete guide**

---

## 📋 Overview

यह guide तुम्हें fresh Supabase project के साथ PHCCL 2.0 deploy करने में help करेगा।

**Changes from old system:**
- ✅ **Simplified migrations**: 17 migrations की जगह 1 clean migration
- ✅ **Fixed deletion bug**: Deleted matches ab kabhi wapas nahi aayenge
- ✅ **Better sync**: Offline-first with proper conflict resolution
- ✅ **Cleaner roles**: Only Super Admin + Scorers (no team_admin/player roles)
- ✅ **Public viewer**: Sab kuch public, only admin controls hidden

---

## 🎯 Architecture

```
┌─────────────────────────────────────────────────┐
│                   VIEWERS                       │
│           (Public - No login needed)            │
│  - Live scores                                  │
│  - Match history                                │
│  - Stats & leaderboards                         │
│  - Share cards                                  │
└─────────────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────┐
│                  SCORERS                        │
│            (Login required)                     │
│  - Score matches                                │
│  - Publish live                                 │
│  - Manage teams                                 │
│  - Export data                                  │
└─────────────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────┐
│                SUPER ADMIN                      │
│            (Full control)                       │
│  - Grant/revoke scorer roles                    │
│  - Delete matches permanently                   │
│  - Restore deleted items                        │
│  - View audit logs                              │
└─────────────────────────────────────────────────┘
```

---

## 🚀 Step 1: Create Supabase Project

### 1.1 Sign Up / Login
1. Go to https://supabase.com
2. Click "Start your project"
3. Sign in with GitHub (recommended)

### 1.2 Create New Project
1. Click "New Project"
2. Fill details:
   - **Name**: `phccl-production` (or tumhara naam)
   - **Database Password**: Generate strong password
     - ⚠️ **IMPORTANT**: Save this password! You'll need it for database access
   - **Region**: Select closest to your users
     - India: `Mumbai (ap-south-1)`
     - Other: Choose nearest
   - **Plan**: Free tier is fine to start

3. Click "Create new project"
4. Wait 2-3 minutes for provisioning

### 1.3 Get Connection Details

Once project is ready:

1. Go to **Project Settings** (gear icon)
2. Click **API** in sidebar
3. Copy these values:

```
Project URL: https://xxxxxxxxxxxxx.supabase.co
anon/public key: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3M...
```

⚠️ **NEVER use `service_role` key in your app!** Only use `anon` key.

---

## 🗄️ Step 2: Setup Authentication

### 2.1 Configure Email Auth

1. Go to **Authentication** → **Providers**
2. Click on **Email**
3. Set these options:
   - ✅ **Enable Email provider**: ON
   - ✅ **Confirm email**: ON
   - ❌ **Enable email confirmations**: OFF (for easier testing, turn ON in production)
   - ❌ **Allow new users to sign up**: OFF (admin creates users only)

4. Click **Save**

### 2.2 Create Super Admin User

1. Go to **Authentication** → **Users**
2. Click **Add user** → **Create new user**
3. Enter:
   - **Email**: `admin@phccl.in` (or your email)
   - **Password**: Choose strong password (min 6 chars)
   - ✅ **Auto Confirm User**: ON
4. Click **Create user**

---

## 💾 Step 3: Run Database Migration

### 3.1 Open SQL Editor

1. Go to **SQL Editor** (left sidebar)
2. Click **New query**

### 3.2 Run Migration

1. Copy the entire content of `supabase/migrations/100_fresh_start.sql`
2. Paste into SQL Editor
3. Find this section at the bottom:

```sql
-- ═══ INITIAL SUPER ADMIN ═══
-- insert into public.phccl_roles (user_id, role)
-- select id, 'super_admin'
-- from auth.users
-- where email = 'admin@phccl.in'
```

4. **Uncomment** these lines and **replace email** with your super admin email:

```sql
insert into public.phccl_roles (user_id, role)
select id, 'super_admin'
from auth.users
where email = 'your-actual-email@example.com'  -- ← Change this!
on conflict (user_id) do update set role = 'super_admin';
```

5. Click **Run** (or press `Ctrl+Enter`)

### 3.3 Verify Installation

You should see output like:

```json
{
  "migration": "100_fresh_start",
  "timestamp": "2024-12-19T...",
  "tables": {
    "phccl_roles": 1,
    "phccl_matches": 0,
    "phccl_matches_deleted": 0,
    "phccl_sync_queue": 0
  },
  "functions": {
    "phccl_my_role": true,
    "phccl_is_super_admin": true,
    "phccl_is_scorer": true
  }
}
```

✅ If you see this, **migration successful!**

---

## 🌐 Step 4: Configure Web App

### 4.1 Update Connection Settings

1. Open `web/public-config.js`
2. Replace with your Supabase details:

```javascript
// web/public-config.js
globalThis.PHCCL_PUBLIC_CLOUD = {
  url: 'https://xxxxxxxxxxxxx.supabase.co',  // ← Your Project URL
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',  // ← Your anon key
  userDomain: 'phccl.in'  // Optional: custom domain for usernames
};
```

### 4.2 Test Locally

```bash
cd web

# Install dependencies (first time only)
npm install

# Run tests
npm test
# Should show: ✓ 379/379 tests passing

# Start dev server
npm run dev
```

Open: http://localhost:5173

### 4.3 Test Login

1. Click **Sign In**
2. Enter your super admin email and password
3. You should see **Super Admin** dashboard

---

## 📤 Step 5: Deploy to Vercel

### 5.1 Push to GitHub (if not already)

```bash
# In project root
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/your-username/phccl-2.0.git
git push -u origin main
```

### 5.2 Deploy on Vercel

1. Go to https://vercel.com
2. Click **Add New** → **Project**
3. Import your GitHub repository
4. Configure:
   - **Framework Preset**: Vite
   - **Root Directory**: `web`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`

5. Click **Deploy**

### 5.3 Custom Domain (Optional)

1. Go to **Settings** → **Domains**
2. Add your domain: `phccl.in`
3. Update DNS records as shown

---

## 👥 Step 6: Add Scorers

### 6.1 Create Scorer Accounts

As super admin:

1. Go to Supabase → **Authentication** → **Users**
2. Click **Add user**
3. Create account for each scorer:
   - Email: `scorer1@phccl.in`
   - Password: Temporary password
   - ✅ Auto Confirm User: ON

### 6.2 Grant Scorer Role

**Method A: Via App UI** (Recommended)

1. Login as super admin
2. Go to **Settings** → **Manage Scorers**
3. Enter scorer email
4. Click **Grant Scorer Role**

**Method B: Via SQL**

```sql
insert into public.phccl_roles (user_id, role, granted_by)
select 
  id, 
  'scorer',
  (select id from auth.users where email = 'admin@phccl.in')
from auth.users
where email = 'scorer1@phccl.in'
on conflict (user_id) do update set role = 'scorer';
```

### 6.3 Test Scorer Login

1. Open app in incognito/private window
2. Login as scorer
3. You should see **Scorer Dashboard** (not super admin options)

---

## 🔒 Security Checklist

### Database Security

✅ Row Level Security (RLS) enabled on all tables
✅ Super admin is only account with admin rights
✅ Scorers can only edit their own matches
✅ Public can read active matches (not deleted ones)
✅ Deleted matches have tombstones (won't reappear)

### Authentication

✅ Email confirmation enabled
✅ No public signup (admin creates users)
✅ Strong password requirements
✅ Session management with refresh tokens

### API Keys

✅ Only `anon` key in frontend
✅ `service_role` key NEVER in code
✅ All sensitive operations use RLS

---

## 🧪 Testing Guide

### Test Deletion Bug Fix

1. **Create test match** as scorer
2. **Publish** to Supabase
3. **Delete** the match (super admin only)
4. **Refresh page** multiple times
5. **Re-login**
6. **Clear cache** and reload

✅ **Expected**: Match stays deleted (doesn't reappear)
❌ **Old bug**: Match would come back after refresh

### Test Offline Sync

1. Create match in **offline mode** (no internet)
2. Add some balls/overs
3. **Go online**
4. Check **Sync Status** (should auto-sync)
5. Verify match appears in Supabase

### Test Multi-Device

1. Login as same scorer on **Device A**
2. Login as same scorer on **Device B**
3. Score a ball on Device A
4. Refresh Device B
5. Ball should appear on Device B

---

## 🐛 Troubleshooting

### "Could not find function phccl_my_role"

**Problem**: Migration not run properly

**Solution**:
```sql
-- Run this to check:
select public.phccl_system_health();

-- If it fails, re-run the migration
```

### "Invalid API key"

**Problem**: Wrong key or project URL

**Solution**: Double-check `web/public-config.js` matches Supabase dashboard

### "Only super admin can..."

**Problem**: User doesn't have correct role

**Solution**:
```sql
-- Check user's role:
select r.role, u.email
from public.phccl_roles r
join auth.users u on u.id = r.user_id;

-- Grant super admin:
update public.phccl_roles
set role = 'super_admin'
where user_id = (select id from auth.users where email = 'your-email@example.com');
```

### Matches still reappearing after delete

**Problem**: Old code still running

**Solution**:
1. Clear browser cache (`Ctrl+Shift+Delete`)
2. Hard refresh (`Ctrl+F5`)
3. Check you're using the new `deletion-manager.js`

---

## 📊 Monitoring

### Check System Health

Run in SQL Editor:

```sql
select public.phccl_system_health();
```

### View Audit Log

```sql
select * from public.phccl_admin_log 
order by created_at desc 
limit 50;
```

### Check Sync Queue

```sql
select 
  operation,
  entity_type,
  status,
  attempts,
  error,
  created_at
from public.phccl_sync_queue
where status != 'completed'
order by created_at desc;
```

---

## 🎉 Success Criteria

✅ Super admin can login
✅ Scorers can login and score matches
✅ Public viewers can see live scores (without login)
✅ Deleted matches stay deleted after refresh
✅ Offline sync works
✅ No matches reappearing bug
✅ All 379+ tests passing
✅ Vercel deployment live

---

## 📞 Support

**Issues?** Check:
1. `docs/TROUBLESHOOTING.md`
2. `docs/DEPLOYMENT-CHECKLIST.md`
3. GitHub Issues

**Need help?** Create issue with:
- Supabase region
- Error message (screenshot)
- Browser console logs
- Steps to reproduce

---

## 🔄 Migration from Old System

**Coming from migrations 001-017?**

See: `MIGRATION-FROM-OLD.md` for upgrade path.

**TL;DR**: Backup → Export data → Fresh install → Import data

---

**Deployment Date**: _______________  
**Deployed By**: _______________  
**Super Admin Email**: _______________  
**Vercel URL**: _______________  
**Supabase Project**: _______________
