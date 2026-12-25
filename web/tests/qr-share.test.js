/* Tapping a QR shares it: picture + link where the phone can, the link where it cannot, the clipboard as the last resort. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

const dom=new JSDOM('<div id="box"></div>',{url:'https://phccl.test/'});
globalThis.document=dom.window.document;globalThis.location=dom.window.location;
const ctx=new Proxy({},{get:(t,k)=>k==='measureText'?()=>({width:10}):()=>{},set:()=>true});
dom.window.HTMLCanvasElement.prototype.getContext=()=>ctx;
dom.window.HTMLCanvasElement.prototype.toBlob=function(cb){cb(new Blob(['x'],{type:'image/png'}))};
const setNav=v=>Object.defineProperty(globalThis,'navigator',{value:v,configurable:true});
setNav({});
const {mountQr}=await import('../qr-share.js');

const URL_='https://phccl.test/m/m1';
async function tap(nav,opt={}){
 setNav(nav);const notes=[],box=document.getElementById('box');
 await mountQr(box,URL_,{kind:'match',title:'A vs B',notice:m=>notes.push(m),...opt});
 const b=box.querySelector('button.qr-tap');assert.ok(b.getAttribute('aria-label'));assert.ok(b.querySelector('svg'));
 await b.onclick();return notes;
}

test('tapping the QR shares its picture together with the link, using the text as it is at that moment',async()=>{
 let got,live='old';const nav={canShare:()=>true,share:async d=>{got=d}};
 const p=tap(nav,{text:()=>live});live=`120/3 ${URL_}`;await p;
 assert.equal(got.files[0].type,'image/png');assert.equal(got.files[0].name,'qr-match-A-vs-B.png');assert.equal(got.text,`120/3 ${URL_}`);
 await tap(nav);assert.ok(got.text.includes(URL_),'the link always travels with the picture');
});
test('without picture sharing the link is shared; without any sharing it is copied',async()=>{
 let got;await tap({share:async d=>{got=d}});assert.deepEqual(got,{title:'A vs B',url:URL_});
 let copied;const notes=await tap({clipboard:{writeText:async t=>{copied=t}}});assert.equal(copied,URL_);assert.deepEqual(notes,['Link copied']);
});
test('closing the share sheet does nothing; a real failure copies the link',async()=>{
 const copied=[],clipboard={writeText:async t=>{copied.push(t)}},fail=name=>async()=>{throw Object.assign(Error(name),{name})};
 assert.deepEqual(await tap({clipboard,share:fail('AbortError')}),[]);assert.equal(copied.length,0);
 await tap({clipboard,share:fail('NotAllowedError')});assert.deepEqual(copied,[URL_]);
});
