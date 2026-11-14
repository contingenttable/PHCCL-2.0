/* luxe.js — presentation-only enhancements (rev 2.5). No business logic, no data access.
   1. Horizontally scrolling rows (tab strips, wide tables, carousels) get edge fades that
      appear only while there is more to scroll, and the active tab is centred on arrival.
   2. Everything is idempotent and re-applied when a page re-renders. */

const SCROLLERS = 'div.seg, .vseg, .tscroll, .hscroll, .pchips';

function sync(el) {
  const max = el.scrollWidth - el.clientWidth;
  el.dataset.lxL = max > 2 && el.scrollLeft > 2 ? '1' : '0';
  el.dataset.lxR = max > 2 && el.scrollLeft < max - 2 ? '1' : '0';
}

function centreActive(el) {
  const on = el.querySelector('button.on, [aria-selected="true"]');
  if (!on || el.scrollWidth <= el.clientWidth + 2) return;
  el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2);
}

function enhance(root = document) {
  root.querySelectorAll(SCROLLERS).forEach((el) => {
    if (!el.dataset.lx) {
      el.dataset.lx = '1';
      el.addEventListener('scroll', () => sync(el), { passive: true });
      if (window.ResizeObserver) new ResizeObserver(() => sync(el)).observe(el);
      if (el.matches('.seg, .vseg')) centreActive(el);
    }
    sync(el);
  });
}

let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; enhance(); });
}

const view = document.getElementById('view');
if (view) {
  new MutationObserver(schedule).observe(view, { childList: true, subtree: true });
  addEventListener('resize', schedule, { passive: true });
  schedule();
}

export { enhance, sync };

/* ══════════════════════════════════════════════════════════════════════
   LUXE ULTRA (rev 2.7) — pointer spotlight, 3-D tilt, ripples, scroll reveal,
   count-up numbers, scroll progress and a smooth theme cross-fade.
   Presentation only: no data access, every effect is skipped for
   prefers-reduced-motion, and touch devices only get what suits touch.
   ══════════════════════════════════════════════════════════════════════ */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;

/* 1 · spotlight + tilt (mouse / pen only) */
if (!reduce && fine) {
  const SPOT = '.card, .vcard, .act-tile, .set-card, .tcard, .pcd, .perf';
  const TILT = '.tcard, .pcd, .vt-hero, .banner-p';
  let raf = 0, ev = null;
  addEventListener('pointermove', (e) => { ev = e; if (!raf) raf = requestAnimationFrame(() => {
    raf = 0; const t = ev.target; if (!(t instanceof Element)) return;
    const s = t.closest(SPOT);
    if (s) { const r = s.getBoundingClientRect(); s.style.setProperty('--mx', (ev.clientX - r.left) + 'px'); s.style.setProperty('--my', (ev.clientY - r.top) + 'px'); s.dataset.lxSpot = '1'; }
    const k = t.closest(TILT);
    if (k) { const r = k.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width - .5, py = (ev.clientY - r.top) / r.height - .5, max = k.matches('.banner-p, .vt-hero') ? 1.6 : 4;
      k.style.setProperty('--ry', (px * max * 2).toFixed(2) + 'deg'); k.style.setProperty('--rx', (-py * max * 2).toFixed(2) + 'deg'); k.classList.add('lx-tilt'); }
  }); }, { passive: true });
  addEventListener('pointerout', (e) => { const k = e.target instanceof Element && e.target.closest('.lx-tilt'); if (k && !k.contains(e.relatedTarget)) { k.style.removeProperty('--rx'); k.style.removeProperty('--ry'); } }, { passive: true });
}

/* 2 · tactile ripple on buttons */
if (!reduce) {
  addEventListener('pointerdown', (e) => {
    const h = e.target instanceof Element && e.target.closest('.btn, .pk, .seg button, .act-tile');
    if (!h || h.disabled) return;
    const cs = getComputedStyle(h); if (cs.position === 'static') h.style.position = 'relative';
    const r = h.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, s = document.createElement('span');
    s.className = 'lx-rip'; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    h.classList.add('lx-rip-host'); h.appendChild(s); s.addEventListener('animationend', () => s.remove(), { once: true });
  }, { passive: true });
}

/* 3 · scroll reveal for content below the fold + 4 · count-up for stat numbers */
const REVEAL = '.card, .vcard, .tcard, .act-tile, .set-card, .pcd, .vtile, .tile';
const io = !reduce && 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
  es.forEach((e) => { if (!e.isIntersecting) return; io.unobserve(e.target); e.target.classList.add('lx-in'); setTimeout(() => e.target.classList.remove('lx-pre', 'lx-in'), 950); const n = e.target.querySelector?.('.tv'); if (n) countUp(n); else if (e.target.matches?.('.tv')) countUp(e.target); });
}, { rootMargin: '0px 0px -6% 0px', threshold: .08 }) : null;

function countUp(n) {
  if (n.dataset.lxCnt) return; n.dataset.lxCnt = '1';
  const raw = n.textContent.trim();
  if (!/^\d{1,5}(\.\d{1,2})?%?$/.test(raw)) return;
  const pct = raw.endsWith('%'), num = parseFloat(raw), dec = (raw.split('.')[1] || '').replace('%', '').length;
  if (!(num > 0)) return;
  const t0 = performance.now(), D = 700;
  const step = (t) => { const p = Math.min(1, (t - t0) / D), v = num * (1 - Math.pow(1 - p, 3)); n.textContent = v.toFixed(dec) + (pct ? '%' : ''); if (p < 1) requestAnimationFrame(step); else n.textContent = raw; };
  n.textContent = (0).toFixed(dec) + (pct ? '%' : ''); requestAnimationFrame(step);
}

function reveal() {
  const v = document.getElementById('view'); if (!v || v.hasAttribute('data-stable')) return; // live refreshes must not replay
  const vh = innerHeight;
  v.querySelectorAll(REVEAL).forEach((el) => {
    if (el.dataset.lxR) return; el.dataset.lxR = '1';
    const top = el.getBoundingClientRect().top;
    if (top < vh * .92) { const n = el.matches('.tv') ? el : el.querySelector('.tv'); if (n) countUp(n); return; } // already on screen
    if (io) { el.classList.add('lx-pre'); io.observe(el); }
  });
}
if (!reduce && view) { new MutationObserver(() => requestAnimationFrame(reveal)).observe(view, { childList: true, subtree: true }); requestAnimationFrame(reveal); }

/* 5 · scroll progress hairline in the top bar */
{ let q = 0; addEventListener('scroll', () => { if (q) return; q = requestAnimationFrame(() => { q = 0; const m = root.scrollHeight - innerHeight; root.style.setProperty('--sp', m > 40 ? Math.min(1, scrollY / m).toFixed(3) : 0); }); }, { passive: true }); }

/* 6 · theme cross-fade */
addEventListener('click', (e) => {
  if (reduce || !(e.target instanceof Element) || !e.target.closest('[data-act=themetoggle], [data-act=theme]')) return;
  root.classList.add('lx-theme'); setTimeout(() => root.classList.remove('lx-theme'), 520);
}, true);
