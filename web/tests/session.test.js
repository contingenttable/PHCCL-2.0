/* Staying signed in: one renewal at a time, and only a clear "no" from the server ends a sign-in. */
import test from 'node:test';import assert from 'node:assert/strict';
import {startHash} from '../route-mode.js';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40)};
const KEY='phccl-scorer-session',sess=(o={})=>JSON.stringify({token:'old',refresh:'r1',exp:Date.now()-1000,user:'a@b.example',userId:'u',role:'scorer',roles:['scorer'],...o});
let calls=[],renewal=async()=>({status:200,body:{access_token:'new',refresh_token:'r2',expires_in:3600,user:{id:'u',email:'a@b.example'}}});
globalThis.fetch=async(url,o)=>{const u=new URL(url),renew=u.searchParams.get('grant_type')==='refresh_token';calls.push(renew?'renew':o.headers.Authorization);
 const r=renew?await renewal():{status:200,body:[]};return{ok:r.status<400,status:r.status,text:async()=>JSON.stringify(r.body)}};
const C=await import('../cloud.js');
const start=(o,where=localStorage)=>{calls=[];localStorage.removeItem(KEY);sessionStorage.removeItem(KEY);where.setItem(KEY,sess(o));assert.ok(C.restoreSession())};
const ask=()=>C.leagueDirectory();

test('many calls at once renew the sign-in once, and all use the new key',async()=>{
 start();await Promise.all([ask(),ask(),ask()]);
 assert.equal(calls.filter(c=>c==='renew').length,1);assert.deepEqual([...new Set(calls)],['renew','Bearer new']);assert.equal(JSON.parse(localStorage.getItem(KEY)).refresh,'r2');
});
test('no signal, a timeout, too many requests or a server fault keep the person signed in',async()=>{
 const ok=renewal;
 for(const f of[async()=>{throw TypeError('Failed to fetch')},...[429,502,503,504].map(status=>async()=>({status,body:{message:'busy'}}))]){
  start();renewal=f;await assert.rejects(ask);assert.ok(C.loggedIn());assert.ok(localStorage.getItem(KEY));
 }
 renewal=ok;await ask();assert.equal(calls.at(-1),'Bearer new','and it carries on when the server answers');
});
test('a refusal ends the sign-in and says so',async()=>{
 const ok=renewal;let why='';C.onSessionChange(w=>{why=w});start();renewal=async()=>({status:400,body:{msg:'Invalid Refresh Token: Already Used'}});
 await assert.rejects(ask,/Session expired/);assert.ok(!C.loggedIn());assert.equal(why,'expired');assert.equal(localStorage.getItem(KEY),null);renewal=ok;
});
test('a key another tab already renewed is taken from storage, not asked for again',async()=>{
 start();localStorage.setItem(KEY,sess({token:'theirs',refresh:'r9',exp:Date.now()+36e5}));await ask();assert.deepEqual(calls,['Bearer theirs']);
});
test('a role check does not write an old key over a renewed one',async()=>{
 start({exp:Date.now()+36e5/2});localStorage.setItem(KEY,sess({token:'theirs',refresh:'r9',exp:Date.now()+36e5}));await C.loadRole();
 assert.equal(JSON.parse(localStorage.getItem(KEY)).refresh,'r9');
});
test('a tab that waited its turn does not renew again',async()=>{
 start();const nav=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:async(_,f)=>{localStorage.setItem(KEY,sess({token:'theirs',refresh:'r9',exp:Date.now()+36e5}));C.restoreSession();return f()}}}});
 try{await ask()}finally{nav?Object.defineProperty(globalThis,'navigator',nav):delete globalThis.navigator}
 assert.deepEqual(calls,['Bearer theirs']);
});
test('signing out while a renewal is under way stays signed out',async()=>{
 const ok=renewal;start();renewal=async()=>{C.logout();return ok()};await ask().catch(()=>{});assert.ok(!C.loggedIn());assert.equal(localStorage.getItem(KEY),null);renewal=ok;
});
test('a sign-in for this tab only does not remove one kept on the device when it renews',async()=>{
 start({},sessionStorage);localStorage.setItem(KEY,sess({user:'other@b.example',exp:Date.now()+36e5}));await ask();
 assert.equal(JSON.parse(localStorage.getItem(KEY)).user,'other@b.example');assert.equal(JSON.parse(sessionStorage.getItem(KEY)).token,'new');
});
test('bare address: signed in goes to the last studio page, everyone else to the public pages',()=>{
 const at=(hash,o,cloud)=>startHash(hash,k=>o[k]??null,cloud),on={'phccl-scorer-session':'{"token":"t"}'};
 assert.equal(at('',{}),'');assert.equal(at('',on),'#/home');assert.equal(at('#',{...on,'phccl-last-page':'#/score'}),'#/score');
 assert.equal(at('#/v/live',on),'');assert.equal(at('#/teams',on),'');
 for(const bad of['#/login','#/v/live','javascript:x','https://x.example'])assert.equal(at('',{...on,'phccl-last-page':bad}),'#/home');
 assert.equal(at('',{'phccl-studio-open':'1'},true),'');assert.equal(at('',{'phccl-studio-open':'1'},false),'#/home');
});
test('a web address set as the username domain is ignored',()=>{
 const c=globalThis.PHCCL_PUBLIC_CLOUD,to=d=>{globalThis.PHCCL_PUBLIC_CLOUD={...c,userDomain:d};return C.toEmail('Vikash')};
 assert.equal(to('https://site.example/'),'vikash@phccl.example');assert.equal(to('@club.example'),'vikash@club.example');assert.equal(to(''),'vikash@phccl.example');globalThis.PHCCL_PUBLIC_CLOUD=c;
});
