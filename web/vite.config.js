import {copyFileSync,mkdirSync,existsSync,writeFileSync,readdirSync,readFileSync} from 'node:fs';
import {upstream} from './api/_upstream.js';
/* Gateway mode (default): the browser is given url '/_c' and the server adds the real address + key (api/c.js). Set PHCCL_PROXY=0 only to ship the direct address instead. */
const PROXY=process.env.PHCCL_PROXY!=='0';
/* Static files that must stay un-hashed at the site root (service worker, manifest, theme bootstrap). */
const STATIC=['theme-boot.js','sw.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','og.png','logo.png','robots.txt','llms.txt'];
/* public-config.js is generated at build time from Vercel Environment Variables, so no key is ever committed:
     SUPABASE_URL        the project address (kept on the server by api/c.js; not sent to the browser in gateway mode)
     SUPABASE_ANON_KEY   publishable / anon key (NEVER the service_role / secret key)
     PHCCL_USER_DOMAIN   optional, default phccl.example  (username "vikash" → vikash@phccl.example)
   Without env vars the committed public-config.js is copied as-is. */
export default {base:'./',server:{proxy:{'/_c':{target:upstream().base,changeOrigin:true,rewrite:p=>p.replace(/^\/_c/,''),configure:px=>px.on('proxyReq',r=>{const {key}=upstream();r.setHeader('apikey',key);const a=r.getHeader('authorization');if(!a||a==='Bearer proxy')r.setHeader('authorization','Bearer '+key)})}}},build:{chunkSizeWarningLimit:1000,assetsInlineLimit:f=>/\.(mp3|mp4|webm|webp)$/.test(f)?false:undefined,rollupOptions:{input:{main:'index.html',overlay:'overlay.html'},output:{manualChunks(id){if(id.includes('node_modules/qrcode-generator'))return 'vendor-qr';if(/\/(i18n-hi2|hindi-commentary)\.js$/.test(id))return 'lang-hi'}}}},plugins:[{name:'gateway-csp',transformIndexHtml:html=>PROXY?html.replace(/ https:\/\/\*\.supabase\.co/g,''):html},{name:'copy-static',closeBundle(){
 mkdirSync('dist',{recursive:true});for(const f of STATIC)if(existsSync(f))copyFileSync(f,'dist/'+f);
 const url=(process.env.SUPABASE_URL||'').trim(),key=(process.env.SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),dom=(process.env.PHCCL_USER_DOMAIN||'').trim();
 if(url||key){
  if(/service_role|sb_secret_/i.test(key))throw Error('Refusing to build: SUPABASE_ANON_KEY looks like a secret / service-role key');
  const cfg={url:PROXY?'/_c':url,key:PROXY?'proxy':key,...(dom?{userDomain:dom}:{})};
  writeFileSync('dist/public-config.js',`window.PHCCL_PUBLIC_CLOUD=${JSON.stringify(cfg)};\n`);console.log('public-config.js generated from environment variables');
 }else if(existsSync('public-config.js'))copyFileSync('public-config.js','dist/public-config.js');
 /* the 3D stage of the LED board is large and only an LED screen needs it, so phones do not fetch it ahead (it is kept once used) */
 const assets=readdirSync('dist/assets').filter(f=>/\.(js|css|woff2|png|webmanifest)$/.test(f)&&!/^(stage|led-)/.test(f)).map(f=>'./assets/'+f);
 const extra=[...assets,'./public-config.js','./theme-boot.js','./logo.png'];
 writeFileSync('dist/sw.js',readFileSync('dist/sw.js','utf8').replace("const SHELL=[",`const SHELL=[${extra.map(u=>`'${u}'`).join(',')},`));
}}]};
