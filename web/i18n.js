/* i18n.js - opt-in Hindi (हिंदी) for the public viewer. English stays the default and is never touched unless the visitor taps the language button.
   Method: exact-match phrase table + a few sentence patterns, applied to text nodes (and aria-label / placeholder / title). Anything not in the
   table simply stays English, so a missing entry can never break a screen. Add phrases to HI as the UI grows. */
import {getLang,setLang} from './lang.js';
export {getLang,setLang};
export const HI={
 'Match not started yet':'मैच अभी शुरू नहीं हुआ','Match postponed':'मैच स्थगित','Scoreboard':'स्कोरबोर्ड','Days':'दिन','from':'रन · गेंद','Target':'लक्ष्य','Follow':'फ़ॉलो','PIN created - keep it safe':'PIN बन गया — इसे सुरक्षित रखें','Hours':'घंटे','Minutes':'मिनट','Seconds':'सेकंड','Scan to follow':'फ़ॉलो करने के लिए स्कैन करें','Date to be announced':'तारीख़ जल्द घोषित होगी','Head to head':'आमने-सामने','First meeting':'पहला मुक़ाबला','Recent form':'हालिया फ़ॉर्म','Best in this rivalry':'इस प्रतिद्वंद्विता के सर्वश्रेष्ठ','When':'कब',
 'Live':'लाइव','LIVE':'लाइव','Live scores':'लाइव स्कोर','Live now':'अभी लाइव','Matches':'मैच','Match':'मैच','Match centre':'मैच सेंटर','Match gallery':'मैच गैलरी',
 'Stats':'आँकड़े','Statistics':'आँकड़े','Statistics Hub':'आँकड़ा केंद्र','This over':'यह ओवर','Yet to bat':'बल्लेबाज़ी बाकी','Friendly':'दोस्ताना मैच',
 'Teams':'टीमें','Runs':'रन','Recent':'हाल के','Recent matches':'हाल के मैच','Latest results':'ताज़ा नतीजे','All results':'सभी नतीजे','Arena':'एरीना',
 'Sign in':'साइन इन','Register':'रजिस्टर करें','Online':'ऑनलाइन','Offline':'ऑफ़लाइन','Home':'होम','Score':'स्कोर','Updated':'अपडेट','Teams & players':'टीमें और खिलाड़ी','Cups':'कप','More':'और',
 'Go live':'लाइव जाएँ','Quick match':'क्विक मैच','Starts in':'शुरू होने में','Waiting for first ball':'पहली गेंद का इंतज़ार','Broadcast':'प्रसारण',
 'No match is live right now':'अभी कोई मैच लाइव नहीं है','Upcoming':'आने वाले','Finished':'समाप्त','Top score':'सर्वाधिक स्कोर','No matches yet':'अभी कोई मैच नहीं',
 'Finished matches will be collected here.':'समाप्त मैच यहाँ दिखेंगे।','Match not found':'मैच नहीं मिला','Top batter':'टॉप बल्लेबाज़','Top bowler':'टॉप गेंदबाज़',
 'Batter':'बल्लेबाज़','Bowler':'गेंदबाज़','Extras':'अतिरिक्त','Eco':'इकॉन','Commentary':'कमेंट्री','Not enough data yet.':'अभी पर्याप्त डेटा नहीं है।',
 'Target reached':'लक्ष्य पूरा','Starting soon':'जल्द शुरू','Starting now':'अभी शुरू हो रहा है','Happening now':'अभी चल रहा है','Result pending':'नतीजा बाकी',
 'Tournament':'टूर्नामेंट','Wickets':'विकेट','Sixes':'छक्के','Fours':'चौके','Top scorers':'सर्वाधिक रन बनाने वाले','Points table':'पॉइंट्स टेबल','Overs':'ओवर',
 'Loading live matches':'लाइव मैच लोड हो रहे हैं','Loading leaderboards':'लीडरबोर्ड लोड हो रहा है','Loading squads':'टीमें लोड हो रही हैं',
 'Preview':'प्रीव्यू','Preview mode':'प्रीव्यू मोड','Match tied':'मैच टाई','Could not reach the scoreboard':'स्कोरबोर्ड तक नहीं पहुँच सके',
 'Skip to content':'सामग्री पर जाएँ','Patna High Court Cricket League':'पटना हाईकोर्ट क्रिकेट लीग','Wide':'वाइड','No ball':'नो बॉल','Out':'आउट','Not out':'नाबाद'
};
const PAT=[
 [/^(.*?) won toss, chose to (bat|bowl)$/,m=>`${m[1]} ने टॉस जीता, ${m[2]==='bat'?'बल्लेबाज़ी':'गेंदबाज़ी'} चुनी`],
 [/^(.+?) won the toss(?: and| ·) chose to (bat|bowl)$/,m=>`${m[1]} ने टॉस जीता, ${m[2]==='bat'?'बल्लेबाज़ी':'गेंदबाज़ी'} चुनी`],
 [/^(.+?) won the toss$/,m=>`${m[1]} ने टॉस जीता`],
 [/^Target (\d+)$/,m=>`लक्ष्य ${m[1]}`],
 [/^(.+) won by (\d+) runs?$/,(m)=>`${m[1]} ${m[2]} रन से जीता`],
 [/^(.+) won by (\d+) wickets?$/,(m)=>`${m[1]} ${m[2]} विकेट से जीता`],
 [/^Starts in (.+)$/,(m,t)=>`शुरू होने में ${t(m[1])}`],
];
import {HI2,PAT2} from './i18n-hi2.js';
import {PAT3,HI3} from './i18n-dt.js';
for(const k in HI2)if(!Object.hasOwn(HI,k))HI[k]=HI2[k];
PAT.push(...PAT2);
PAT.push(...PAT3);
for(const k in HI3)if(!Object.hasOwn(HI,k))HI[k]=HI3[k];
/* Translate one string (keeps leading/trailing whitespace). Returns the input unchanged when there is no entry. */
export function tr(text,lang=getLang()){
 if(lang!=='hi'||!text)return text;
 const core=text.trim();if(!core)return text;
 const lead=text.slice(0,text.indexOf(core)),trail=text.slice(text.indexOf(core)+core.length);
 if(Object.hasOwn(HI,core))return lead+HI[core]+trail;
 for(const [re,f] of PAT){const m=core.match(re);if(m)return lead+f(m,t=>tr(t,lang))+trail}
 return text;
}
const SKIP=new Set(['SCRIPT','STYLE','TEXTAREA','INPUT','CODE','PRE']);
export function applyHindi(root){
 if(!root||getLang()!=='hi')return;
 const doc=root.ownerDocument||root;
 /* .av = initials in an avatar: S R is a person there, not "strike rate" */
 const w=doc.createTreeWalker(root,4/*SHOW_TEXT*/,{acceptNode:n=>n.parentElement&&!SKIP.has(n.parentElement.tagName)&&!n.parentElement.classList?.contains('av')?1:2});
 const nodes=[];for(let n=w.nextNode();n;n=w.nextNode())nodes.push(n);
 for(const n of nodes){const t=tr(n.nodeValue);if(t!==n.nodeValue)n.nodeValue=t}
 const els=root.nodeType===1?[root,...root.querySelectorAll('[aria-label],[placeholder],[title]')]:[...root.querySelectorAll('[aria-label],[placeholder],[title]')];
 for(const el of els)for(const a of['aria-label','placeholder','title']){const v=el.getAttribute?.(a);if(v){const t=tr(v);if(t!==v)el.setAttribute(a,t)}}
}
let obs=null;
export function initI18n(doc=document){
 const hi=getLang()==='hi';
 doc.documentElement.lang=hi?'hi':'en-IN';
 doc.querySelectorAll('[data-act=langtoggle]').forEach(b=>{b.textContent=hi?'EN':'हिं';b.setAttribute('aria-label',hi?'Switch to English':'हिंदी में देखें')});
 if(!hi||obs)return;
 applyHindi(doc.body);
 obs=new MutationObserver(list=>{for(const r of list){for(const n of r.addedNodes){if(n.nodeType===1)applyHindi(n);else if(n.nodeType===3&&n.parentElement)applyHindi(n.parentElement)}
  if(r.type==='characterData'&&r.target.parentElement)applyHindi(r.target.parentElement)}});
 obs.observe(doc.body,{childList:true,subtree:true,characterData:true});
}
