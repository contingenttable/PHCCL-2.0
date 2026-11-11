/* Hindi Commentary Generator - Template-based
   Generates Hindi commentary for cricket events */

// Hindi number words
const HINDI_NUMBERS = {
  0: 'शून्य', 1: 'एक', 2: 'दो', 3: 'तीन', 4: 'चार', 5: 'पांच',
  6: 'छक्का', 7: 'सात', 8: 'आठ', 9: 'नौ', 10: 'दस'
};

// Convert number to Hindi
function toHindi(n) {
  if (n in HINDI_NUMBERS) return HINDI_NUMBERS[n];
  return n.toString(); // Fallback to number
}

// Get player name with respect
function playerName(name, gender = 'male') {
  if (!name) return 'खिलाड़ी';
  // Add suffix based on context
  return name;
}

// Ball commentary
export function ballCommentary(event, players = {}) {
  const {bat = 0, wide = 0, noBall = 0, bye = 0, legBye = 0, wicket, overthrow = 0} = event;
  const striker = playerName(players.striker);
  const bowler = playerName(players.bowler);
  
  let parts = [];
  
  // Wicket
  if (wicket) {
    const batsman = playerName(players[wicket.playerId]);
    
    switch (wicket.kind) {
      case 'bowled':
        parts.push(`आउट! ${batsman} बोल्ड!`);
        parts.push(`${bowler} ने स्टंप उखाड़ दिए!`);
        break;
      case 'caught':
        const fielder = playerName(players[wicket.fielderId]);
        parts.push(`कैच! ${batsman} आउट!`);
        parts.push(`${fielder} ने शानदार कैच लिया!`);
        break;
      case 'lbw':
        parts.push(`एलबीडब्ल्यू! ${batsman} आउट!`);
        parts.push(`अंपायर ने उंगली उठा दी!`);
        break;
      case 'stumped':
        parts.push(`स्टंप! ${batsman} बाहर!`);
        parts.push(`विकेटकीपर ने बिजली की गति से स्टंप उखाड़े!`);
        break;
      case 'run_out':
        parts.push(`रन आउट! ${batsman} आउट!`);
        parts.push(`शानदार फील्डिंग!`);
        break;
      case 'hit_wicket':
        parts.push(`हिट विकेट! ${batsman} अपने ही विकेट पर चले गए!`);
        break;
      default:
        parts.push(`${batsman} आउट!`);
    }
    return parts.join(' ');
  }
  
  // Extras
  if (wide > 0) {
    parts.push(`वाइड बॉल!`);
    if (wide > 1) parts.push(`${toHindi(wide)} रन!`);
  }
  
  if (noBall > 0) {
    parts.push(`नो बॉल!`);
    if (bat > 0) parts.push(`${toHindi(bat)} रन के साथ!`);
  }
  
  // Boundaries
  if (bat === 6 && !overthrow) {
    parts.push(`छक्का! 🎯`);
    parts.push(`${striker} ने गेंद को पार्क से बाहर भेज दिया!`);
    return parts.join(' ');
  }
  
  if (bat === 4 && !overthrow) {
    parts.push(`चौका! 🏏`);
    parts.push(`${striker} ने सुंदर शॉट खेला!`);
    return parts.join(' ');
  }
  
  // Regular runs
  if (bat > 0 || bye > 0 || legBye > 0) {
    const total = bat + bye + legBye;
    if (total === 0) {
      parts.push('डॉट बॉल');
    } else if (total === 1) {
      parts.push('एक रन');
    } else if (total === 2) {
      parts.push('दो रन');
    } else if (total === 3) {
      parts.push('तीन रन');
    } else {
      parts.push(`${toHindi(total)} रन`);
    }
    
    if (bye > 0) parts.push('(बाई)');
    if (legBye > 0) parts.push('(लेग बाई)');
    if (overthrow > 0) parts.push('(ओवरथ्रो)');
  } else {
    parts.push('डॉट बॉल');
  }
  
  return parts.join(' ');
}

// Over summary
export function overSummary(overNum, runs, wickets) {
  let text = `${toHindi(overNum)} ओवर पूरा: `;
  text += `${toHindi(runs)} रन`;
  if (wickets > 0) {
    text += `, ${toHindi(wickets)} विकेट`;
  }
  return text;
}

// Innings summary
export function inningsSummary(teamName, runs, wickets, overs) {
  const allOut = wickets >= 10;
  let text = `${teamName}: ${toHindi(runs)}/${toHindi(wickets)}`;
  if (allOut) {
    text += ' (ऑल आउट)';
  }
  text += ` (${overs} ओवर)`;
  return text;
}

// Match result
export function matchResult(result, team1, team2) {
  if (result.includes('won by')) {
    if (result.includes('wickets')) {
      const match = result.match(/won by (\d+) wicket/);
      if (match) {
        const wickets = match[1];
        return `${team1} ने ${toHindi(parseInt(wickets))} विकेट से जीत हासिल की! 🏆`;
      }
    }
    if (result.includes('runs')) {
      const match = result.match(/won by (\d+) run/);
      if (match) {
        const runs = match[1];
        return `${team1} ने ${toHindi(parseInt(runs))} रन से जीत हासिल की! 🏆`;
      }
    }
  }
  
  if (result.includes('tied')) {
    return `मैच टाई हो गया! 🤝`;
  }
  
  return result;
}

