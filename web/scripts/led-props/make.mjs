/* node scripts/led-props/make.mjs : draws the pictures of shots.js in a browser and saves them as ledfx/img/<name>.webp. Needs playwright-core's browser (CHROME_PATH). */
import {build} from 'vite';
import {chromium} from 'playwright-core';
import {writeFileSync,mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const web=fileURLToPath(new URL('../../',import.meta.url)),out=mkdtempSync(join(tmpdir(),'props-'));
/* drawn at twice the size (w, h) and halved, which smooths the edges */
const SIZE={ball:[900,900],stump:[96,900],bail:[520,114],bat:[300,1040],trophy:[800,960],coin:[640,640]};
await build({configFile:false,root:web,logLevel:'error',build:{outDir:out,lib:{entry:join(web,'scripts/led-props/shots.js'),formats:['iife'],name:'shots',fileName:()=>'shots.js'}}});
const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader']}),js=readFileSync(join(out,'shots.js'),'utf8');
await Promise.all(Object.entries(SIZE).map(async([n,[w,h]])=>{const p=await b.newPage();await p.addScriptTag({content:js});
 const u=await p.evaluate(async([n,w,h])=>{const i=new Image();i.src=await shot(n,w*2,h*2);await i.decode();const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(i,0,0,w,h);return c.toDataURL('image/webp',.86)},[n,w,h]);
 const d=Buffer.from(u.split(',')[1],'base64');writeFileSync(join(web,'ledfx/img',n+'.webp'),d);console.log(n,Math.round(d.length/1024)+' KB')}));
await b.close();
