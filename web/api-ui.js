/* Score API sheet: where it is, how to try it, how to copy an address. Loaded on demand. The API itself is api/v1.js; the full guide is docs/API.md. */
import {esc,icon} from './util.js';
import {openSheet} from './sheets.js';
export const ENDPOINTS=[['/matches','All matches','Newest first, with the score'],['/matches?status=live','Live matches','Only matches being played now'],['/schedule','Schedule','Matches still to come'],
 ['/tournaments','Tournaments','Names, teams and match counts'],['/players','Player totals','Season batting and bowling'],['/openapi.json','Technical description','For developers (OpenAPI)']];
export function openApi({notice}){
 const base=new URL('/api/v1',location.origin).href;
 const s=openSheet('Score API',`<p class="muted">Another website, app or score display can read your published scores from here. It is read-only and needs no key. Only matches that went live appear.</p>
  <label for="apiBase">Address</label><div class="row api-base"><input id="apiBase" readonly value="${esc(base)}"><button type="button" class="btn" data-copy>${icon('link')}Copy</button></div>
  <p class="muted">Tap one to see what it returns.</p>
  <div class="picklist">${ENDPOINTS.map(([p,l,d])=>`<a class="pick" href="${esc(base+p)}" target="_blank" rel="noopener">${icon('globe')}<span><b>${l}</b><small>${d}</small></span>${icon('next','chev')}</a>`).join('')}</div>
  <p class="mini mt">Limit: 60 requests a minute from one address.</p>`);
 s.body.querySelector('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(base);notice('Link copied','ok')}catch{s.body.querySelector('#apiBase').select();notice('Select the link and copy it','bad')}};
}
