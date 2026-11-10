import {copyFileSync,mkdirSync,existsSync,writeFileSync} from 'node:fs';
/* Static files that must stay un-hashed at the site root (service worker, manifest, theme bootstrap). */
const STATIC=['theme-boot.js','sw.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','og.png','robots.txt','llms.txt'];
/* public-config.js is generated at build time from Vercel Environment Variables, so no key is ever committed:
     SUPABASE_URL        https://PROJECT.supabase.co
     SUPABASE_ANON_KEY   publishable / anon key (NEVER the service_role / secret key)
     PHCCL_USER_DOMAIN   optional, default phccl.example  (username "vikash" → vikash@phccl.example)
   Without env vars the committed public-config.js is copied as-is. */
export default {base:'./',build:{rollupOptions:{input:{main:'index.html',overlay:'overlay.html'}}},plugins:[{name:'copy-static',closeBundle(){
 mkdirSync('dist',{recursive:true});for(const f of STATIC)if(existsSync(f))copyFileSync(f,'dist/'+f);
 const url=(process.env.SUPABASE_URL||'').trim(),key=(process.env.SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),dom=(process.env.PHCCL_USER_DOMAIN||'').trim();
 if(url||key){
  if(/service_role|sb_secret_/i.test(key))throw Error('Refusing to build: SUPABASE_ANON_KEY looks like a secret / service-role key');
  const cfg={url,key,...(dom?{userDomain:dom}:{})};
  writeFileSync('dist/public-config.js',`window.PHCCL_PUBLIC_CLOUD=${JSON.stringify(cfg)};\n`);console.log('public-config.js generated from environment variables');
 }else if(existsSync('public-config.js'))copyFileSync('public-config.js','dist/public-config.js');
}}]};
