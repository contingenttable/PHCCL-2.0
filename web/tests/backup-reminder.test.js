/* Backup nudges: remind after 3 days without a downloaded file; end-of-match snapshot may bypass the 30-min throttle. */
import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();
const {needsDownloadReminder,REMIND_MS,lastExport,markExported}=await import('../backup.js');
const {tr,setLang}=await import('../i18n.js');

test('no reminder when there are no matches',()=>assert.equal(needsDownloadReminder(0,0),false));
test('reminder when never downloaded',()=>assert.equal(needsDownloadReminder(0,3),true));
test('no reminder right after a download',()=>assert.equal(needsDownloadReminder(Date.now()-1000,3),false));
test('reminder after 3 days',()=>assert.equal(needsDownloadReminder(Date.now()-REMIND_MS-1,3),true));
test('markExported stores a timestamp',()=>{assert.equal(lastExport(),0);markExported();assert.ok(Date.now()-lastExport()<2000)});
test('reminder text has Hindi',()=>{setLang('hi');const m='Match saved — download a backup file from Settings';assert.notEqual(tr(m),m);setLang('en')});