// Chase situation
export function chaseCommentary(need, ballsLeft, wicketsLeft) {
  let text = '';
  
  if (need <= 0) {
    text = `जीत! शानदार प्रदर्शन! 🎉`;
  } else if (ballsLeft === 0) {
    text = `हार! ${toHindi(need)} रन से चूक गए 😔`;
  } else if (wicketsLeft === 0) {
    text = `ऑल आउट! ${toHindi(need)} रन से हार 😔`;
  } else {
    const reqRate = ballsLeft > 0 ? ((need * 6) / ballsLeft).toFixed(1) : '∞';
    text = `${toHindi(need)} रन चाहिए ${toHindi(ballsLeft)} गेंदों में`;
    text += ` (आवश्यक रन रेट: ${reqRate})`;
    
    if (wicketsLeft <= 2) {
      text += ` - ${toHindi(wicketsLeft)} विकेट बाकी!`;
    }
  }
  
  return text;
}

// Milestone commentary
export function milestoneCommentary(type, player, value) {
  switch (type) {
    case 'fifty':
      return `पचास! ${player} ने शानदार अर्धशतक बनाया! 👏`;
    case 'century':
      return `शतक! ${player} ने शानदार शतक पूरा किया! 💯🎉`;
    case '5wickets':
      return `पांच विकेट! ${player} ने शानदार गेंदबाजी की! 🎳`;
    case '10wickets':
      return `दस विकेट! ${player} ने ऐतिहासिक उपलब्धि हासिल की! 🌟`;
    case 'hatTrick':
      return `हैट्रिक! ${player} ने लगातार तीन विकेट लिए! 🎩✨`;
    default:
      return `${player} - ${value}`;
  }
}

// Powerplay commentary
export function powerplayCommentary(phase) {
  switch (phase) {
    case 'start':
      return `पावरप्ले शुरू! फील्डिंग प्रतिबंध लागू 🚀`;
    case 'end':
      return `पावरप्ले खत्म! अब फील्डर बाहर जा सकते हैं`;
    case 'middle':
      return `मिडिल ओवर्स चल रहे हैं - रन बनाने का समय`;
    case 'death':
      return `डेथ ओवर्स शुरू! अब धमाल मचेगा! 💥`;
    default:
      return '';
  }
}

// Pressure/momentum commentary
export function momentumCommentary(momentum) {
  if (momentum > 0.1) {
    return `बल्लेबाजों का दबदबा! रन तेजी से आ रहे हैं! ⚡`;
  } else if (momentum < -0.1) {
    return `गेंदबाजों का दबदबा! विकेट गिर रहे हैं! 🎯`;
  } else {
    return `कांटे की टक्कर! दोनों टीमें बराबरी पर 🤝`;
  }
}

// Weather/delay commentary
export function delayCommentary(reason) {
  switch (reason) {
    case 'rain':
      return `बारिश के कारण खेल रुका हुआ है ☔`;
    case 'bad_light':
      return `खराब रोशनी के कारण खेल रुका ⚡`;
    case 'injury':
      return `चोट के कारण खेल में देरी 🏥`;
    default:
      return `खेल में देरी हो रही है`;
  }
}

// Generate full commentary for an event
export function fullCommentary(event, context = {}) {
  const {
    players = {},
    situation = {},
    milestone = null,
    phase = null,
    momentum = 0
  } = context;
  
  const parts = [];
  
  // Phase change
  if (phase) {
    parts.push(powerplayCommentary(phase));
  }
  
  // Ball commentary
  parts.push(ballCommentary(event, players));
  
  // Chase situation
  if (situation.chasing && situation.need !== undefined) {
    parts.push(chaseCommentary(situation.need, situation.ballsLeft, situation.wicketsLeft));
  }
  
  // Milestone
  if (milestone) {
    parts.push(milestoneCommentary(milestone.type, milestone.player, milestone.value));
  }
  
  // Momentum
  if (Math.abs(momentum) > 0.05) {
    parts.push(momentumCommentary(momentum));
  }
  
  return parts.filter(Boolean).join(' • ');
}

// Contextual phrases for variety
export const PHRASES = {
  goodShot: [
    'शानदार शॉट!',
    'कमाल का स्ट्रोक!',
    'बेहतरीन बल्लेबाजी!',
    'वाह क्या खेला!'
  ],
  goodBowling: [
    'शानदार गेंदबाजी!',
    'खतरनाक डिलीवरी!',
    'परफेक्ट लाइन एंड लेंथ!',
    'गेंदबाज का दबदबा!'
  ],
  excitement: [
    'वाह!',
    'कमाल!',
    'अद्भुत!',
    'लाजवाब!',
    'धमाल!',
    'धांसू!'
  ],
  tension: [
    'दिल की धड़कन बढ़ गई!',
    'रोमांचक मुकाबला!',
    'नर्व-रैकिंग फिनिश!',
    'आखिरी ओवर का रोमांच!'
  ]
};

// Random phrase selector
export function randomPhrase(category) {
  const phrases = PHRASES[category] || [];
  if (!phrases.length) return '';
  return phrases[Math.floor(Math.random() * phrases.length)];
}
