/* Wagon Wheel - Shot mapping logic
   Tracks where runs were scored on the field
   UI will render this on a ground diagram */

// Field zones (polar coordinates: angle from 0-360, distance 0-1)
export const FIELD_ZONES = {
  // Straight
  straight: {angle: 0, arc: 15, label: 'Straight'},
  longOn: {angle: 15, arc: 30, label: 'Long On'},
  longOff: {angle: 345, arc: 30, label: 'Long Off'},
  
  // On side (leg side)
  midwicket: {angle: 60, arc: 30, label: 'Midwicket'},
  squareLeg: {angle: 90, arc: 20, label: 'Square Leg'},
  fineLeg: {angle: 120, arc: 30, label: 'Fine Leg'},
  
  // Off side
  cover: {angle: 300, arc: 30, label: 'Cover'},
  point: {angle: 270, arc: 20, label: 'Point'},
  thirdMan: {angle: 240, arc: 30, label: 'Third Man'},
  
  // Behind
  keeper: {angle: 180, arc: 60, label: 'Behind'}
};

// Shot types with typical angles
export const SHOT_TYPES = {
  drive: {angles: [0, 345, 15], label: 'Drive'},
  cut: {angles: [240, 270], label: 'Cut'},
  pull: {angles: [60, 90], label: 'Pull'},
  sweep: {angles: [90, 120], label: 'Sweep'},
  flick: {angles: [30, 60], label: 'Flick'},
  cover_drive: {angles: [300, 315], label: 'Cover Drive'},
  square_cut: {angles: [270], label: 'Square Cut'},
  hook: {angles: [90, 120], label: 'Hook'},
  lofted: {angles: [0, 15, 345], label: 'Lofted'},
  defense: {angles: [0], distance: 0.2, label: 'Defense'}
};

// Create a shot record
export function recordShot(config) {
  const {
    angle = 0,        // 0-360 degrees (0 = straight down ground)
    distance = 0.5,   // 0-1 (0 = near pitch, 1 = boundary)
    runs = 0,
    batRuns = 0,      // Runs scored by bat
    boundary = false,  // Four or six
    ballId = null,
    strikerId = null,
    shotType = null
  } = config;
  
  if (angle < 0 || angle >= 360) {
    throw Error('Angle must be between 0 and 359');
  }
  
  if (distance < 0 || distance > 1) {
    throw Error('Distance must be between 0 and 1');
  }
  
  return {
    angle,
    distance,
    runs,
    batRuns,
    boundary,
    ballId,
    strikerId,
    shotType,
    zone: detectZone(angle),
    timestamp: new Date().toISOString()
  };
}

// Detect which zone a shot went to
export function detectZone(angle) {
  for (const [name, zone] of Object.entries(FIELD_ZONES)) {
    const start = (zone.angle - zone.arc / 2 + 360) % 360;
    const end = (zone.angle + zone.arc / 2) % 360;
    
    if (start < end) {
      if (angle >= start && angle <= end) return name;
    } else {
      // Zone crosses 0 degrees
      if (angle >= start || angle <= end) return name;
    }
  }
  
  return 'other';
}

// Cartesian coordinates for rendering (x, y from -1 to 1)
export function toCartesian(angle, distance) {
  // Convert cricket angle (0 = straight) to math angle
  const radians = ((90 - angle) * Math.PI) / 180;
  
  return {
    x: Math.cos(radians) * distance,
    y: Math.sin(radians) * distance
  };
}

// Polar from cartesian (for tap-to-record UI)
export function toPolar(x, y) {
  const distance = Math.sqrt(x * x + y * y);
  let angle = Math.atan2(y, x) * (180 / Math.PI);
  
  // Convert to cricket angle (0 = straight down)
  angle = 90 - angle;
  if (angle < 0) angle += 360;
  
  return {
    angle: Math.round(angle),
    distance: Math.min(1, distance)
  };
}

// Build wagon wheel data for a batter
export function buildWagonWheel(innings, batterId) {
  const shots = [];
  
  for (const event of innings.events) {
    if (event.type !== 'ball') continue;
    if (event.strikerId !== batterId) continue;
    if (!event.bat || event.bat === 0) continue; // Only shots that scored
    if (event.overthrow) continue; // Exclude overthrows
    
    // If shot coordinates recorded
    if (event.shotAngle !== undefined && event.shotDistance !== undefined) {
      shots.push({
        angle: event.shotAngle,
        distance: event.shotDistance,
        runs: event.bat,
        boundary: event.bat === 4 || event.bat === 6,
        ballId: event.id
      });
    }
  }
  
  return shots;
}

