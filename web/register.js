/* register.js — Public team registration page.
   Route: #/v/register
   No authentication needed. Submits to Supabase via phccl_submit_registration RPC.
   Also handles #/v/register/status?id=<uuid> for confirming submission.        */
import {esc, icon, friendlyErr} from './util.js';
import {cloudReady} from './cloud.js';
import {submitRegistration} from './cloud.js';

/* ── Page renderer ─────────────────────────────────────────────────────────── */
export function registerPage(arg) {
  /* Status confirmation after submission */
  if (arg === 'done') return donePage();

  const offline = !cloudReady();

  return `
  <div class="reg-root">
    <a class="bc-crumb" href="#/v/live">${icon('back')}Back to live scores</a>

    <div class="reg-hero">
      <span class="eyebrow">Join the league</span>
      <h1>Register your team</h1>
      <p class="muted">Fill in the form below. The league admin will review your application and get in touch.</p>
    </div>

    ${offline ? `<div class="banner warn" style="margin:0 0 16px">${icon('info')}<div><b>League not connected</b><small>Registrations can only be submitted when the scorer app is online and cloud sync is set up.</small></div></div>` : ''}

    <div class="reg-grid">
      <!-- ── Registration form ── -->
      <div class="reg-form-col">
        <form class="card form reg-form" id="regForm" autocomplete="off" novalidate>
          <h2 style="margin:0 0 4px">Team details</h2>
          <p class="muted mini">All fields marked * are required.</p>

          <label for="rf-team">Team name *</label>
          <input id="rf-team" name="teamName" maxlength="60" placeholder="e.g. Rajpur Rockets" required>

          <label for="rf-captain">Captain / contact person *</label>
          <input id="rf-captain" name="captain" maxlength="80" placeholder="Full name" required>

          <label for="rf-contact">Email or WhatsApp number *</label>
          <input id="rf-contact" name="contact" maxlength="80" placeholder="rahul@example.com or +91 98xxx" required>

          <label for="rf-city">City / area *</label>
          <input id="rf-city" name="city" maxlength="60" placeholder="e.g. Lucknow, UP" required>

          <label for="rf-players">Players (one per line) <small>optional</small></label>
          <textarea id="rf-players" name="playersRaw" rows="7"
            placeholder="Rohit Kumar&#10;Aman Singh&#10;Priya Verma&#10;…"></textarea>

          <label for="rf-notes">Any other information <small>optional</small></label>
          <textarea id="rf-notes" name="notes" rows="3"
            placeholder="Preferred match days, ground, kit colour…"></textarea>

          <p class="mini warn" id="regErr" hidden></p>

          <div class="sheet-actions" style="padding:0;margin-top:8px">
            <button class="btn primary" type="submit" id="regSubmit" ${offline ? 'disabled' : ''}>
              ${icon('check')} Submit registration
            </button>
          </div>
        </form>
      </div>

      <!-- ── Info sidebar ── -->
      <div class="reg-info-col">
        <div class="card reg-info-card">
          <h3>${icon('info','reg-ic')} How it works</h3>
          <ol class="reg-steps">
            <li>Fill in the form and submit.</li>
            <li>The league admin reviews your application — usually within 24 hours.</li>
            <li>Once approved, your team is added to the league and you'll get a scorer account.</li>
            <li>You can then view your fixtures, manage your squad, and track stats.</li>
          </ol>
        </div>
        <div class="card reg-info-card">
          <h3>${icon('users','reg-ic')} Who can register</h3>
          <p class="muted">Any team that plays in this league. Registration is free. The admin decides the final player list and match schedule.</p>
        </div>
        <div class="card reg-info-card">
          <h3>${icon('lock','reg-ic')} Your data</h3>
          <p class="muted">Player names and contact info are only visible to the league admin. They are never shown publicly on the scoreboard.</p>
        </div>
      </div>
    </div>
  </div>`;
}

function donePage() {
  return `
  <div class="reg-root">
    <a class="bc-crumb" href="#/v/live">${icon('back')}Back to live scores</a>
    <div style="max-width:480px;margin:40px auto 0;text-align:center">
      <div style="font-size:56px;margin-bottom:12px">🏏</div>
      <h1>Registration submitted!</h1>
      <p class="muted">The league admin will review your application and get back to you at the contact you provided.</p>
      <div style="margin-top:24px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <a class="btn primary" href="#/v/live">${icon('radio')} Watch live scores</a>
        <a class="btn" href="#/v/register">Register another team</a>
      </div>
    </div>
  </div>`;
}

/* ── Mount: wire up the form after paint ─────────────────────────────────── */
export function mountRegister() {
  const form = document.getElementById('regForm');
  if (!form) return;

  form.onsubmit = async e => {
    e.preventDefault();
    const err = document.getElementById('regErr');
    const btn = document.getElementById('regSubmit');
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = 'Submitting…';

    const d = Object.fromEntries(new FormData(form));
    /* Parse player list */
    const players = String(d.playersRaw || '')
      .split(/\r?\n|,/)
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => ({name: s}));

    try {
      await submitRegistration({
        teamName: d.teamName?.trim(),
        captain:  d.captain?.trim(),
        contact:  d.contact?.trim(),
        city:     d.city?.trim(),
        players,
        notes:    d.notes?.trim() || ''
      });
      location.hash = '#/v/register/done';
    } catch (ex) {
      err.textContent = friendlyErr(ex.message) || 'Submission failed. Please try again.';
      err.hidden = false;
      btn.disabled = false;
      btn.innerHTML = `${icon('check')} Submit registration`;
    }
  };
}
