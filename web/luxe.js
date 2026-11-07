/* luxe.js — presentation-only enhancements (rev 2.5). No business logic, no data access.
   1. Horizontally scrolling rows (tab strips, wide tables, carousels) get edge fades that
      appear only while there is more to scroll, and the active tab is centred on arrival.
   2. Everything is idempotent and re-applied when a page re-renders. */

const SCROLLERS = '.seg, .vseg, .tscroll, .hscroll';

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
