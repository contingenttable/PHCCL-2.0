/* ─────────────────────────────────────────────────────────────────────────────
   broadcast.js  —  Ultra-premium glassmorphic live score broadcast view.
   Route: #/v/broadcast/:matchId  (read-only, uses the same snaps() pipeline)
   ───────────────────────────────────────────────────────────────────────────── */
import {esc, icon, avatar} from './util.js';
import {S} from './state.js';
import {slot,slotRgb} from './accent.js';
import {ballFace, isLive, isDone} from './snapshot.js';
import {snaps, roll, setRoll, initRolls} from './viewer.js';

/* ═══════════════ helpers ════════════════════════════════════════════════════ */
const bp  = s => s.bp || 6;
const esc2 = s => esc(String(s ?? ''));
const KIND = {
  bowled:'Bowled', caught:'Caught', lbw:'LBW', stumped:'Stumped',
  run_out:'Run out', hit_wicket:'Hit wicket', retired_out:'Retired', timed_out:'Timed out', obstructing:'Obstructing the field', handled_ball:'Handled the ball', hit_twice:'Hit the ball twice'
};

function teamAv(s, teamName, size = 'lg') {
  const src = s.teamA === teamName ? s.teamALogo : s.teamBLogo;
  if (src) return `<span class="av photo ${size} team-mark" style="--h:0" aria-hidden="true"><img src="${esc(src)}" alt=""></span>`;
  return avatar(teamName, `${size} team-mark`);
}

function ballChip(e) {
  const f = ballFace(e);
  return `<span class="ball ${f.c} bc-ball"><i>${esc(f.t)}</i></span>`;
}

/* ═══════════════ CANVAS FX ══════════════════════════════════════════════════ */
let _cv = null, _ctx = null, _parts = [], _rafId = 0;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensureCanvas() {
  if (_cv && _cv.isConnected) return;
  _cv = document.createElement('canvas');
  _cv.className = 'bc-canvas';
  _cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(_cv);
  _ctx = _cv.getContext('2d');
  _resizeCv();
}
function _resizeCv() {
  if (!_cv) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  _cv.width  = innerWidth  * dpr;
  _cv.height = innerHeight * dpr;
  _ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', _resizeCv, {passive: true});

function _loop() {
  _ctx.clearRect(0, 0, innerWidth, innerHeight);
  _parts = _parts.filter(p => p.life > 0 && p.y < innerHeight + 80);
  for (const p of _parts) {
    p.vy  += p.g;
    p.vx  *= p.drag ?? 1;
    p.x   += p.vx;
    p.y   += p.vy;
    p.rot += p.vr;
    p.life--;
    const alpha = Math.min(1, p.life / 22);
    _ctx.save();
    _ctx.globalAlpha = alpha;
    _ctx.translate(p.x, p.y);
    _ctx.rotate(p.rot);

    if (p.kind === 'spark') {
      const g = _ctx.createLinearGradient(-p.s * 4, 0, p.s, 0);
      g.addColorStop(0, 'transparent');
      g.addColorStop(1, p.c);
      _ctx.fillStyle = g;
      _ctx.beginPath();
      _ctx.ellipse(0, 0, p.s * 4, p.s * 0.55, 0, 0, Math.PI * 2);
      _ctx.fill();
      _ctx.shadowColor = p.c;
      _ctx.shadowBlur  = p.s * 5;
      _ctx.fillStyle   = '#fff';
      _ctx.beginPath();
      _ctx.arc(0, 0, p.s * 0.55, 0, Math.PI * 2);
      _ctx.fill();
    } else if (p.kind === 'confetti') {
      _ctx.fillStyle = p.c;
      _ctx.fillRect(-p.s, -p.s / 2.4, p.s * 2, p.s / 1.2);
    } else if (p.kind === 'ring') {
      const fade = p.life / p.maxLife;
      _ctx.globalAlpha = alpha * fade;
      _ctx.strokeStyle = p.c;
      _ctx.lineWidth   = Math.max(1.2, 3.5 * fade);
      _ctx.shadowColor = p.c;
      _ctx.shadowBlur  = 18;
      _ctx.beginPath();
      _ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      _ctx.stroke();
      p.r += p.grow;
    } else if (p.kind === 'text') {
      _ctx.font          = `900 ${p.s}px Manrope,sans-serif`;
      _ctx.textAlign     = 'center';
      _ctx.textBaseline  = 'middle';
      _ctx.shadowColor   = p.c;
      _ctx.shadowBlur    = p.s * 0.9;
      _ctx.fillStyle     = p.c;
      _ctx.fillText(p.text, 0, 0);
    }
    _ctx.restore();
  }
  _rafId = _parts.length ? requestAnimationFrame(_loop) : 0;
  if (!_rafId) _ctx.clearRect(0, 0, innerWidth, innerHeight);
}
function _startLoop() {
  if (!_rafId) { ensureCanvas(); _rafId = requestAnimationFrame(_loop); }
}

const SPARK_C   = () => [slot(),slot(),'#7db6ff','#a77bff','#fff'];
const CONFETTI_C = () => [slot(),'#f6e7bd',slot(),'#7db6ff','#a77bff',slot('e6c880'),'#ff5d7a'];

function sparks(x, y, color = slot(), n = 30) {
  if (reduced()) return;
  _startLoop();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const v = 3 + Math.random() * 8;
    _parts.push({kind:'spark', x, y,
      vx:Math.cos(a)*v, vy:Math.sin(a)*v - 2.5,
      g:.2, drag:.965, rot:a, vr:(Math.random()-.5)*.15,
      s:2.5+Math.random()*3.5, c:color, life:50+Math.random()*30});
  }
}

