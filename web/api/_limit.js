/* A small token bucket per caller. It lives in the memory of one server instance, so the true limit is "per instance"; answers served from the CDN cache
   never reach it. It protects the free plan from a runaway script. It is not a defence against a distributed attack. */
export function limiter({perMinute=60,burst=30,max=5000}={}){
 const m=new Map();
 return (who,now=Date.now())=>{
  let b=m.get(who);if(!b){if(m.size>=max)m.delete(m.keys().next().value);b={n:burst,at:now}}
  b.n=Math.min(burst,b.n+(now-b.at)/60000*perMinute);b.at=now;const ok=b.n>=1;if(ok)b.n--;m.delete(who);m.set(who,b);
  return {ok,limit:perMinute,remaining:Math.floor(b.n),retry:ok?0:Math.ceil((1-b.n)*60/perMinute)};
 };
}
