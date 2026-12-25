import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40),userDomain:'phccl.example'};
let roles=['scorer'],calls=[],fail={};
globalThis.fetch=async(url,o={})=>{const p=new URL(url).pathname,body=o.body?JSON.parse(o.body):null;calls.push({p,q:decodeURIComponent(String(url).split("?")[1]||""),method:o.method||'GET',body});
 if(fail[p])return{ok:false,status:400,text:async()=>JSON.stringify({message:fail[p]})};
 const ans={'/auth/v1/token':{access_token:'tok',refresh_token:'r',expires_in:3600,user:{id:'u1',email:'s1@phccl.example'}},'/rest/v1/rpc/phccl_claim_my_teams':0,'/rest/v1/rpc/phccl_my_roles':roles}[p]??{ok:true};
 return{ok:true,status:200,text:async()=>JSON.stringify(ans)}};
const C=await import('../cloud.js');
const {blank,team,match,project}=await import('../engine.js');
const mk=()=>{const db=blank();const a=team(db,'A',['p1','p2']),b=team(db,'B',['q1','q2']);return {db,m:match(db,a.id,b.id,5)}};
const signIn=async r=>{roles=r;fail={};await C.login('s1','pw');calls=[]};

test('publish goes through phccl_publish_score with the match id, snapshot and THIS device id',async()=>{
 await signIn(['scorer']);const {db,m}=mk();await C.publish(m,db,project);
 const c=calls.find(x=>x.p==='/rest/v1/rpc/phccl_publish_score');assert.ok(c);
 assert.equal(c.body.p_match_id,m.id);assert.equal(c.body.p_snapshot.teamA,'A');assert.equal(c.body.p_session,C.deviceId());
 assert.ok(C.deviceId().length>=8);assert.equal(C.deviceId(),C.deviceId());
 assert.ok(!calls.some(x=>x.p==='/rest/v1/phccl_public_scores'),'no direct table write');
});
test('server refusal reaches the caller untouched (and is NOT silently retried as a direct write)',async()=>{
 await signIn(['scorer']);const {db,m}=mk();
 fail['/rest/v1/rpc/phccl_publish_score']='You are not the assigned scorer for this match';
 await assert.rejects(()=>C.publish(m,db,project),/not the assigned scorer/);
 assert.ok(!calls.some(x=>x.p==='/rest/v1/phccl_public_scores'));
});
test('database without 010 falls back to the old upsert',async()=>{
 await signIn(['scorer']);const {db,m}=mk();
 fail['/rest/v1/rpc/phccl_publish_score']='Could not find the function public.phccl_publish_score in the schema cache';
 await C.publish(m,db,project);
 assert.ok(calls.some(x=>x.p==='/rest/v1/phccl_public_scores'&&x.method==='POST'));
});
test('a non-scorer never reaches the server',async()=>{
 await signIn(['player']);const {db,m}=mk();
 await assert.rejects(()=>C.publish(m,db,project),/not a scorer/);assert.equal(calls.filter(x=>x.p.includes('publish_score')).length,0);
});
test('unpublish / delete use withdraw_score first, then fall back',async()=>{
 await signIn(['scorer']);
 await C.unpublish('m1');assert.deepEqual(calls.at(-1).body,{p_match_id:'m1',p_delete:false});
 fail['/rest/v1/rpc/phccl_delete_match']='Could not find the function';   // database without 018
 await C.deletePublished('m1');assert.equal(calls.at(-2).body.p_delete,true);assert.match(calls.at(-1).p,/phccl_public_scores/,'asks the server whether the row is really gone');
 assert.match(calls.at(-1).q,/id=in\.\(m1,[0-9a-f-]{36}\)/,'at an address the shared cache has never answered');
 fail['/rest/v1/rpc/phccl_withdraw_score']='Could not find the function';calls=[];
 await C.unpublish('m1');assert.equal(calls.at(-1).method,'PATCH');
});
test('assignment wrappers send the right RPC bodies',async()=>{
 await signIn(['admin']);
 await C.registerMatch('id1','rahul',{x:1},{title:'T',teamA:'A',teamB:'B',overs:6});
 assert.deepEqual(calls.at(-1).body,{p_match_id:'id1',p_scorer_email:'rahul@phccl.example',p_setup:{x:1},p_title:'T',p_team_a:'A',p_team_b:'B',p_overs:6});
 await C.reassignMatch('id1','sam@x.com','phone died');assert.deepEqual(calls.at(-1).body,{p_match_id:'id1',p_scorer_email:'sam@x.com',p_reason:'phone died'});
 await C.claimScoring('id1',true);assert.equal(calls.at(-1).body.p_takeover,true);assert.equal(calls.at(-1).body.p_session,C.deviceId());
 await C.setSetting('lock_completed_matches',false);assert.deepEqual(calls.at(-1).body,{p_key:'lock_completed_matches',p_value:false});
 await C.listAdminLog(10,'');assert.equal(calls.at(-1).body.p_action,null);
 await C.cancelMatch('id1','rain');await C.reopenMatch('id1','oops');await C.systemHealth();await C.getSettings();await C.myAssignedMatches();await C.listMatchAssignments('all');
 assert.ok(calls.every(c=>c.p.startsWith('/rest/v1/rpc/phccl_')));
});

/* ---- Settings page ---- */
const {S}=await import('../state.js');
const V2=await import('../views2.js');
const page=async(r,settings)=>{await signIn(r);S.db=blank();S.league={state:'ok'};S.settings=settings||null;S.assigned={rows:[]};return V2.settings()};
const SET={require_scorer_assignment:true,scorers_may_self_assign:true,lock_completed_matches:true,session_ttl_seconds:90};
test('Super Admin sees match rules, health check, audit log and the rule chips',async()=>{
 const h=await page(['super_admin'],SET);
 for(const a of ['matchrules','healthcheck','auditlog','listmatches','listallusers'])assert.ok(h.includes(`data-act="${a}"`),a);
 assert.match(h,/One assigned scorer per match/);assert.match(h,/Device lock 90 s/);assert.match(h,/Database setup: run the numbered setup scripts/);assert.doesNotMatch(h,/<code>/);
});
test('rules switched off are shown as a warning chip',async()=>{
 const h=await page(['super_admin'],{...SET,require_scorer_assignment:false});assert.match(h,/Assignment NOT required/);
});
test('Admin sees match assignments but NOT super-admin tools',async()=>{
 const h=await page(['admin'],SET);
 assert.ok(h.includes('data-act="listmatches"'));
 for(const a of ['matchrules','healthcheck','auditlog','listallusers'])assert.ok(!h.includes(`data-act="${a}"`),a);
});
test('connected app: no PIN card; only the Super Admin can re-point the Supabase connection',async()=>{
 const sa=await page(['super_admin'],SET),ad=await page(['admin'],SET);
 assert.ok(!sa.includes('data-act="changepin"')&&!ad.includes('data-act="changepin"'));
 assert.ok(sa.includes('data-form="cloud"'));assert.ok(!ad.includes('data-form="cloud"'));assert.ok(!ad.includes('data-act="matchrules"'),'Admin has no System tab content');
});
test('no stale migration list on the page',async()=>{const h=await page(['super_admin'],SET);assert.ok(!/006_security_hardening\.sql<\/code> in order/.test(h));assert.match(h,/rev 16/)});
