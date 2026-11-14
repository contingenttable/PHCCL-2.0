/* The app must never tell the person using it where the data lives, or show internal codes/addresses. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {friendlyErr} from '../util.js';

const rd=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const stripComments=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'');

test('friendlyErr hides provider names, addresses and internal codes',()=>{
  assert.equal(friendlyErr(new TypeError('Failed to fetch')),'No internet connection — check your network and try again');
  assert.equal(friendlyErr('JWT expired'),'Your session expired — please sign in again');
  assert.match(friendlyErr('Could not find the function public.x in the schema cache (PGRST202)'),/database update is needed/);
  const out=friendlyErr('Request to https://abc.supabase.co/rest/v1/league failed: 502');
  assert.doesNotMatch(out,/supabase|https?:|rest\/v1/i);
  assert.doesNotMatch(friendlyErr('Supabase auth error: rate limit'),/supabase/i);
  assert.equal(friendlyErr(''),'');
});

test('user-facing source never names the database provider or its tooling',()=>{
  for(const f of ['app.js','views.js','views2.js','viewer.js','gate.js','register.js','assign.js','qm-actions.js','release-ui.js','account-ui.js','sheets.js','ui.js']){
    const code=stripComments(rd(f));
    assert.doesNotMatch(code,/supabase|SQL Editor|service_role|\.sql\b/i,f);
  }
});
