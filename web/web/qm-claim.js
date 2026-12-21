/* qm-claim.js — Open Scorer queue: what button to show for a row of phccl_list_open_matches, and trust-tier copy. Pure. */

export const TIERS={
 probation:{label:'Probation',tone:'warn',blurb:'Your claims go to a Coordinator for approval.'},
 trusted:{label:'Trusted',tone:'acc',blurb:'You can claim matches instantly.'},
 senior:{label:'Senior',tone:'acc',blurb:'You can claim any match, including knockouts.'}};

/* row = one row of phccl_list_open_matches(). Returns what the card shows. */
export function claimCta(row){
 if(!row)return {kind:'none',label:'',why:''};
 if(row.requested_by_me)return {kind:'waiting',label:'Requested',why:'Waiting for a Coordinator to approve'};
 if(row.blocked)return {kind:'blocked',label:'Unavailable',why:row.blocked};
 if(row.instant_ok)return {kind:'claim',label:'Claim match',why:''};
 return {kind:'request',label:'Request match',why:TIERS[row.tier]?.blurb||''};
}

/* "Needs a scorer" first, then by start time (no time last) */
export function sortQueue(rows){
 return [...(rows||[])].sort((a,b)=>{
  const ta=a.scheduled_at?new Date(a.scheduled_at).getTime():Infinity,tb=b.scheduled_at?new Date(b.scheduled_at).getTime():Infinity;
  return ta-tb;});
}

/* Progress to the next tier for the "My scorer record" line. */
export function nextTier(trust,settings={}){
 const t=trust?.tier||'probation',done=Number(trust?.completed)||0;
 const tm=Number(settings.trust_trusted_min)||3,sm=Number(settings.trust_senior_min)||15;
 if(Number(trust?.abandoned)>0)return {goal:'',text:'A match handed over mid-play resets your tier until an Admin reviews it.'};
 if(t==='probation')return {goal:'trusted',text:`${Math.max(0,tm-done)} more finished match${tm-done===1?'':'es'} to become Trusted`};
 if(t==='trusted')return {goal:'senior',text:`${Math.max(0,sm-done)} more finished matches, then an Admin can make you Senior`};
 return {goal:'',text:'Top tier'};
}

/* The scorer card on a match: who is primary / backup and how to describe them. */
export function officials(row){
 const out=[];
 if(row.scorer_email)out.push({role:'Scorer',who:shortName(row.scorer_email)});
 else out.push({role:'Scorer',who:'',open:true});
 if(row.backup_email||row.other_scorer_email)out.push({role:'Backup',who:shortName(row.backup_email||row.other_scorer_email)});
 return out;
}
export const shortName=e=>String(e||'').split('@')[0];