function confetti(big = true) {
  if (reduced()) return;
  _startLoop();
  const n = big ? 150 : 50;
  const cx = innerWidth / 2, cy = innerHeight * 0.38;
  const cc = CONFETTI_C();
  for (let i = 0; i < n; i++) {
    const a = big
      ? Math.random() * Math.PI * 2
      : -Math.PI / 2 + (Math.random() - .5) * 2.4;
    const v = big ? 6 + Math.random() * 12 : 4 + Math.random() * 8;
    _parts.push({kind:'confetti',
      x: cx + (Math.random()-.5)*(big ? innerWidth*.82 : 240),
      y: big ? Math.random()*innerHeight*.55 : cy,
      vx:Math.cos(a)*v, vy:Math.sin(a)*v-(big?4:2),
      g:.22, drag:.993, rot:Math.random()*6, vr:(Math.random()-.5)*.4,
      s:3+Math.random()*(big?6:4),
      c:cc[i % cc.length],
      life:100+Math.random()*80});
  }
}

function rings(x, y, color = '#ff4d6d') {
  if (reduced()) return;
  _startLoop();
  for (let i = 0; i < 4; i++) {
    _parts.push({kind:'ring', x, y, r:8+i*14,
      grow:9+i*3, c:color, s:0,
      vx:0, vy:0, g:0, drag:1, rot:0, vr:0,
      life:42-i*7, maxLife:42-i*7});
  }
}

function floatText(text, x, y, color = slot()) {
  if (reduced()) return;
  _startLoop();
  _parts.push({kind:'text', text, x, y,
    vx:0, vy:-2, g:-.04, drag:.98, rot:0, vr:0,
    s: Math.min(innerWidth * .075, 60), c:color, life:80});
}

