import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  matchQR,
  playerQR,
  tournamentQR,
  createSponsor,
  sponsorConfig,
  awardCertificate,
  generateAward,
  matchCard,
  shareText,
  tweetText,
  AWARD_TEMPLATES
} from '../match-extras.js';

test('matchQR - generates URL', () => {
  const qr = matchQR('match123', 'https://example.com');
  
  assert.equal(qr.url, 'https://example.com/#/view/match123');
  assert.equal(qr.matchId, 'match123');
  assert.equal(qr.type, 'match-link');
});

test('playerQR - generates player profile URL', () => {
  const qr = playerQR('player456', 'https://example.com');
  
  assert.equal(qr.url, 'https://example.com/#/player/player456');
  assert.equal(qr.playerId, 'player456');
});

test('tournamentQR - generates tournament URL', () => {
  const qr = tournamentQR('t789', 'https://example.com');
  
  assert.equal(qr.url, 'https://example.com/#/tournament/t789');
  assert.equal(qr.tournamentId, 't789');
});

test('createSponsor - basic', () => {
  const sponsor = createSponsor({
    name: 'Acme Corp',
    logo: 'https://example.com/logo.png',
    tier: 'presenting',
    link: 'https://acme.com'
  });
  
  assert.equal(sponsor.name, 'Acme Corp');
  assert.equal(sponsor.tier, 'presenting');
  assert.equal(sponsor.link, 'https://acme.com');
  assert.equal(sponsor.display, true);
});

test('createSponsor - requires name', () => {
  assert.throws(() => {
    createSponsor({ logo: 'test.png' });
  }, /name required/);
});

test('sponsorConfig - organizes by tier', () => {
  const sponsors = [
    createSponsor({ name: 'Title Co', tier: 'title' }),
    createSponsor({ name: 'Presenting Co', tier: 'presenting' }),
    createSponsor({ name: 'Associate Co', tier: 'associate' }),
    createSponsor({ name: 'Partner Co', tier: 'partner' })
  ];
  
  const config = sponsorConfig(sponsors);
  
  assert.equal(config.sponsors.length, 4);
  assert.equal(config.tiers.title.length, 1);
  assert.equal(config.tiers.presenting.length, 1);
  assert.equal(config.tiers.associate.length, 1);
  assert.equal(config.tiers.partner.length, 1);
  assert.equal(config.hasSponsors, true);
  assert.equal(config.titleSponsor.name, 'Title Co');
  assert.equal(config.presentingSponsor.name, 'Presenting Co');
});

test('sponsorConfig - empty sponsors', () => {
  const config = sponsorConfig([]);
  
  assert.equal(config.hasSponsors, false);
  assert.equal(config.titleSponsor, null);
});

test('awardCertificate - creates certificate', () => {
  const cert = awardCertificate({
    playerName: 'Virat Kohli',
    awardTitle: 'Player of the Match',
    awardDescription: 'Outstanding performance',
    tournamentName: 'PHCCL 2024',
    stats: { runs: 89, strikeRate: 178 }
  });
  
  assert.equal(cert.playerName, 'Virat Kohli');
  assert.equal(cert.awardTitle, 'Player of the Match');
  assert.equal(cert.stats.runs, 89);
  assert.ok(cert.generatedAt);
});

test('awardCertificate - requires fields', () => {
  assert.throws(() => {
    awardCertificate({ playerName: 'Test' });
  }, /award title required/);
  
  assert.throws(() => {
    awardCertificate({ awardTitle: 'Test' });
  }, /Player name.*required/);
});

test('generateAward - uses template', () => {
  const award = generateAward('orangeCap', 'Rohit Sharma', { runs: 500 }, {
    tournamentName: 'IPL 2024'
  });
  
  assert.equal(award.playerName, 'Rohit Sharma');
  assert.equal(award.awardTitle, 'Orange Cap');
  assert.ok(award.awardDescription.includes('runs'));
  assert.equal(award.stats.runs, 500);
});

test('generateAward - unknown template', () => {
  assert.throws(() => {
    generateAward('unknownAward', 'Player');
  }, /Unknown award template/);
});

test('AWARD_TEMPLATES - has standard awards', () => {
  assert.ok(AWARD_TEMPLATES.playerOfMatch);
  assert.ok(AWARD_TEMPLATES.orangeCap);
  assert.ok(AWARD_TEMPLATES.purpleCap);
  assert.ok(AWARD_TEMPLATES.bestBatter);
  assert.ok(AWARD_TEMPLATES.mvp);
});

test('matchCard - generates card data', () => {
  const match = {
    id: 'm1',
    teamA: 't1',
    teamB: 't2',
    overs: 10,
    result: 'Team A won by 5 wickets',
    createdAt: '2024-01-15T10:00:00Z',
    tournamentId: 'tour1'
  };
  
  const db = {
    teams: [
      { id: 't1', name: 'Warriors' },
      { id: 't2', name: 'Challengers' }
    ],
    tournaments: [
      { id: 'tour1', name: 'Summer Cup' }
    ]
  };
  
  const card = matchCard(match, db, match.result);
  
  assert.equal(card.teamA, 'Warriors');
  assert.equal(card.teamB, 'Challengers');
  assert.equal(card.result, 'Team A won by 5 wickets');
  assert.equal(card.overs, 10);
  assert.equal(card.tournament, 'Summer Cup');
  assert.ok(card.qr.url);
});

test('shareText - generates WhatsApp text', () => {
  const match = {
    id: 'm1',
    teamA: 't1',
    teamB: 't2',
    overs: 10,
    createdAt: '2024-01-15T10:00:00Z'
  };
  
  const db = {
    teams: [
      { id: 't1', name: 'Warriors' },
      { id: 't2', name: 'Challengers' }
    ],
    tournaments: []
  };
  
  const text = shareText(match, db, 'Warriors won by 20 runs');
  
  assert.ok(text.includes('Warriors vs Challengers'));
  assert.ok(text.includes('Warriors won by 20 runs'));
  assert.ok(text.includes('Live score'));
  assert.ok(text.includes('PHCCL'));
});

test('tweetText - generates Twitter text', () => {
  const match = {
    id: 'm1',
    teamA: 't1',
    teamB: 't2',
    overs: 10,
    tournamentId: 'tour1'
  };
  
  const db = {
    teams: [
      { id: 't1', name: 'Warriors' },
      { id: 't2', name: 'Challengers' }
    ],
    tournaments: [
      { id: 'tour1', name: 'Cup' }
    ]
  };
  
  const text = tweetText(match, db, 'Warriors won');
  
  assert.ok(text.includes('Warriors vs Challengers'));
  assert.ok(text.includes('#Cricket'));
  assert.ok(text.length <= 280); // Twitter limit
});

test('tweetText - handles long text', () => {
  const match = {
    id: 'm1',
    teamA: 't1',
    teamB: 't2',
    overs: 10,
    tournamentId: 'tour1'
  };
  
  const db = {
    teams: [
      { id: 't1', name: 'Very Long Team Name Warriors' },
      { id: 't2', name: 'Super Long Challengers Team Name' }
    ],
    tournaments: [
      { id: 'tour1', name: 'Very Long Tournament Name That Goes On' }
    ]
  };
  
  const text = tweetText(match, db, 'Very long result text here');
  
  assert.ok(text.length <= 280);
});
