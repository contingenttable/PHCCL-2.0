/* settings-ui.js — building blocks for the premium Settings page (cards with icon tiles, action tiles, theme previews, tabs).
   Pure string builders; all behaviour stays on the existing data-act handlers. Styles: end of luxe.css (.set-*, .act-*, .theme-*). */
import {esc,icon} from './util.js';

export const setCard=({ic,title,desc='',badge='',tone='',cls='',body=''})=>
 `<section class="card set-card${tone?' tone-'+tone:''}${cls?' '+cls:''}"><header class="set-card-h"><span class="set-ic" aria-hidden="true">${icon(ic)}</span><div class="set-card-t"><h3>${badge}${title}</h3>${desc?`<p class="muted">${desc}</p>`:''}</div></header>${body}</section>`;

/* one tappable action: icon tile · label · one-line hint · chevron (or a count badge) */
export const actionTile=({act,ic,label,desc='',primary=false,danger=false,badge=0})=>
 `<button type="button" class="act-tile${primary?' primary':''}${danger?' danger':''}" data-act="${act}"><span class="act-ic" aria-hidden="true">${icon(ic)}</span><span class="act-t"><b>${label}</b>${desc?`<small>${desc}</small>`:''}</span>${badge?`<em class="act-badge" aria-label="${badge} pending">${badge}</em>`:icon('next','act-chev')}</button>`;

/* Restore is a file picker, so it is a <label> that looks like a tile */
export const fileTile=({id,ic,label,desc=''})=>
 `<label class="act-tile filebtn"><span class="act-ic" aria-hidden="true">${icon(ic)}</span><span class="act-t"><b>${label}</b>${desc?`<small>${desc}</small>`:''}</span>${icon('next','act-chev')}<input type="file" id="${id}" accept="application/json" hidden></label>`;

export const themeTile=(v,label,cur)=>
 `<button type="button" class="theme-tile${cur===v?' on':''}" data-act="theme" data-v="${v}" aria-pressed="${cur===v}"><span class="theme-prev tp-${v}" aria-hidden="true"><i></i><i></i><i></i></span><b>${label}</b></button>`;

/* one theme-colour swatch: gradient chip + label; the selected one gets the standard .theme-tile.on ring */
export const accentTile=(a,cur)=>
 `<button type="button" class="theme-tile accent-tile${cur===a.id?' on':''}" data-act="accent" data-v="${esc(a.id)}" aria-pressed="${cur===a.id}"><span class="accent-chip" style="--sw-a:${a.a};--sw-b:${a.b}" aria-hidden="true">${cur===a.id?icon('check'):''}</span><b>${esc(a.label)}</b></button>`;

const TAB_IC={general:'sliders',people:'users',system:'shield'};
export const setTabs=(items,active,badges={})=>
 `<div class="set-tabs" role="tablist" aria-label="Settings sections">${items.map(([k,l])=>`<button type="button" role="tab" aria-selected="${k===active}" class="set-tab${k===active?' on':''}" data-act="settab" data-v="${esc(k)}">${icon(TAB_IC[k]||'sliders')}<span>${esc(l)}</span>${badges[k]?`<em class="act-badge sm">${badges[k]}</em>`:''}</button>`).join('')}</div>`;

export const kpi=(n,label)=>`<div class="set-kpi"><b>${esc(n)}</b><small>${esc(label)}</small></div>`;
