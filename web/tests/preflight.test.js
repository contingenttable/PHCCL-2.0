/* Match-day checklist: correct verdicts, and every line has a Hindi translation (consistency with the rest of the app). */
import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();
const {preflightChecks,summary,SNAP_FRESH_MS}=await import('../preflight.js');
const {tr,setLang}=await import('../i18n.js');
const now=1e12,good={online:true,cloud:true,signedIn:true,sync:'live',teamSizes:[11,11],matches:2,lastSnapAt:now-1000,lastExportAt:now-1000,now};
const by=(rows,chk)=>rows.find(r=>r.chk===chk);

test('all good -> no failures or warnings',()=>{const s=summary(preflightChecks(good));assert.deepEqual(s,{fail:0,warn:0})});
test('one team only -> FAIL',()=>assert.equal(by(preflightChecks({...good,teamSizes:[11]}),'Teams').status,'FAIL'));
test('tiny squad -> FAIL',()=>assert.equal(by(preflightChecks({...good,teamSizes:[11,1]}),'Squads').status,'FAIL'));
test('sync error -> FAIL, not live -> INFO',()=>{assert.equal(by(preflightChecks({...good,sync:'error'}),'Live sync').status,'FAIL');assert.equal(by(preflightChecks({...good,sync:'off'}),'Live sync').status,'INFO')});
test('offline -> WARN; signed out -> WARN',()=>{assert.equal(by(preflightChecks({...good,online:false}),'Internet').status,'WARN');assert.equal(by(preflightChecks({...good,signedIn:false}),'Cloud account').status,'WARN')});
test('stale snapshot and no export -> WARN',()=>{const r=preflightChecks({...good,lastSnapAt:now-SNAP_FRESH_MS-1,lastExportAt:0});assert.equal(by(r,'Backup copy').status,'WARN');assert.equal(by(r,'Backup file').status,'WARN')});
test('empty league -> no backup warnings',()=>{const r=preflightChecks({...good,matches:0,lastSnapAt:0,lastExportAt:0});assert.equal(by(r,'Backup copy').status,'INFO');assert.equal(by(r,'Backup file').status,'INFO')});
test('every checklist line has Hindi',()=>{
 setLang('hi');const seen=new Set();
 for(const online of [true,false])for(const cloud of [true,false])for(const signedIn of [true,false])for(const sync of ['off','live','error'])
 for(const teamSizes of [[],[5],[5,1],[11,11]])for(const matches of [0,2])for(const lastSnapAt of [0,now-1000])for(const lastExportAt of [0,now-1000])
  for(const r of preflightChecks({online,cloud,signedIn,sync,teamSizes,matches,lastSnapAt,lastExportAt,now}))[r.area,r.chk,r.detail].forEach(t=>seen.add(t));
 const missing=[...seen].filter(t=>tr(t)===t);setLang('en');
 assert.deepEqual(missing,[]);
});
