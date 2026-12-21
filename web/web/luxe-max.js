/* luxe-max.js — performance tier (data-fx=lite|full). Presentation only; no data, nothing inline (CSP-safe).
   Tier: 'lite' on reduced-motion, data-saver, <=2 GB RAM or <=2 cores (override: localStorage 'phccl-fx' = 'lite' | 'full'). */
const mq=q=>matchMedia(q).matches;
let pref=null;try{pref=localStorage.getItem('phccl-fx')}catch{}
const weak=(navigator.deviceMemory&&navigator.deviceMemory<=2)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=2)||navigator.connection?.saveData;
const lite=pref==='lite'||(pref!=='full'||mq('(prefers-reduced-motion: reduce)')||weak);   // calm by default; localStorage phccl-fx='full' opts back in
document.documentElement.dataset.fx=lite?'lite':'full';

