import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40),userDomain:'phccl.example'};
let calls=[],meta={};
globalThis.fetch=async(url,o={})=>{const p=new URL(url).pathname,body=o.body?JSON.parse(o.body):null;calls.push({p,method:o.method||'GET',body});
 const ans={'/auth/v1/token':{access_token:'t'+calls.length,refresh_token:'r',expires_in:3600,user:{id:'u1',email:'rahul@example.com',user_metadata:meta}},
  '/auth/v1/verify':{access_token:'rec',refresh_token:'r',expires_in:3600,user:{id:'u1',email:'rahul@example.com',user_metadata:{}}},
  '/rest/v1/rpc/phccl_my_roles':['player']}[p]??{};
 return{ok:true,status:200,text:async()=>JSON.stringify(ans)}};
const A=await import('../account.js');const C=await import('../cloud.js');

test('passwordIssue: length, bytes, edge spaces',()=>{
 assert.match(A.passwordIssue('short'),/at least 8/);assert.match(A.passwordIssue('a'.repeat(73)),/at most 72/);
 assert.match(A.passwordIssue(' padded-pass '),/spaces/);assert.equal(A.passwordIssue('correct horse battery'),'');
 assert.match(A.passwordIssue('é'.repeat(40)),/at most 72/,'72 is a BYTE limit, é is 2 bytes')});
test('passwordStrength: weak, common, contains username, strong',()=>{
 assert.equal(A.passwordStrength('').score,0);assert.equal(A.passwordStrength('abc').label,'Too short');
 assert.equal(A.passwordStrength('password123').tone,'bad');assert.equal(A.passwordStrength('Rahul@2024x',{user:'rahul@example.com'}).tone,'bad');
 assert.equal(A.passwordStrength('11111111').tone,'bad');
 assert.ok(A.passwordStrength('Tr1cky-Lime-Over!').score>=3);assert.equal(A.passwordStrength('Tr1cky-Lime-Over-Boundary9!').label,'Strong')});
test('checkNewPassword covers each failure with a clear message',()=>{
 assert.match(A.checkNewPassword({current:'',next:'Tr1cky-Lime!',again:'Tr1cky-Lime!'}),/current password/);
 assert.match(A.checkNewPassword({current:'old',next:'Tr1cky-Lime!',again:'different!!'}),/do not match/);
 assert.match(A.checkNewPassword({current:'Tr1cky-Lime!',next:'Tr1cky-Lime!',again:'Tr1cky-Lime!'}),/different/);
 assert.match(A.checkNewPassword({current:'x',next:'password1',again:'password1'}),/too easy/);
 assert.equal(A.checkNewPassword({next:'Tr1cky-Lime!',again:'Tr1cky-Lime!',needCurrent:false}),'')});
test('canEmailReset: username and made-up-domain accounts cannot receive mail',()=>{
 assert.equal(A.canEmailReset('vikash').reason,'username');assert.equal(A.canEmailReset('vikash@phccl.example').reason,'username');
 assert.equal(A.canEmailReset('VIKASH@PHCCL.EXAMPLE').reason,'username');assert.match(A.canEmailReset('').reason,/email/);
 assert.match(A.canEmailReset('a@b').reason,/valid/);assert.deepEqual(A.canEmailReset(' Rahul@Example.com '),{ok:true,email:'rahul@example.com'})});
test('initialsOf',()=>{assert.equal(A.initialsOf('vikash@phccl.example'),'VI');assert.equal(A.initialsOf('rahul.verma@x.com'),'RV');assert.equal(A.initialsOf(''),'?')});

test('requestPasswordReset: username account never calls the server; real email calls /auth/v1/recover',async()=>{
 calls=[];await assert.rejects(()=>C.requestPasswordReset('vikash'),/Super Admin/);assert.equal(calls.length,0);
 const em=await C.requestPasswordReset('Rahul@Example.com');assert.equal(em,'rahul@example.com');
 assert.equal(calls.at(-1).p,'/auth/v1/recover');assert.deepEqual(calls.at(-1).body,{email:'rahul@example.com'})});
test('forgot-password finish: verify code (type recovery) then set the password WITHOUT asking for the old one',async()=>{
 calls=[];await C.verifyRecovery('rahul@example.com',' 123456 ');
 const v=calls.find(c=>c.p==='/auth/v1/verify');assert.deepEqual(v.body,{type:'recovery',email:'rahul@example.com',token:'123456'});
 await C.changeMyPassword('','Tr1cky-Lime!',{recovery:true});
 assert.ok(!calls.some(c=>c.p==='/auth/v1/token'),'no re-auth in recovery mode');
 const put=calls.find(c=>c.method==='PUT');assert.equal(put.body.password,'Tr1cky-Lime!')});
test('temporary-password flag: set at sign-in from user_metadata, cleared after the change',async()=>{
 meta={must_change_password:true};await C.login('rahul@example.com','Temp-pass-1');
 assert.equal(C.mustChangePassword(),true);
 await C.changeMyPassword('Temp-pass-1','My-own-Pass-9');assert.equal(C.mustChangePassword(),false);
 assert.equal(calls.find(c=>c.method==='PUT').body.data.must_change_password,false);meta={}});
