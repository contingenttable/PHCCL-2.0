// Safe to ship: ONLY the publishable / anon key, NEVER a service_role / secret key.
// On Vercel you normally leave this file alone: set SUPABASE_URL and SUPABASE_ANON_KEY as Environment Variables and the build writes this file for you.
// userDomain: usernames become username@userDomain (vikash → vikash@phccl.example). Must match 003_admin_roles.sql.
window.PHCCL_PUBLIC_CLOUD={url:'',key:'',userDomain:'phccl.example'};
