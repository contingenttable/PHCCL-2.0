# Moving the site to another Vercel account / project

Share the viewer link on a **custom domain** you own, not the free `.vercel.app` address: a deleted `.vercel.app` name goes back into a public pool and someone else can take it.

1. Save the environment variables (Settings -> Environment Variables): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `PHCCL_USER_DOMAIN` if you set it. Never use the secret / service-role key.
2. In the old project: Settings -> Domains -> Remove your custom domain.
3. New account: import the project, add the same environment variables, deploy (default is gateway mode, nothing else to set).
4. New project: Settings -> Domains -> Add your custom domain and follow the DNS instructions.
5. Open the Live page on two devices and check scores update; sign in as a scorer once.
6. Only then delete the old project.
