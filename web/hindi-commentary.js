/* Hindi commentary generator (template based, pure functions, no DOM).
   Two entry points:
   - ballCommentary / fullCommentary: scorer-side, from a full engine event.
   - snapLineHi: viewer-side, from a published snapshot commentary item { ball, text, ev }.
     Only auto-generated lines are translated; a line the scorer typed by hand (ev.cu) is shown exactly as typed. */

const NUM = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ', 'दस'];
/* 0-10 as Hindi words, anything larger stays as digits (what Hindi commentators say on air too). */
export const toHindi = n => (Number.isInteger(n) && n >= 0 && n <= 10 ? NUM[n] : String(n));

const clean = (v, d = '') => (typeof v === 'string' && v.trim() ? v.trim() : d);

/* Wicket lines: [headline(batter), follow-up(bowler, fielder)] */
const WICKET = {
  bowled: (b, w) => [`आउट! ${b} बोल्ड!`, `${w} ने स्टंप उखाड़ दिए!`],
  caught: (b, w, f) => [`कैच! ${b} आउट!`, f ? `${f} ने शानदार कैच लपका!` : `${w} को मिला विकेट!`],
  lbw: b => [`एलबीडब्ल्यू! ${b} आउट!`, 'अंपायर ने उंगली उठा दी!'],
  stumped: b => [`स्टंप! ${b} बाहर!`, 'विकेटकीपर ने बिजली की गति से गिल्लियाँ बिखेर दीं!'],
  run_out: (b, w, f) => [`रन आउट! ${b} आउट!`, f ? `${f} की शानदार फ़ील्डिंग!` : 'शानदार फ़ील्डिंग!'],
  hit_wicket: b => [`हिट विकेट! ${b} अपने ही स्टंप पर जा लगे!`],
  retired_out: b => [`${b} रिटायर्ड आउट!`],
  obstructing: b => [`${b} आउट! क्षेत्ररक्षण में बाधा!`],
  handled_ball: b => [`${b} आउट! गेंद को हाथ लगाया!`],
  hit_twice: b => [`${b} आउट! गेंद को दो बार मारा!`],
  timed_out: b => [`${b} टाइम्ड आउट!`],
};

/* event: { bat, wide, noBall, bye, legBye, overthrow, wicket:{kind,playerId,fielderId} }
   players: { striker, bowler, out, fielder } names, or ids mapped to names (players[wicket.playerId]). */
export function ballCommentary(event = {}, players = {}) {
  const { bat = 0, wide = 0, noBall = 0, bye = 0, legBye = 0, wicket, overthrow = 0 } = event;
  const striker = clean(players.striker, 'बल्लेबाज़');
  const bowler = clean(players.bowler, 'गेंदबाज़');
  const parts = [];
  if (wide > 0) parts.push(wide > 1 ? `वाइड बॉल! ${toHindi(wide)} रन!` : 'वाइड बॉल!');
  if (noBall > 0) parts.push('नो बॉल!');   /* any runs off the bat are spoken once, by the generic runs line below */

  if (wicket) {
    const out = clean(players.out) || clean(players[wicket.playerId]) || striker;
    const fld = clean(players.fielder) || clean(players[wicket.fielderId]);
    const make = WICKET[wicket.kind];
    parts.push(...(make ? make(out, bowler, fld) : [`${out} आउट!`]));
    return parts.join(' ');
  }

  /* 4 / 6 hit off the bat (an overthrow boundary is not a shot, so it is described as runs below) */
  if (bat === 6 && !overthrow) { parts.push('छक्का! 🎯', `${striker} ने गेंद को मैदान के बाहर भेज दिया!`); return parts.join(' '); }
  if (bat === 4 && !overthrow) { parts.push('चौका! 🏏', `${striker} ने सुंदर शॉट खेला!`); return parts.join(' '); }

  const ran = bat + bye + legBye;
  if (ran > 0) {
    parts.push(`${toHindi(ran)} रन`);
    if (bye > 0) parts.push('(बाई)');
    if (legBye > 0) parts.push('(लेग बाई)');
    if (overthrow > 0) parts.push('(ओवरथ्रो)');
  } else if (!wide && !noBall) {
    parts.push('डॉट बॉल');
  }
  return parts.join(' ');
}

/* Published snapshot item -> Hindi line, or '' when the original text must be kept
   (nothing to translate, or the scorer typed the comment themselves). */
export function snapLineHi(c) {
  const ev = c?.ev;
  if (!ev || ev.cu) return '';
  return ballCommentary(
    { bat: ev.b || 0, wide: ev.wd || 0, noBall: ev.nb || 0, bye: ev.by || 0, legBye: ev.lb || 0, overthrow: ev.ot || 0, wicket: ev.k ? { kind: ev.k } : null },
    { striker: ev.s, bowler: ev.bw, out: ev.p, fielder: ev.f },
  );
}

export function overSummary(overNum, runs, wickets) {
  let text = `${toHindi(overNum)} ओवर पूरा: ${toHindi(runs)} रन`;
  if (wickets > 0) text += `, ${toHindi(wickets)} विकेट`;
  return text;
}

export function inningsSummary(teamName, runs, wickets, overs, maxWickets = 10) {
  const allOut = wickets >= maxWickets;
  return `${teamName}: ${runs}/${wickets}${allOut ? ' (ऑल आउट)' : ''} (${overs} ओवर)`;
}

