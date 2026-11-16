import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {mayResetFan} from '../perms.js';
test('only admins can reset the fan zone',()=>{
 assert.equal(mayResetFan(['admin']),true);assert.equal(mayResetFan(['super_admin']),true);
 for(const r of ['scorer','team_admin','player'])assert.equal(mayResetFan([r]),false);
});
test('migration 017 is admin-gated and not callable by anon',()=>{
 const s=fs.readFileSync(new URL('../../supabase/migrations/017_fan_reset.sql',import.meta.url),'utf8');
 assert.match(s,/phccl_is_admin\(\)/);assert.match(s,/revoke all on function public\.phccl_fan_reset\(uuid\) from public, anon/);
});
