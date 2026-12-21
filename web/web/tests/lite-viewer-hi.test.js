import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();localStorage.setItem('phccl-lang','hi');globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const dom=new JSDOM(`<!doctype html><html><body data-mode="viewer">
 <header class="vtop"><a id="vStudio" href="#/login"><span>Sign in</span></a><button data-act="langtoggle">x</button><button data-act="themetoggle"></button><span id="connection"></span><span id="liveBadge" hidden></span></header>
 <nav id="nav"></nav><a data-vnav="live" href="#/v/live">Live</a><a data-vnav="stats" href="#/v/stats">Stats</a>
 <main id="view" aria-busy="true"></main><div id="toast"></div><div id="sheetRoot"></div></body></html>`,{url:'https://phccl.test/#/v/live',pretendToBeVisual:true});
for(const k of['window','document','navigator','location','CSS'])try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
globalThis.addEventListener=(...a)=>dom.window.addEventListener(...a);globalThis.dispatchEvent=e=>dom.window.dispatchEvent(e);
globalThis.MutationObserver=dom.window.MutationObserver;globalThis.matchMedia=()=>({matches:false,addEventListener(){},addListener(){}});globalThis.innerWidth=390;globalThis.innerHeight=800;
dom.window.scrollTo=()=>{};globalThis.scrollTo=()=>{};globalThis.CustomEvent=dom.window.CustomEvent;
globalThis.getComputedStyle=dom.window.getComputedStyle.bind(dom.window);globalThis.requestAnimationFrame=f=>setTimeout(f,0);
const iv=[];const realSI=globalThis.setInterval;globalThis.setInterval=(f)=>{iv.push(f);return 0};   // keep the test process able to exit

test('lite shell with Hindi chosen: loads the Hindi tables on demand, registers the commentary writer, translates the page',async()=>{
 const {HOOKS}=await import('../lang.js');
 assert.equal(HOOKS.commentary,null,'nothing Hindi is loaded before the shell starts');
 await import('../viewer-app.js');await new Promise(r=>setTimeout(r,150));
 assert.equal(document.documentElement.lang,'hi');
 assert.equal(typeof HOOKS.commentary,'function','Hindi commentary writer registered');
 assert.equal(document.querySelector('[data-act=langtoggle]').textContent,'EN');
 assert.ok(document.getElementById('view').innerHTML.length>100,'page rendered after the async Hindi load');
 assert.ok(/[\u0900-\u097F]/.test(document.body.textContent),'visible text is Hindi');
});
