/* Server-side only (never sent to the browser). Used when the SUPABASE_URL / SUPABASE_ANON_KEY environment variables are not set.
   The files in api/ whose name starts with an underscore are helpers, not endpoints. */
export const FALLBACK_URL='https://qohyyopiqxvqvtksjdkq.supabase.co';
export const FALLBACK_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFvaHl5b3BpcXh2cXZ0a3NqZGtxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzMzc0ODUsImV4cCI6MjEwODkxMzQ4NX0.q6NQT-1SBngwLEpxA_bylu3lXm5Iq7QuDjyd4c-3qi0';
export const upstream=(env=(globalThis.process&&process.env)||{})=>({
  base:String(env.SUPABASE_URL||FALLBACK_URL).trim().replace(/\/+$/,''),
  key:String(env.SUPABASE_ANON_KEY||env.SUPABASE_PUBLISHABLE_KEY||FALLBACK_KEY).trim(),
});
