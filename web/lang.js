/* Language choice + hooks, kept tiny on purpose: the English viewer imports this instead of i18n.js,
   so the Hindi phrase tables (i18n-hi2.js, ~48 KB) are only downloaded when a visitor actually picks Hindi. */
export const KEY='phccl-lang';
export const getLang=()=>{try{return localStorage.getItem(KEY)==='hi'?'hi':'en'}catch{return'en'}};
export const setLang=l=>{try{localStorage.setItem(KEY,l==='hi'?'hi':'en')}catch{}};
/* Optional Hindi renderers, registered by whoever loaded them (see viewer-app.js / app.js).
   commentary(item) -> Hindi line for a snapshot commentary item, or '' to keep the original text. */
export const HOOKS={commentary:null};