/* "X won by N runs|wickets" / "tied"; `winner` overrides the name found in the text */
export function matchResult(result = '', winner = '') {
  const m = /^(.+?) won by (\d+) (run|wicket)s?/i.exec(result);
  if (m) {
    const who = clean(winner, m[1]), n = toHindi(parseInt(m[2], 10));
    return `${who} ने ${n} ${/run/i.test(m[3]) ? 'रन' : 'विकेट'} से जीत हासिल की! 🏆`;
  }
  if (/tied/i.test(result)) return 'मैच टाई हो गया! 🤝';
  return result;
}

export function chaseCommentary(need, ballsLeft, wicketsLeft) {
  if (need <= 0) return 'जीत! शानदार प्रदर्शन! 🎉';
  if (ballsLeft === 0) return `हार! ${toHindi(need)} रन से चूक गए 😔`;
  if (wicketsLeft === 0) return `ऑल आउट! ${toHindi(need)} रन से हार 😔`;
  const rate = ((need * 6) / ballsLeft).toFixed(1);
  let text = `${toHindi(need)} रन चाहिए ${toHindi(ballsLeft)} गेंदों में (आवश्यक रन रेट: ${rate})`;
  if (wicketsLeft <= 2) text += ` - ${toHindi(wicketsLeft)} विकेट बाकी!`;
  return text;
}

export function milestoneCommentary(type, player, value) {
  switch (type) {
    case 'fifty': return `पचास! ${player} ने शानदार अर्धशतक बनाया! 👏`;
    case 'century': return `शतक! ${player} ने शानदार शतक पूरा किया! 💯🎉`;
    case '5wickets': return `पाँच विकेट! ${player} ने शानदार गेंदबाज़ी की! 🎳`;
    case '10wickets': return `दस विकेट! ${player} ने ऐतिहासिक उपलब्धि हासिल की! 🌟`;
    case 'hatTrick': return `हैट्रिक! ${player} ने लगातार तीन विकेट लिए! 🎩✨`;
    default: return `${player} - ${value}`;
  }
}

export function powerplayCommentary(phase) {
  switch (phase) {
    case 'start': return 'पावरप्ले शुरू! फ़ील्डिंग प्रतिबंध लागू 🚀';
    case 'end': return 'पावरप्ले खत्म! अब फ़ील्डर बाहर जा सकते हैं';
    case 'middle': return 'मिडिल ओवर्स चल रहे हैं - रन बनाने का समय';
    case 'death': return 'डेथ ओवर्स शुरू! अब धमाल मचेगा! 💥';
    default: return '';
  }
}

export function momentumCommentary(momentum) {
  if (momentum > 0.1) return 'बल्लेबाज़ों का दबदबा! रन तेज़ी से आ रहे हैं! ⚡';
  if (momentum < -0.1) return 'गेंदबाज़ों का दबदबा! विकेट गिर रहे हैं! 🎯';
  return 'कांटे की टक्कर! दोनों टीमें बराबरी पर 🤝';
}

export function delayCommentary(reason) {
  switch (reason) {
    case 'rain': return 'बारिश के कारण खेल रुका हुआ है ☔';
    case 'bad_light': return 'खराब रोशनी के कारण खेल रुका ⚡';
    case 'injury': return 'चोट के कारण खेल में देरी 🏥';
    default: return 'खेल में देरी हो रही है';
  }
}

export function fullCommentary(event, context = {}) {
  const { players = {}, situation = {}, milestone = null, phase = null, momentum = 0 } = context;
  const parts = [];
  if (phase) parts.push(powerplayCommentary(phase));
  parts.push(ballCommentary(event, players));
  if (situation.chasing && situation.need !== undefined) parts.push(chaseCommentary(situation.need, situation.ballsLeft, situation.wicketsLeft));
  if (milestone) parts.push(milestoneCommentary(milestone.type, milestone.player, milestone.value));
  if (Math.abs(momentum) > 0.05) parts.push(momentumCommentary(momentum));
  return parts.filter(Boolean).join(' • ');
}

/* Phrase banks. Selection is deterministic (pass any number, e.g. the ball count) so output is testable and a refresh never reshuffles it. */
export const PHRASES = {
  goodShot: ['शानदार शॉट!', 'कमाल का स्ट्रोक!', 'बेहतरीन बल्लेबाज़ी!', 'वाह क्या खेला!'],
  goodBowling: ['शानदार गेंदबाज़ी!', 'खतरनाक डिलीवरी!', 'परफ़ेक्ट लाइन एंड लेंथ!', 'गेंदबाज़ का दबदबा!'],
  excitement: ['वाह!', 'कमाल!', 'अद्भुत!', 'लाजवाब!', 'धमाल!', 'धांसू!'],
  tension: ['दिल की धड़कन बढ़ गई!', 'रोमांचक मुकाबला!', 'नर्व-रैकिंग फ़िनिश!', 'आखिरी ओवर का रोमांच!'],
};
export function phraseFor(category, seed = 0) {
  const list = PHRASES[category] || [];
  return list.length ? list[Math.abs(Math.trunc(+seed || 0)) % list.length] : '';
}
