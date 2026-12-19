/* accent.js — the user's theme colour. Stored on this device only (like dark/light); default is Champagne Gold.
   The colours themselves live in accent.css (html[data-accent=…]); gold is the built-in default and sets no attribute.
   theme-boot.js applies the saved choice before first paint; this module changes it live. */
export const ACCENTS=[
 {id:'gold',label:'Champagne Gold',a:'#ecd292',b:'#c49d4a'},
 {id:'royal',label:'Royal Blue',a:'#82a9fc',b:'#6089e1'},
 {id:'emerald',label:'Emerald',a:'#6ae1ad',b:'#39a275'},
 {id:'crimson',label:'Crimson',a:'#fa93a4',b:'#dd5a70'},
 {id:'lime',label:'Classic Lime',a:'#d2f66f',b:'#9fc82d'}
];
export const ACCENT_KEY='phccl-accent';
export const getAccent=()=>{try{const v=localStorage.getItem(ACCENT_KEY);return ACCENTS.some(a=>a.id===v)?v:'gold'}catch{return'gold'}};
export function applyAccent(){const a=getAccent(),r=document.documentElement;if(a==='gold')delete r.dataset.accent;else r.dataset.accent=a}
export function setAccent(id){if(!ACCENTS.some(a=>a.id===id))return;try{if(id==='gold')localStorage.removeItem(ACCENT_KEY);else localStorage.setItem(ACCENT_KEY,id)}catch{}applyAccent()}
/* Current value of one colour slot (default = the main dark-surface shade), for canvas / share-card / SVG drawing that cannot use var().
   Falls back to the built-in gold when no accent is chosen. slotRgb gives "r,g,b" for rgba(). */
const cs=n=>{try{return getComputedStyle(document.documentElement).getPropertyValue(n).trim()}catch{return''}};
export const slot=(hex='d9b76a')=>cs('--g-'+hex)||'#'+hex;
export const slotRgb=(rgb='217,183,106')=>cs('--g-rgb-'+rgb.replace(/,/g,'-'))||rgb;
