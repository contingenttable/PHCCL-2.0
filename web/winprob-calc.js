/* Win probability calculator for live matches 
   Pure logic - no DOM/network dependencies
   Uses historical match data + current state to estimate win probability */

// Simple model based on current match state
export function winProbability(match, currentInnings, rules={}) {
  if (!match || !currentInnings) return { batting: 0.5, bowling: 0.5 };
  
  const { runs, wickets, balls, target } = currentInnings;
  const bp = rules.ballsPerOver || 6;
  const maxWickets = rules.maxWickets || 10;
  const totalBalls = match.overs * bp;
  const ballsRemaining = totalBalls - balls;
  
  // First innings - probability based on par score
  if (!target) {
    // At start of innings, it's 50-50
    if (balls === 0) return { batting: 0.5, bowling: 0.5 };
    
    const parScore = estimateParScore(match.overs);
    const currentProjection = (runs * totalBalls) / balls;
    const advantage = (currentProjection - parScore) / parScore;
    const prob = sigmoid(advantage * 3);
    return { batting: prob, bowling: 1 - prob };
  }
  
  // Second innings - chasing
  const runsNeeded = target - runs;
  const wicketsInHand = maxWickets - wickets;
  
  // Already won/lost
  if (runsNeeded <= 0) return { batting: 1, bowling: 0 };
  if (wicketsInHand === 0 || ballsRemaining <= 0) {
    return { batting: 0, bowling: 1 };
  }
  
  // At start of chase, estimate based on target difficulty
  if (balls === 0) {
    const parScore = estimateParScore(match.overs);
    if (target <= parScore * 0.8) return { batting: 0.7, bowling: 0.3 }; // Easy
    if (target <= parScore) return { batting: 0.6, bowling: 0.4 }; // Gettable
    if (target <= parScore * 1.2) return { batting: 0.4, bowling: 0.6 }; // Tough
    return { batting: 0.3, bowling: 0.7 }; // Very tough
  }
  
  // Calculate required run rate vs achievable run rate
  const requiredRate = (runsNeeded * bp) / ballsRemaining;
  const currentRate = (runs * bp) / balls;
  
  // Wickets factor - losing wickets hurts probability
  const wicketFactor = Math.pow(wicketsInHand / maxWickets, 1.2);
  
  // Rate comparison - how far ahead or behind
  const rateDiff = currentRate - requiredRate;
  const rateAdvantage = rateDiff / Math.max(requiredRate, 4);
  
  // Combined probability
  const advantage = rateAdvantage * 2.5 + (wicketFactor - 0.5) * 1.5;
  const prob = sigmoid(advantage * 2);
  
  return { batting: prob, bowling: 1 - prob };
}

// Estimate par score based on overs
function estimateParScore(overs) {
  // Typical scoring rates: 6-7 per over for T10, 7-8 for T20
  if (overs <= 10) return overs * 7;
  if (overs <= 20) return overs * 7.5;
  return overs * 6.5; // Longer format
}

// Sigmoid function to map advantage to probability
function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

// Calculate momentum - rate of change in win probability
export function momentum(probHistory = []) {
  if (probHistory.length < 2) return 0;
  const recent = probHistory.slice(-5); // Last 5 balls
  const first = recent[0];
  const last = recent[recent.length - 1];
  return (last - first) / recent.length; // Rate of change
}

// Format probability for display
export function formatProb(prob) {
  if (!Number.isFinite(prob)) return '50%';
  return Math.round(prob * 100) + '%';
}

// Get color for probability bar
export function probColor(prob, team) {
  // Return CSS-friendly color based on probability
  if (prob >= 0.8) return team === 'batting' ? '#22c55e' : '#ef4444'; // green/red
  if (prob >= 0.6) return team === 'batting' ? '#84cc16' : '#f97316'; // lime/orange
  return '#6b7280'; // gray - even match
}

// Phase detection for phase-wise stats
export function detectPhase(balls, totalBalls, powerplayOvers = 2, deathOvers = 2) {
  const bp = 6;
  const overs = balls / bp;
  const totalOvers = totalBalls / bp;
  
  if (overs < powerplayOvers) return 'powerplay';
  if (overs >= totalOvers - deathOvers) return 'death';
  return 'middle';
}

// Calculate phase-wise statistics
export function phaseStats(innings, rules = {}) {
  const bp = rules.ballsPerOver || 6;
  const totalBalls = (innings.revised?.overs ?? innings.overs) * bp;
  const powerplayBalls = (rules.powerplayOvers || 2) * bp;
  const deathStart = totalBalls - ((rules.deathOvers || 2) * bp);
  
  const phases = {
    powerplay: { runs: 0, wickets: 0, balls: 0, fours: 0, sixes: 0 },
    middle: { runs: 0, wickets: 0, balls: 0, fours: 0, sixes: 0 },
    death: { runs: 0, wickets: 0, balls: 0, fours: 0, sixes: 0 }
  };
  
  let legalBalls = 0;
  
  for (const event of innings.events) {
    if (event.type !== 'ball') continue;
    
    const isLegal = !event.wide && !event.noBall;
    const runs = (event.bat || 0) + (event.wide || 0) + (event.noBall || 0) + 
                 (event.bye || 0) + (event.legBye || 0);
    
    let phase = 'middle';
    if (legalBalls < powerplayBalls) phase = 'powerplay';
    else if (legalBalls >= deathStart) phase = 'death';
    
    const p = phases[phase];
    p.runs += runs;
    if (event.wicket) p.wickets++;
    if (isLegal) {
      p.balls++;
      legalBalls++;
    }
    if (event.bat === 4 && !event.overthrow) p.fours++;
    if (event.bat === 6 && !event.overthrow) p.sixes++;
  }
  
  // Add run rates
  for (const phase of Object.keys(phases)) {
    const p = phases[phase];
    p.runRate = p.balls > 0 ? (p.runs * bp) / p.balls : 0;
    p.economy = p.runRate; // Same thing
  }
  
  return phases;
}

// Compare two players across multiple metrics
export function comparePlayer(playerA, playerB) {
  const metrics = [
    'runs', 'average', 'strikeRate', 'fours', 'sixes',
    'wickets', 'economy', 'bowlingAverage', 'catches'
  ];
  
  const comparison = {};
  
  for (const metric of metrics) {
    const a = playerA[metric] || 0;
    const b = playerB[metric] || 0;
    
    // For economy and bowling average, lower is better
    const reversed = ['economy', 'bowlingAverage'].includes(metric);
    
    let winner = 'equal';
    if (a > b) winner = reversed ? 'b' : 'a';
    else if (b > a) winner = reversed ? 'a' : 'b';
    
    comparison[metric] = { a, b, winner };
  }
  
  return comparison;
}
