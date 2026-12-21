import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();
const I=await import('../i18n.js');

test('English is the default and nothing is translated',()=>{
 assert.equal(I.getLang(),'en');assert.equal(I.tr('Live scores'),'Live scores');
 const d=new JSDOM('<body><h1>Live scores</h1></body>').window.document;I.applyHindi(d.body);assert.equal(d.querySelector('h1').textContent,'Live scores');
});
test('Hindi: exact phrases, whitespace kept, unknown text untouched',()=>{
 I.setLang('hi');assert.equal(I.getLang(),'hi');
 assert.equal(I.tr('Live scores'),'लाइव स्कोर');assert.equal(I.tr('  Recent matches \n'),'  हाल के मैच \n');
 assert.equal(I.tr('Mumbai Indians'),'Mumbai Indians');assert.equal(I.tr(''),'');
});
test('Hindi: result sentences',()=>{
 assert.equal(I.tr('Red Bulls won by 5 runs'),'Red Bulls 5 रन से जीता');
 assert.equal(I.tr('Blue Kings won by 1 wicket'),'Blue Kings 1 विकेट से जीता');
 assert.equal(I.tr('Starts in 2h 10m'),'शुरू होने में 2 घंटे 10 मिनट');   // the duration is translated too (was left as "2h 10m")
});
test('applyHindi translates text nodes + aria-label/placeholder but never form values or scripts',()=>{
 const d=new JSDOM('<body><nav aria-label="Stats"><a>Home</a><a>Teams</a></nav><input placeholder="Register" value="Live"><textarea>Live</textarea><script>var x="Live"</script><b>Team Live Wire</b></body>').window.document;
 I.applyHindi(d.body);
 assert.equal(d.querySelector('a').textContent,'होम');assert.equal(d.querySelector('nav').getAttribute('aria-label'),'आँकड़े');
 assert.equal(d.querySelector('input').getAttribute('placeholder'),'रजिस्टर करें');assert.equal(d.querySelector('input').value,'Live');
 assert.equal(d.querySelector('textarea').textContent,'Live');assert.equal(d.querySelector('script').textContent,'var x="Live"');
 assert.equal(d.querySelector('b').textContent,'Team Live Wire');
});
test('initI18n sets <html lang>, the toggle label and translates content added later (live polling)',async()=>{
 const w=new JSDOM('<body><button data-act="langtoggle"></button><div id="view"></div></body>').window;globalThis.MutationObserver=w.MutationObserver;
 I.initI18n(w.document);assert.equal(w.document.documentElement.lang,'hi');assert.equal(w.document.querySelector('[data-act=langtoggle]').textContent,'EN');
 w.document.getElementById('view').innerHTML='<h2>Latest results</h2><p>Top scorers</p>';
 await new Promise(r=>setTimeout(r,20));
 assert.equal(w.document.querySelector('h2').textContent,'ताज़ा नतीजे');assert.equal(w.document.querySelector('p').textContent,'सर्वाधिक रन बनाने वाले');
});
test('every Hindi value is non-empty and differs from its key',()=>{for(const [k,v] of Object.entries(I.HI)){assert.ok(v&&v!==k,k)}});
