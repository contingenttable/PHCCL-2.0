/* Match extras: QR codes, sponsor banners, awards
   These functions generate data that can be used in UI */

// Generate match QR code data (URL to share)
import {localDay} from './dt.js';
export function matchQR(matchId, baseUrl = '') {
  if (!baseUrl) {
    // Default to current domain if in browser
    baseUrl = typeof location !== 'undefined' 
      ? `${location.protocol}//${location.host}` 
      : 'https://phccl.in';
  }
  
  const url = `${baseUrl}/#/view/${matchId}`;
  
  return {
    url,
    matchId,
    type: 'match-link'
  };
}

// Generate player profile QR
export function playerQR(playerId, baseUrl = '') {
  if (!baseUrl) {
    baseUrl = typeof location !== 'undefined' 
      ? `${location.protocol}//${location.host}` 
      : 'https://phccl.in';
  }
  
  const url = `${baseUrl}/#/player/${playerId}`;
  
  return {
    url,
    playerId,
    type: 'player-profile'
  };
}

// Tournament/league QR
export function tournamentQR(tournamentId, baseUrl = '') {
  if (!baseUrl) {
    baseUrl = typeof location !== 'undefined' 
      ? `${location.protocol}//${location.host}` 
      : 'https://phccl.in';
  }
  
  const url = `${baseUrl}/#/tournament/${tournamentId}`;
  
  return {
    url,
    tournamentId,
    type: 'tournament'
  };
}

// Sponsor banner data structure
export function createSponsor(config) {
  const {
    name,
    logo, // data URL or external URL
    tier = 'presenting', // 'title', 'presenting', 'associate', 'partner'
    link = '',
    tagline = ''
  } = config;
  
  if (!name) throw Error('Sponsor name required');
  
  return {
    name,
    logo: logo || '',
    tier,
    link,
    tagline,
    display: true
  };
}

// Tournament/match sponsor configuration
export function sponsorConfig(sponsors = []) {
  const tiers = {
    title: sponsors.filter(s => s.tier === 'title'),
    presenting: sponsors.filter(s => s.tier === 'presenting'),
    associate: sponsors.filter(s => s.tier === 'associate'),
    partner: sponsors.filter(s => s.tier === 'partner')
  };
  
  return {
    sponsors,
    tiers,
    hasSponsors: sponsors.length > 0,
    titleSponsor: tiers.title[0] || null,
    presentingSponsor: tiers.presenting[0] || null
  };
}

// Award certificate data
export function awardCertificate(config) {
  const {
    playerName,
    playerPhoto = '',
    awardTitle,
    awardDescription = '',
    tournamentName,
    date = localDay(),
    stats = {},
    signature = '',
    logo = ''
  } = config;
  
  if (!playerName || !awardTitle) {
    throw Error('Player name and award title required');
  }
  
  return {
    playerName,
    playerPhoto,
    awardTitle,
    awardDescription,
    tournamentName: tournamentName || '',
    date,
    stats,
    signature,
    logo,
    generatedAt: new Date().toISOString()
  };
}

// Common award templates
export const AWARD_TEMPLATES = {
  playerOfMatch: {
    title: 'Player of the Match',
    description: 'For outstanding all-round performance'
  },
  orangeCap: {
    title: 'Orange Cap',
    description: 'Most runs in the tournament'
  },
  purpleCap: {
    title: 'Purple Cap',
    description: 'Most wickets in the tournament'
  },
  bestBatter: {
    title: 'Best Batter',
    description: 'Highest batting average'
  },
  bestBowler: {
    title: 'Best Bowler',
    description: 'Best bowling economy'
  },
  bestFielder: {
    title: 'Best Fielder',
    description: 'Most catches and run-outs'
  },
  emergingPlayer: {
    title: 'Emerging Player',
    description: 'Outstanding performance by a new player'
  },
  mvp: {
    title: 'Most Valuable Player',
    description: 'Highest overall contribution'
  },
  fairPlay: {
    title: 'Fair Play Award',
    description: 'Spirit of cricket and sportsmanship'
  }
};

// Generate award from template
export function generateAward(template, playerName, stats = {}, config = {}) {
  const tmpl = AWARD_TEMPLATES[template];
  if (!tmpl) throw Error(`Unknown award template: ${template}`);
  
  return awardCertificate({
    playerName,
    awardTitle: tmpl.title,
    awardDescription: tmpl.description,
    stats,
    ...config
  });
}

// Match summary card data (for social sharing)
export function matchCard(match, db, result) {
  const teamAName = db.teams.find(t => t.id === match.teamA)?.name || 'Team A';
  const teamBName = db.teams.find(t => t.id === match.teamB)?.name || 'Team B';
  
  return {
    teamA: teamAName,
    teamB: teamBName,
    result: result || match.result || 'In Progress',
    venue: match.venue || '',
    date: match.createdAt?.slice(0, 10) || '',
    overs: match.overs,
    tournament: db.tournaments.find(t => t.id === match.tournamentId)?.name || '',
    qr: matchQR(match.id)
  };
}

// Generate shareable text for WhatsApp/SMS
export function shareText(match, db, result) {
  const card = matchCard(match, db, result);
  
  let text = `🏏 ${card.teamA} vs ${card.teamB}\n`;
  if (result) text += `\n${result}\n`;
  if (card.tournament) text += `\n🏆 ${card.tournament}`;
  if (card.venue) text += `\n📍 ${card.venue}`;
  if (card.date) text += `\n📅 ${card.date}`;
  text += `\n\n🔗 Live score: ${card.qr.url}`;
  text += `\n\nScored on PHCCL Live`;
  
  return text;
}

// Format for Twitter/X (character limit aware)
export function tweetText(match, db, result) {
  const card = matchCard(match, db, result);
  
  let text = `🏏 ${card.teamA} vs ${card.teamB}\n${result || 'Live now!'}\n`;
  if (card.tournament) text += `${card.tournament} · `;
  text += `${card.overs} overs\n\n${card.qr.url}\n\n#Cricket #PHCCL`;
  
  // Trim if too long (280 char limit)
  if (text.length > 280) {
    text = `🏏 ${card.teamA} vs ${card.teamB}\n${result || 'Live'}\n${card.qr.url}\n#Cricket`;
  }
  
  return text;
}
