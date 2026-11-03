import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal browser stubs so cloud.js can run under node
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40),userDomain:'phccl.example'};
let rpc={};globalThis.fetch=async(url,o)=>{const p=new URL(url).pathname;
 const ans=rpc[p]; if(ans===undefined)return{ok:false,status:404,text:async()=>JSON.stringify({message:'not found'})};
 return{ok:true,status:200,text:async()=>JSON.stringify(typeof ans==='function'?ans(o):ans)}};
const C=await import('../cloud.js');
const signIn=async()=>{rpc={'/auth/v1/token':{access_token:'t',refresh_token:'r',expires_in:3600,user:{id:'u1',email:'vikash@phccl.example'}},
 '/rest/v1/rpc/phccl_claim_my_teams':0,'/rest/v1/rpc/phccl_my_roles':['super_admin','scorer','player']};
 await C.login('vikash','pw')};

test('username → email',()=>{assert.equal(C.toEmail('Vikash'),'vikash@phccl.example');assert.equal(C.shortName('vikash@phccl.example'),'vikash')});
test('super_admin counts as admin (old bug: only exact "admin")',async()=>{await signIn();assert.ok(C.isAdmin());assert.ok(C.isSuperAdmin());assert.ok(C.isScorerRole())});
test('one account holds several roles',async()=>{await signIn();assert.deepEqual(C.myRoles(),['super_admin','scorer','player']);assert.ok(C.hasRole('player'));assert.ok(!C.hasRole('team_admin'))});
test('player-only account is not admin/scorer',async()=>{await signIn();rpc['/rest/v1/rpc/phccl_my_roles']=['player'];await C.loadRole();assert.ok(!C.isAdmin());assert.ok(!C.isScorerRole());assert.ok(C.isPlayerRole())});
test('roles survive a token refresh (old bug wiped them)',async()=>{await signIn();
 rpc['/auth/v1/token']={access_token:'t2',refresh_token:'r2',expires_in:3600,user:{id:'u1',email:'vikash@phccl.example'}};
 await C.ensureAuthUser();assert.ok(C.isAdmin())});
test('falls back to single-role function on an un-migrated database',async()=>{await signIn();delete rpc['/rest/v1/rpc/phccl_my_roles'];rpc['/rest/v1/rpc/phccl_my_role']='admin';await C.loadRole();assert.deepEqual(C.myRoles(),['admin'])});
test('"none" from the database means no roles',async()=>{await signIn();delete rpc['/rest/v1/rpc/phccl_my_roles'];rpc['/rest/v1/rpc/phccl_my_role']='none';await C.loadRole();assert.deepEqual(C.myRoles(),[])});
test('logout clears every role',async()=>{await signIn();C.logout();assert.deepEqual(C.myRoles(),[]);assert.ok(!C.isAdmin())});
