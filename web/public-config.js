// ─────────────────────────────────────────────────────────────────────────────
// public-config.js  —  SET THIS FILE BEFORE DEPLOYING
// ─────────────────────────────────────────────────────────────────────────────
// All data is saved to your browser ONLY until you fill in the Supabase details.
// Once you add url + key below, every device that opens the app will share the
// same live scores, upcoming fixtures, and league data.
//
// HOW TO GET THESE VALUES:
//   1. Go to https://supabase.com → your project → Settings → API
//   2. Copy  "Project URL"          →  paste as  url  below
//   3. Copy  "anon / public" key    →  paste as  key  below
//      ⚠  NEVER use the service_role key — it gives full DB access
//
// VERCEL DEPLOYMENT (recommended — keeps secrets out of source code):
//   Add environment variables in Vercel project settings:
//     SUPABASE_URL       = https://qohyyopiqxvqvtksjdkq.supabase.co
//     SUPABASE_ANON_KEY  = eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFvaHl5b3BpcXh2cXZ0a3NqZGtxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzMzc0ODUsImV4cCI6MjEwODkxMzQ4NX0.q6NQT-1SBngwLEpxA_bylu3lXm5Iq7QuDjyd4c-3qi0
//   The build step writes this file automatically — leave url/key as '' here.
//
// REQUIRED MIGRATIONS (run once in Supabase → SQL Editor):
//   supabase/migrations/002_live_publish.sql
//   supabase/migrations/003_admin_roles.sql
//   supabase/migrations/004_league_sync.sql   ← needed for cross-device sync
// ─────────────────────────────────────────────────────────────────────────────

// Safe to ship: ONLY the publishable / anon key, NEVER a service_role / secret key.
// userDomain: scorer usernames become username@userDomain  (e.g. vikash → vikash@phccl.example)
window.PHCCL_PUBLIC_CLOUD={
 url: 'https://qohyyopiqxvqvtksjdkq.supabase.co',
 key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFvaHl5b3BpcXh2cXZ0a3NqZGtxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzMzc0ODUsImV4cCI6MjEwODkxMzQ4NX0.q6NQT-1SBngwLEpxA_bylu3lXm5Iq7QuDjyd4c-3qi0',
 userDomain: 'phccl.example'
};