/* ═══════════════ SCREEN SHAKE ═══════════════════════════════════════════════ */
function shake(mag = 8, dur = 420) {
  if (reduced()) return;
  const root = document.getElementById('view');
  if (!root) return;
  const t0 = performance.now();
  const tick = () => {
    const p = (performance.now() - t0) / dur;
    if (p >= 1) { root.style.transform = ''; return; }
    const d = Math.pow(1 - p, 2) * mag;
    root.style.transform = `translate(${((Math.random()-.5)*d).toFixed(2)}px,${((Math.random()-.5)*d*.6).toFixed(2)}px)`;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ═══════════════ OVERLAY BANNER ═════════════════════════════════════════════ */
let _ovTimer = 0;
function overlay(html, ms = 2200) {
  if (reduced()) return;
  clearTimeout(_ovTimer);
  let el = document.getElementById('bc-overlay');
  if (!el) { el = document.createElement('div'); el.id = 'bc-overlay'; document.body.appendChild(el); }
  el.innerHTML = html;
  el.classList.remove('bc-ov-out');
  void el.offsetWidth;
  el.classList.add('bc-ov-in');
  _ovTimer = setTimeout(() => { el.classList.remove('bc-ov-in'); el.classList.add('bc-ov-out'); }, ms);
}

/* ═══════════════ CIRCUIT BORDER ═════════════════════════════════════════════ */
function circuit(el, color = '#7db6ff') {
  if (!el || reduced()) return;
  el.style.setProperty('--circuit-color', color);
  el.classList.remove('bc-circuit');
  void el.offsetWidth;
  el.classList.add('bc-circuit');
  setTimeout(() => el.classList.remove('bc-circuit'), 1900);
}

/* ═══════════════ STATE TRACKING ══════════════════════════════════════════════
   Keeps a snapshot of the last-seen innings state per match id.           */
const _prev = new Map();

export function reactToUpdate(id, snap) {
  if (reduced()) return;
  const inn = [...snap.innings].reverse().find(i => i.live) || snap.innings.at(-1);
  if (!inn) return;
  const p = _prev.get(id) || {runs:0, wickets:0, striker:'', recentLen:0};
  const lb  = inn.recent.at(-1);
  const newBall = inn.recent.length !== p.recentLen;

  if (newBall && lb) {
    /* ── 6 ── */
    if (lb.bat === 6 && !lb.ot && !lb.wide && !lb.noBall) {
      shake(12, 500);
      confetti(true);
      floatText('MAXIMUM!', innerWidth/2, innerHeight*.26, slot());
      sparks(innerWidth/2, innerHeight*.4, slot(), 44);
      overlay(
        `<div class="bc-ov-six">
          <span class="bc-ov-num">6</span>
          <span class="bc-ov-label">MAXIMUM!</span>
         </div>`, 2200);
    }
    /* ── 4 ── */
    else if (lb.bat === 4 && !lb.ot && !lb.wide && !lb.noBall) {
      const strikerName = inn.striker;
      const el = document.querySelector(`.bc-batter-row[data-name="${CSS.escape(strikerName)}"]`);
      const bc = document.querySelector('.bc-batter-card');
      const x = el ? (() => { const r=el.getBoundingClientRect(); return r.left+r.width/2; })() : innerWidth/2;
      const y = el ? (() => { const r=el.getBoundingClientRect(); return r.top+r.height/2; })()  : innerHeight*.5;
      sparks(x, y, '#7db6ff', 24);
      circuit(bc, '#7db6ff');
      confetti(false);
    }
    /* ── Wicket ── */
    if (lb.wicket && inn.wickets > p.wickets) {
      const dismissed = (p.striker && p.striker !== inn.striker) ? p.striker : '';
      shake(7, 400);
      rings(innerWidth/2, innerHeight*.42, '#ff4d6d');
      /* grey-out + split row */
      if (dismissed) {
        const row = document.querySelector(`.bc-batter-row[data-name="${CSS.escape(dismissed)}"]`);
        if (row) row.classList.add('bc-dismissed');
        /* duck check */
        const bat = inn.batters.find(b => b.name === dismissed);
        if (bat && bat.runs === 0 && bat.balls > 0) {
          setTimeout(() => _spawnDuck(dismissed), 450);
        }
      }
      overlay(
        `<div class="bc-ov-wicket">
          <span class="bc-ov-wk-label">WICKET</span>
          ${dismissed ? `<span class="bc-ov-wk-name">${esc2(dismissed)}</span>` : ''}
          <span class="bc-ov-wk-kind">${esc2(KIND[lb.wicket] || lb.wicket || 'Out')}</span>
         </div>`, 2500);
    }
    /* ── No-ball / Free hit ── */
    if (lb.noBall > 0) {
      const el = document.querySelector('.bc-striker-row');
      if (el) {
        el.classList.add('bc-freehit');
        setTimeout(() => el.classList.remove('bc-freehit'), 14000);
      }
    }
  }

  _prev.set(id, {runs:inn.runs, wickets:inn.wickets, striker:inn.striker, recentLen:inn.recent.length});
}

function _spawnDuck(name) {
  const row = document.querySelector(`.bc-batter-row[data-name="${CSS.escape(name)}"]`);
  if (!row) return;
  const duck = document.createElement('span');
  duck.className = 'bc-duck-icon';
  duck.setAttribute('aria-hidden', 'true');
  duck.innerHTML = `<svg viewBox="0 0 40 30" fill="none" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="20" cy="20" rx="12" ry="8" fill="${slot('e6c880')}" opacity=".92"/>
    <circle  cx="28" cy="14" r="5.5" fill="${slot('e6c880')}"/>
    <circle  cx="30" cy="13" r="1.4" fill="#222"/>
    <path d="M33 12.5 Q37 11 36.5 14 Q35 15.5 33 14" fill="#ff9900"/>
    <path d="M10 24 L6 28 M12 24 L8 28" stroke="#ff9900" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  const zero = document.createElement('span');
  zero.className = 'bc-duck-zero';
  zero.textContent = '0';
  row.appendChild(duck);
  row.appendChild(zero);
}

/* ═══════════════ KINETIC MESH ═══════════════════════════════════════════════ */
let _meshRaf = 0;
function startMesh(canvas) {
  if (!canvas || reduced()) return;
  const ctx = canvas.getContext('2d');
  let t = 0;
  const glow = `rgba(${slotRgb()},.14)`;
  function draw() {
    canvas.width  = innerWidth;
    canvas.height = innerHeight;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const blobs = [
      {px:.20+.09*Math.sin(t*.38), py:.26+.07*Math.cos(t*.29), r:.4,  c:'rgba(38,78,170,.20)'},
      {px:.78+.08*Math.cos(t*.32), py:.18+.09*Math.sin(t*.43), r:.36, c:'rgba(38,78,170,.18)'},
      {px:.55+.07*Math.sin(t*.27), py:.86+.06*Math.cos(t*.5),  r:.42, c:glow},
    ];
    for (const b of blobs) {
      const grd = ctx.createRadialGradient(b.px*innerWidth, b.py*innerHeight, 0,
                                            b.px*innerWidth, b.py*innerHeight, b.r*innerWidth);
      grd.addColorStop(0, b.c);
      grd.addColorStop(1, 'transparent');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, innerWidth, innerHeight);
    }
    t += 0.007;
    _meshRaf = requestAnimationFrame(draw);
  }
  draw();
}
export function stopMesh() {
  cancelAnimationFrame(_meshRaf);
  _meshRaf = 0;
}

/* ═══════════════ MAIN RENDER ════════════════════════════════════════════════ */
export function broadcastView(id) {
  const row = snaps().find(x => x.id === id);

  if (!row) {
    return `<div class="bc-root">
      <a class="bc-crumb" href="#/v/live">${icon('back')}Back to live</a>
      <div class="vcard idle" style="margin:32px 16px 0">
        <h3>Match not found</h3>
        <p class="muted">It may not be published yet or was removed.</p>
        <a class="btn" href="#/v/live" style="margin-top:12px">Live scores</a>
      </div>
    </div>`;
  }

  const s      = row.snap;
  const bpv    = bp(s);
  const liveNow = isLive(s);
  const done   = isDone(s);

  /* active innings: prefer the live one, else last */
  const inn = [...s.innings].reverse().find(i => i.live) || s.innings.at(-1);

  /* innings selector index (for scorecard tab) */
  const selIdx = Math.min(S.pub.inn ?? s.innings.length - 1, s.innings.length - 1);
  const selInn = s.innings[selIdx] || s.innings[0];

  /* top performers */
  let topBat = null, topBowl = null;
  for (const i of s.innings) {
    for (const b of i.batters)  if (!topBat  || b.runs > topBat.runs)       topBat  = {...b, team:i.batting};
    for (const b of i.bowlers)  if (!topBowl || b.wickets > topBowl.wickets) topBowl = {...b, team:i.bowling};
  }

  /* ── Hero section ── */
  const heroChip = done
    ? `<span class="chip done">RESULT</span>`
    : `<span class="chip live">LIVE</span>`;
  const metaParts = [s.tournament || 'Friendly', `${s.overs} ov`, s.venue].filter(Boolean);

  const teamBlock = (teamName) => {
    const i = s.innings.find(x => x.batting === teamName);
    const n = s.innings.indexOf(i);
    const has = i && i.balls > 0;
    const isWin = s.winner === teamName;
    return `<div class="bc-team${isWin ? ' win' : ''}">
      ${teamAv(s, teamName, 'xl')}
      <span class="bc-team-name">${esc2(teamName)}</span>
      ${has
        ? `<span class="bc-score" data-k="${esc(id)}:${n}:bc-sc">
             ${roll(i.runs,    `${id}:${n}:r`, 'bc-r')}
             <span class="sl">/</span>
             ${roll(i.wickets, `${id}:${n}:w`, 'bc-w')}
             <small>${esc2(i.overs)} ov</small>
           </span>`
        : `<span class="bc-yet">Yet to bat</span>`}
    </div>`;
  };

  /* result / CRR / chase */
  let statusLine = '';
  if (done) {
    statusLine = `<p class="bc-result" data-k="${esc(id)}:res" data-sig="${esc(s.result)}">${esc2(s.result)}</p>`;
  } else if (inn) {
    if (inn.target) {
      const need = Math.max(0, inn.target - inn.runs);
      const left = Math.max(0, s.overs * bpv - inn.balls);
      const pct  = Math.min(100, (inn.runs / inn.target * 100)).toFixed(1);
      const rrr  = left > 0 ? (need * bpv / left).toFixed(2) : '0.00';
      const rrrHot = parseFloat(rrr) > inn.runRate * 1.5;
      statusLine = `
        <div class="bc-chase" data-k="${esc(id)}:chase" data-sig="${esc(inn.runs+':'+inn.wickets)}">
          <div class="bc-chase-track"><div class="bc-chase-fill" style="width:${pct}%"></div></div>
          <div class="bc-chase-stats">
            <span>Target <b>${inn.target}</b></span>
            <span>Need <b>${need}</b> from <b>${left}</b> balls</span>
            <span class="${rrrHot?'rrr-hot':''}">RRR <b>${rrr}</b></span>
            <span>CRR <b>${inn.runRate.toFixed(2)}</b></span>
          </div>
        </div>`;
    } else {
      statusLine = `<p class="bc-result" data-k="${esc(id)}:crr" data-sig="${esc(inn.runRate.toFixed(2))}">CRR <b>${inn.runRate.toFixed(2)}</b></p>`;
    }
  }

  /* ── Over strip ── */
  const recent = inn ? inn.recent.slice(-6) : [];
  const overSig = recent.map(e => JSON.stringify(e)).join('');
  const creaseHtml = inn && (inn.striker || inn.bowler) ? `
    <div class="bc-crease-strip" data-k="${esc(id)}:crease" data-sig="${esc(inn.striker+inn.nonStriker+inn.bowler)}">
      ${inn.striker    ? `<span>${esc2(inn.striker)} <em>*</em></span>` : ''}
      ${inn.nonStriker ? `<span>${esc2(inn.nonStriker)}</span>` : ''}
      ${inn.bowler     ? `<span class="bw">${icon('ball')}${esc2(inn.bowler)}</span>` : ''}
    </div>` : '';

  const overHtml = liveNow ? `
    <div class="bc-over-card">
      <span class="bc-over-label">This over</span>
      <div class="bc-balls" data-k="${esc(id)}:over" data-sig="${esc(overSig)}">
        ${recent.length ? recent.map(ballChip).join('') : '<small class="muted">Waiting for first ball</small>'}
      </div>
      ${creaseHtml}
    </div>` : '';

  /* ── Batters table ── */
  const batRows = selInn.batters.map(b => {
    const isStriker    = b.name === selInn.striker;
    const isNonStriker = b.name === selInn.nonStriker;
    const sr = b.balls ? (b.runs * 100 / b.balls).toFixed(0) : '—';
    const how = b.out
      ? (KIND[b.out] || b.out)
      : (selInn.live ? (isStriker ? 'batting *' : isNonStriker ? 'batting' : '') : 'not out');
    return `<div class="bc-batter-row${isStriker ? ' bc-striker bc-striker-row' : ''}" data-name="${esc(b.name)}">
      <div>
        <span class="bc-batter-name">
          ${esc2(b.name)}
          ${isStriker ? '<span class="bc-batter-badge">★</span>' : ''}
        </span>
        <small class="bc-batter-how">${esc2(how)}</small>
      </div>
      <span class="bc-runs">${b.runs}<span class="bc-balls-f">(${b.balls})</span></span>
      <span class="bc-stat-n"><b>${b.fours}</b>×4</span>
      <span class="bc-stat-n"><b>${b.sixes}</b>×6</span>
      <span class="bc-sr">${sr}</span>
    </div>`;
  }).join('');

  const ex = selInn.extras;
  const exT = ex.wide + ex.noBall + ex.bye + ex.legBye + (ex.penalty || 0) + (ex.overthrow || 0);

  const batterCard = `
    <div class="bc-card bc-batter-card">
      <div class="bc-card-head">
        <h3>${esc2(selInn.batting)} batting</h3>
        <small>${selInn.runs}/${selInn.wickets} · ${esc2(selInn.overs)} ov · RR ${selInn.runRate.toFixed(2)}</small>
      </div>
      <div data-k="${esc(id)}:batters:${selIdx}" data-sig="${esc(selInn.batters.map(b=>b.runs+'_'+b.balls+'_'+b.out).join())}">
        ${batRows}
      </div>
      <div class="bc-extras-row">
        Extras <b>${exT}</b>
        <small>(w ${ex.wide}, nb ${ex.noBall}, b ${ex.bye}, lb ${ex.legBye}${ex.penalty ? `, pen ${ex.penalty}` : ''}${ex.overthrow ? `, ot ${ex.overthrow}` : ''})</small>
      </div>
    </div>`;

  /* ── Bowlers table ── */
  const bowlRows = selInn.bowlers.map(b => {
    const isBowling = b.name === selInn.bowler && selInn.live;
    const eco = b.balls ? (b.runs * bpv / b.balls).toFixed(1) : '—';
    const overs = `${Math.floor(b.balls / bpv)}.${b.balls % bpv}`;
    return `<div class="bc-bowler-row${isBowling ? ' bc-bowling-now' : ''}">
      <span class="bc-bowler-name">${esc2(b.name)}${isBowling ? ' <span class="bc-batter-badge">▶</span>' : ''}</span>
      <span class="bc-stat-n">${esc2(overs)}</span>
      <span class="bc-stat-n">${b.runs}</span>
      <span class="bc-wkts">${b.wickets}</span>
      <span class="bc-eco">${eco}</span>
    </div>`;
  }).join('');

  const bowlerCard = `
    <div class="bc-card">
      <div class="bc-card-head">
        <h3>${esc2(selInn.bowling)} bowling</h3>
      </div>
      <div data-k="${esc(id)}:bowlers:${selIdx}" data-sig="${esc(selInn.bowlers.map(b=>b.balls+'_'+b.runs+'_'+b.wickets).join())}">
        ${bowlRows || '<p class="muted" style="padding:14px 18px;margin:0">No balls bowled yet.</p>'}
      </div>
    </div>`;

  /* ── Commentary ── */
  const commItems = selInn.commentary.slice().reverse().slice(0, 10).map(c =>
    `<div class="bc-comm-item">
       <span class="bc-comm-over">${esc2(c.ball)}</span>
       <p class="bc-comm-text">${esc2(c.text)}</p>
     </div>`).join('');

  const commCard = commItems ? `
    <div class="bc-card" style="grid-column:1/-1">
      <div class="bc-card-head"><h3>Commentary</h3></div>
      <div data-k="${esc(id)}:comm" data-sig="${esc(selInn.commentary.length + (selInn.commentary.at(-1)?.text||''))}">
        ${commItems}
      </div>
    </div>` : '';

  /* ── Innings tabs ── */
  const innTabs = s.innings.length > 1 ? `
    <div class="bc-inn-tabs" role="tablist">
      ${s.innings.map((i, k) =>
        `<button role="tab" aria-selected="${k===selIdx}" class="bc-inn-tab${k===selIdx?' on':''}" data-act="vinn" data-v="${k}">
          ${esc2(i.batting)}
        </button>`).join('')}
    </div>` : '';

  /* ── Top performers ── */
  const perfCard = (topBat || topBowl) ? `
    <div class="bc-perf-grid">
      ${topBat ? `<div class="bc-perf-card">
        ${avatar(topBat.name, 'lg')}
        <div class="bc-perf-info">
          <span class="bc-perf-name">${esc2(topBat.name)}</span>
          <span class="bc-perf-sub">${esc2(topBat.team)} · Top batter</span>
        </div>
        <span class="bc-perf-stat">${topBat.runs}<em>(${topBat.balls})</em></span>
      </div>` : ''}
      ${topBowl ? `<div class="bc-perf-card">
        ${avatar(topBowl.name, 'lg')}
        <div class="bc-perf-info">
          <span class="bc-perf-name">${esc2(topBowl.name)}</span>
          <span class="bc-perf-sub">${esc2(topBowl.team)} · Top bowler</span>
        </div>
        <span class="bc-perf-stat">${topBowl.wickets}/${topBowl.runs}</span>
      </div>` : ''}
    </div>` : '';

  /* ── Compose ── */
  return `
    <div class="bc-root">
      <canvas id="bc-mesh" class="bc-mesh" aria-hidden="true"></canvas>

      <a class="bc-crumb" href="#/v/live">${icon('back')}Live scores</a>

      <div class="bc-hero" data-live="${esc(id)}">
        <div class="bc-hero-top">
          ${heroChip}
          <span class="bc-hero-meta">${esc2(metaParts.join(' · '))}</span>
          <a class="btn sm" href="#/v/match/${esc(id)}">${icon('next','chev')}Full scorecard</a>
        </div>
        <div class="bc-teams">
          ${teamBlock(s.teamA)}
          <div class="bc-vs-col"><span class="bc-vs-badge">VS</span></div>
          ${teamBlock(s.teamB)}
        </div>
        ${statusLine}
      </div>

      ${overHtml}
      ${perfCard}
      ${innTabs}

      <div class="bc-grid">
        ${batterCard}
        <div class="bc-grid-right">
          ${bowlerCard}
        </div>
        ${commCard}
      </div>
    </div>`;
}

/* ═══════════════ POST-RENDER BOOT ═══════════════════════════════════════════
   Called by app.js after broadcastView() is painted into #view.           */
export function mountBroadcast(id) {
  /* Start kinetic mesh */
  const mesh = document.getElementById('bc-mesh');
  startMesh(mesh);

  /* Seed prev state so first real update knows the baseline */
  const row = snaps().find(x => x.id === id);
  if (row) {
    const inn = [...row.snap.innings].reverse().find(i => i.live) || row.snap.innings.at(-1);
    if (inn) _prev.set(id, {runs:inn.runs, wickets:inn.wickets, striker:inn.striker, recentLen:inn.recent.length});
  }

  /* Roll all digits */
  initRolls(document.getElementById('view'));
}

/* ═══════════════ IN-PLACE PATCH ═════════════════════════════════════════════
   Called instead of a full repaint when data changes.
   Returns true if the patch succeeded (avoids full repaint).              */
export function patchBroadcast(id) {
  const root = document.getElementById('view');
  if (!root) return false;

  const row = snaps().find(x => x.id === id);
  if (!row) return false;

  /* Re-render into a scratch element */
  const tmp = document.createElement('div');
  tmp.innerHTML = broadcastView(id);

  const live = [...root.querySelectorAll('[data-k]')];
  const next = [...tmp.querySelectorAll('[data-k]')];

  if (!live.length || live.length !== next.length ||
      live.some((el, i) => el.dataset.k !== next[i].dataset.k)) {
    return false; /* structure changed — needs full paint */
  }

  next.forEach((n, i) => {
    const o = live[i];
    if (o.dataset.roll != null) {
      if (o.dataset.roll !== n.dataset.roll) setRoll(o, n.dataset.roll);
    } else if (o.dataset.sig !== n.dataset.sig) {
      o.innerHTML    = n.innerHTML;
      o.dataset.sig  = n.dataset.sig;
      o.classList.remove('upd');
      void o.offsetWidth;
      o.classList.add('upd');
    }
  });

  /* Trigger event effects */
  reactToUpdate(id, row.snap);
  return true;
}
