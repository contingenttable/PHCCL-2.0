import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const G=await import('../gate.js');

test('no PIN exists on a fresh device and the old factory PIN does NOT unlock it',async()=>{
 assert.equal(G.pinSet(),false);
 await assert.rejects(()=>G.checkPin('7258'),/Create a PIN first/);
 assert.equal(G.unlocked(),false);
});
test('gate shows "Create your PIN" (not a keypad) until a PIN exists',()=>{
 const h=G.gateView();assert.match(h,/Create your PIN/);assert.match(h,/data-form="setpin"/);assert.doesNotMatch(h,/pinpad/);
});
test('setupPin rejects weak / mismatched / malformed PINs',async()=>{
 for(const p of['7258','1111','1234','0000','4321','9876'])await assert.rejects(()=>G.setupPin(p,p),/too easy/,p);
 await assert.rejects(()=>G.setupPin('4821','4822'),/do not match/);
 await assert.rejects(()=>G.setupPin('12','12'),/4 to 8 digits/);
 await assert.rejects(()=>G.setupPin('abcd','abcd'),/4 to 8 digits/);
 assert.equal(G.pinSet(),false);
});
test('setupPin creates a salted hash, unlocks, and the PIN then works / wrong PIN fails',async()=>{
 assert.equal(await G.setupPin('4821','4821'),'This device');
 assert.ok(G.pinSet());assert.ok(G.unlocked());assert.equal(G.pinIsDefault(),false);assert.equal(G.pinLen(),4);
 const raw=JSON.parse(localStorage.getItem('phccl-device-pin'));assert.ok(raw.s&&raw.h&&raw.i>=100000);assert.ok(!JSON.stringify(raw).includes('4821'));
 await assert.rejects(()=>G.setupPin('5937','5937'),/already set/);
 assert.equal(await G.checkPin('4821'),'This device');
 await assert.rejects(()=>G.checkPin('0000'),/Wrong PIN/);
});
test('changePin enforces strength and needs the current PIN',async()=>{
 await new Promise(r=>setTimeout(r,2100)); // back-off after the wrong-PIN test above
 await assert.rejects(()=>G.changePin('4821','7258','7258'),/too easy/);
 assert.equal(await G.changePin('4821','5937','5937'),true);
 assert.equal(await G.checkPin('5937'),'This device');
});
