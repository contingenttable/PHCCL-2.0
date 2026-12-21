/* Hindi for the date / time / "x ago" / countdown strings the viewer prints (formats come from dt.js, viewer.ago and viewer.countdownData).
   Same shape as PAT2 in i18n-hi2.js: [regex, (match, tr) => hindi]. Loaded together with the other Hindi tables, so English visitors never download it. */
import {MON,WDAY} from './dt.js';
import {MON_HI,WDAY_HI,clockHi} from './dt-hi.js';

const MONS=MON.join('|'),WK=WDAY.join('|');
const TIME='(1[0-2]|0?[1-9]):([0-5]\\d) ([ap]m)';   // 12-hour clock only: \"25:00 pm\" or \"4:75 am\" are not times
const clock=(h,mi,ap)=>{const h12=+h%12;return clockHi(h12+(ap==='pm'?12:0),+mi)};
const dayHi=(d,mon,y)=>`${+d} ${MON_HI[MON.indexOf(mon)]}${y?' '+y:''}`;
const wordHi=w=>w==='Today'?'आज':w==='Tomorrow'?'कल':w==='Yesterday'?'बीता कल':WDAY_HI[WDAY.indexOf(w)]||w;
const UNIT={s:'सेकंड',m:'मिनट',h:'घंटे',d:'दिन'};
const dur=t=>t.replace(/(\d+)([smhd])\b/g,(_,n,u)=>`${n} ${UNIT[u]}`);

/* Exact phrases for the spectator buttons, sheets and toasts added with reminders / calendar / share / export. */
export const HI3={
 'Add to calendar':'कैलेंडर में जोड़ें','Calendar file downloaded':'कैलेंडर फ़ाइल डाउनलोड हो गई','No match time set yet':'मैच का समय अभी तय नहीं',
 'Remind me':'याद दिलाएँ','Reminder on':'रिमाइंडर चालू','Remove reminder':'रिमाइंडर हटाएँ','Remind me before the match':'मैच से पहले याद दिलाएँ',
 'Reminder removed':'रिमाइंडर हटा दिया','This match has already started or has no start time':'यह मैच शुरू हो चुका है या इसका समय तय नहीं है',
 'Reminder set — keep this page open. Allow notifications to get a pop-up alert':'रिमाइंडर लग गया — यह पेज खुला रखें। पॉप-अप अलर्ट के लिए नोटिफ़िकेशन की अनुमति दें',
 'Share a reminder on WhatsApp':'WhatsApp पर रिमाइंडर भेजें','Nothing to share yet':'अभी साझा करने के लिए कुछ नहीं',
 'Could not open WhatsApp — allow pop-ups for this site':'WhatsApp नहीं खुला — इस साइट के लिए पॉप-अप की अनुमति दें',
 'Share match':'मैच साझा करें','Copy link':'लिंक कॉपी करें','Export match':'मैच एक्सपोर्ट करें','Scorecard (CSV)':'स्कोरकार्ड (CSV)',
 'Print / save as PDF':'प्रिंट / PDF सेव करें','Allow pop-ups to print or save as PDF':'प्रिंट या PDF के लिए पॉप-अप की अनुमति दें',
};

export const PAT3=[
 [/^Reminder set — we will alert you (\d+) minutes before the start$/,m=>`रिमाइंडर लग गया — शुरू होने से ${m[1]} मिनट पहले बताएँगे`],
 [/^Following (.+)$/,m=>`${m[1]} को फ़ॉलो कर रहे हैं`],
 [/^Unfollowed (.+)$/,m=>`${m[1]} को अनफ़ॉलो किया`],
 [new RegExp(`^${TIME}$`),m=>clock(m[1],m[2],m[3])],                                                           // 4:30 pm
 [new RegExp(`^(\\d{1,2}) (${MONS})(?: (\\d{4}))?$`),m=>dayHi(m[1],m[2],m[3])],                                // 19 Nov  /  19 Nov 2026
 [new RegExp(`^(Today|Tomorrow|Yesterday|${WK}) · ${TIME}$`),m=>`${wordHi(m[1])} ${clock(m[2],m[3],m[4])}`],  // Today · 4:30 pm
 [new RegExp(`^(\\d{1,2}) (${MONS})(?: (\\d{4}))? · ${TIME}$`),m=>`${dayHi(m[1],m[2],m[3])} · ${clock(m[4],m[5],m[6])}`], // 19 Nov 2026 · 4:30 pm
 [new RegExp(`^${TIME} · (\\d{1,2}) (${MONS})$`),m=>`${clock(m[1],m[2],m[3])} · ${dayHi(m[4],m[5])}`],         // 4:30 pm · 19 Nov
 [new RegExp(`^(${WK})$`),m=>WDAY_HI[WDAY.indexOf(m[1])]],                                                    // Sat
 [/^Yesterday$/,()=>'बीता कल'],
 [/^just now$/i,()=>'अभी-अभी'],
 [/^(\d+)([smhd]) ago$/,m=>`${m[1]} ${UNIT[m[2]]} पहले`],                                                    // 5m ago
 [/^Updated (.+)$/,(m,t)=>`अपडेट: ${t(m[1])}`],                                                              // Updated 5m ago
 [/^(\d+)m (\d{2})s$/,m=>`${m[1]} मिनट ${m[2]} सेकंड`],                                                       // countdown 5m 09s
 [/^(\d+)h (\d{2})m$/,m=>`${m[1]} घंटे ${m[2]} मिनट`],                                                        // countdown 2h 05m
 [/^(\d+)s$/,m=>`${m[1]} सेकंड`],
 [/^(\d+) days?$/,m=>`${m[1]} दिन`],
 [/^(\d+[smhd](?: \d+[smhd])*)$/,m=>dur(m[1])],                                                              // bare duration "2h 5m"
];
