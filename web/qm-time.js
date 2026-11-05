/* qm-time.js — countdowns and short dates for Qwick Match cards. Pure: pass `now` in tests. */
const pad=n=>String(n).padStart(2,'0');

/* "Starts in 42 min" / "Starts in 2 h 10 min" / "Starts tomorrow 4:00 pm" / "Started 5 min ago".
   urgent = within 10 minutes (the card then redraws every second). */
export function countdown(target,now=Date.now()){
 if(!target)return {text:'',ms:null,urgent:false,started:false,secs:false};
 const t=new Date(target).getTime();if(!Number.isFinite(t))return {text:'',ms:null,urgent:false,started:false,secs:false};
 const ms=t-now,abs=Math.abs(ms),min=Math.floor(abs/6e4),h=Math.floor(min/60),d=Math.floor(h/24);
 if(ms<=0){
  const t2=min<1?'Starting now':min<60?`Started ${min} min ago`:h<24?`Started ${h} h ago`:`Started ${d} d ago`;
  return {text:t2,ms,urgent:false,started:true,secs:false};
 }
 let text;
 if(ms<6e4*10){const s=Math.floor(abs/1000);text=`Starts in ${Math.floor(s/60)}:${pad(s%60)}`}
 else if(min<60)text=`Starts in ${min} min`;
 else if(h<24)text=`Starts in ${h} h${min%60?` ${min%60} min`:''}`;
 else text=`Starts ${shortWhen(target,now)}`;
 return {text,ms,urgent:ms<6e4*10,started:false,secs:ms<6e4*10};
}

/* "Today 4:00 pm", "Tomorrow 9:30 am", "Sat 4:00 pm", "12 Nov 4:00 pm" */
export function shortWhen(iso,now=Date.now()){
 const d=new Date(iso);if(isNaN(d))return '';
 const n=new Date(now),sod=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();
 const diff=Math.round((sod(d)-sod(n))/864e5);
 const time=d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',hour12:true}).replace(' am',' am').replace(' pm',' pm');
 const day=diff===0?'Today':diff===1?'Tomorrow':diff>1&&diff<7?d.toLocaleDateString('en-IN',{weekday:'short'}):d.toLocaleDateString('en-IN',{day:'numeric',month:'short'});
 return `${day} ${time}`;
}

/* mm:ss for a coin-flip / election deadline */
export function clock(ms){const s=Math.max(0,Math.floor(ms/1000));return `${pad(Math.floor(s/60))}:${pad(s%60)}`}

/* value for <input type=datetime-local> from a Date / iso, in local time */
export function toLocalInput(v){
 const d=v instanceof Date?v:new Date(v);if(isNaN(d))return '';
 return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/* quick-start presets for the wizard: Now, Today 6 pm, Tomorrow 9 am. Returns Date objects (or null for Now). */
export function startPresets(now=new Date()){
 const at=(addDays,h)=>{const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+addDays,h,0,0,0);return d};
 const evening=at(0,18);
 return [{id:'now',label:'Now',at:null},
  ...(evening.getTime()>now.getTime()+6e5?[{id:'today6',label:'Today 6 pm',at:evening}]:[]),
  {id:'tomorrow9',label:'Tomorrow 9 am',at:at(1,9)},{id:'custom',label:'Pick a time',at:undefined}];
}