// Aggregate runs by zone
export function runsByZone(shots) {
  const zones = {};
  
  for (const shot of shots) {
    const zone = detectZone(shot.angle);
    if (!zones[zone]) {
      zones[zone] = {
        runs: 0,
        boundaries: 0,
        shots: 0,
        label: FIELD_ZONES[zone]?.label || zone
      };
    }
    
    zones[zone].runs += shot.runs;
    zones[zone].shots++;
    if (shot.boundary) zones[zone].boundaries++;
  }
  
  return zones;
}

// Favorite zone (most runs)
export function favoriteZone(shots) {
  const zones = runsByZone(shots);
  let max = 0;
  let favorite = null;
  
  for (const [name, data] of Object.entries(zones)) {
    if (data.runs > max) {
      max = data.runs;
      favorite = {zone: name, ...data};
    }
  }
  
  return favorite;
}

// Shot distribution (360 degree breakdown)
export function shotDistribution(shots, segments = 12) {
  const segmentSize = 360 / segments;
  const distribution = Array(segments).fill(0).map((_, i) => ({
    segment: i,
    startAngle: i * segmentSize,
    endAngle: (i + 1) * segmentSize,
    runs: 0,
    shots: 0
  }));
  
  for (const shot of shots) {
    const segment = Math.floor(shot.angle / segmentSize);
    if (segment >= 0 && segment < segments) {
      distribution[segment].runs += shot.runs;
      distribution[segment].shots++;
    }
  }
  
  return distribution;
}

// Pitch map (where ball pitched)
export function recordPitch(config) {
  const {
    x = 0,           // -1 to 1 (left to right from batsman's view)
    y = 0,           // 0 to 1 (0 = batsman, 1 = bowler)
    length = 'good', // 'full', 'good', 'short'
    line = 'middle', // 'off', 'middle', 'leg', 'wide'
    runs = 0,
    wicket = false,
    ballId = null
  } = config;
  
  return {
    x,
    y,
    length,
    line,
    runs,
    wicket,
    ballId,
    timestamp: new Date().toISOString()
  };
}

// Detect length from y coordinate
export function detectLength(y) {
  if (y < 0.3) return 'full';
  if (y < 0.6) return 'good';
  return 'short';
}

// Detect line from x coordinate
export function detectLine(x) {
  if (x < -0.3) return 'wide_off';
  if (x < -0.1) return 'off';
  if (x < 0.1) return 'middle';
  if (x < 0.3) return 'leg';
  return 'wide_leg';
}

// Build pitch map for a bowler
export function buildPitchMap(innings, bowlerId) {
  const pitches = [];
  
  for (const event of innings.events) {
    if (event.type !== 'ball') continue;
    if (event.bowlerId !== bowlerId) continue;
    
    // If pitch coordinates recorded
    if (event.pitchX !== undefined && event.pitchY !== undefined) {
      pitches.push({
        x: event.pitchX,
        y: event.pitchY,
        length: detectLength(event.pitchY),
        line: detectLine(event.pitchX),
        runs: (event.bat || 0) + (event.wide || 0) + (event.noBall || 0),
        wicket: !!event.wicket,
        ballId: event.id
      });
    }
  }
  
  return pitches;
}

// Length analysis
export function lengthAnalysis(pitches) {
  const analysis = {
    full: {count: 0, runs: 0, wickets: 0},
    good: {count: 0, runs: 0, wickets: 0},
    short: {count: 0, runs: 0, wickets: 0}
  };
  
  for (const pitch of pitches) {
    const len = pitch.length;
    if (analysis[len]) {
      analysis[len].count++;
      analysis[len].runs += pitch.runs;
      if (pitch.wicket) analysis[len].wickets++;
    }
  }
  
  // Calculate economy
  for (const len of Object.keys(analysis)) {
    const data = analysis[len];
    data.economy = data.count > 0 ? (data.runs * 6 / data.count).toFixed(2) : 0;
  }
  
  return analysis;
}

// Line analysis
export function lineAnalysis(pitches) {
  const analysis = {
    wide_off: {count: 0, runs: 0, wickets: 0},
    off: {count: 0, runs: 0, wickets: 0},
    middle: {count: 0, runs: 0, wickets: 0},
    leg: {count: 0, runs: 0, wickets: 0},
    wide_leg: {count: 0, runs: 0, wickets: 0}
  };
  
  for (const pitch of pitches) {
    const line = pitch.line;
    if (analysis[line]) {
      analysis[line].count++;
      analysis[line].runs += pitch.runs;
      if (pitch.wicket) analysis[line].wickets++;
    }
  }
  
  // Calculate economy
  for (const line of Object.keys(analysis)) {
    const data = analysis[line];
    data.economy = data.count > 0 ? (data.runs * 6 / data.count).toFixed(2) : 0;
  }
  
  return analysis;
}
