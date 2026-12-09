// Phones: the channel list sits UNDER the conversation, and the conversation slides right to show it (Ikelene 2026-12-08, like
// the Discord / Fluxer apps). A swipe to the right anywhere on the conversation drags it open under your finger as you go, and
// a swipe to the left (on the peeking conversation or on the list) drags it shut. Letting go decides: past 40% of the way, or
// a quick flick, finishes the move; otherwise it springs back.
// The drawer position is --vc-dp on .vc (0 shut .. 1 open) while a finger is down; the rest of the time .vc.drawer decides
// (chat.css). Touch events, not pointer events: once a swipe is sideways its touchmove is cancelled, so the page doesn't
// scroll, and anything that scrolls sideways itself (code blocks, emoji rows) keeps its own swipe.
import { PHONE_MAX } from './phoneMax.js';

const PHONE = () => innerWidth <= PHONE_MAX;
const SKIP = 'input, textarea, select, [contenteditable="true"], video, audio, .vc-mp, .vc-panel, .vc-members, .vc-dm-side, .vc-results, .vc-swiping';
const OVERLAY = '.vc-modal-back, .vc-mv, .vc-mv-back, .vc-ctx, .vc-sheet-back, [aria-modal="true"]';

// an element between the target and the root that scrolls sideways (and could still go that way): its swipe, not ours
function scrollsSideways(el, root, dir) {
  for (let n = el; n && n !== root; n = n.parentElement) {
    if (n.scrollWidth <= n.clientWidth + 2) continue;
    const ox = getComputedStyle(n).overflowX;
    if (ox !== 'auto' && ox !== 'scroll') continue;
    if (dir > 0 ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1) return true;
  }
  return false;
}

export function initDrawerSwipe({ isOpen, open, close }) {
  let g = null; // the touch being followed
  const root = () => document.querySelector('.vc');
  const width = () => document.querySelector('.vc-left')?.getBoundingClientRect().width || 300;
  const set = p => root()?.style.setProperty('--vc-dp', String(Math.max(0, Math.min(1, p))));
  const end = () => { const r = root(); r?.classList.remove('vc-dragging'); r?.style.removeProperty('--vc-dp'); g = null; };

  const start = e => {
    g = null;
    if (!PHONE() || e.touches.length !== 1) return;
    const t = e.target instanceof Element ? e.target : null;
    const r = root();
    if (!t || !r || !r.contains(t) || t.closest(SKIP) || document.querySelector(OVERLAY)) return;
    const wasOpen = isOpen();
    // shut: only the conversation starts it. Open: the peeking conversation (its cover) or the list itself
    if (!wasOpen && !t.closest('.vc-main')) return;
    if (wasOpen && !t.closest('.vc-left, .vc-scrim, .vc-main')) return;
    const p = e.touches[0];
    g = { x: p.clientX, y: p.clientY, t: e.timeStamp, lx: p.clientX, lt: e.timeStamp, v: 0, axis: null, wasOpen, w: width(), target: t };
  };
  const move = e => {
    if (!g || e.touches.length !== 1) return;
    const p = e.touches[0];
    const dx = p.clientX - g.x, dy = p.clientY - g.y;
    if (!g.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      const sideways = Math.abs(dx) > Math.abs(dy) * 1.2;
      // shut + going right opens; open + going left shuts. Anything else (scrolling, a reply swipe to the left) isn't ours
      if (!sideways || (g.wasOpen ? dx > 0 : dx < 0) || scrollsSideways(g.target, root(), dx)) { g = null; return; }
      g.axis = 'x';
      root()?.classList.add('vc-dragging');
      document.activeElement?.blur?.(); // (the phone keyboard goes away, like the apps)
    }
    if (e.cancelable) e.preventDefault();
    const dt = e.timeStamp - g.lt;
    if (dt > 0) g.v = 0.8 * ((p.clientX - g.lx) / dt) + 0.2 * g.v; // px per ms, smoothed
    g.lx = p.clientX; g.lt = e.timeStamp;
    set((g.wasOpen ? 1 : 0) + dx / g.w);
  };
  const up = e => {
    if (!g) return;
    if (g.axis !== 'x') { g = null; return; }
    const dx = (e.changedTouches[0]?.clientX ?? g.lx) - g.x;
    const at = (g.wasOpen ? 1 : 0) + dx / g.w;
    const flick = Math.abs(g.v) > 0.35 ? Math.sign(g.v) : 0;
    const want = flick ? flick > 0 : at > (g.wasOpen ? 0.6 : 0.4);
    // the rest of the way animates from where the finger let go; --vc-dp holds the end until .vc.drawer has caught up with it
    const r = root();
    r?.classList.remove('vc-dragging');
    set(want ? 1 : 0);
    if (want && !isOpen()) open(); else if (!want && isOpen()) close();
    clearTimeout(up.timer);
    up.timer = setTimeout(() => { if (!g) r?.style.removeProperty('--vc-dp'); }, 360);
    g = null;
    // the tap that a finished swipe would otherwise turn into (a channel under the finger, the cover) doesn't happen
    const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, { capture: true }), 350);
  };

  addEventListener('touchstart', start, { passive: true });
  addEventListener('touchmove', move, { passive: false });
  addEventListener('touchend', up, { passive: true });
  addEventListener('touchcancel', end, { passive: true });
  return () => {
    end();
    removeEventListener('touchstart', start); removeEventListener('touchmove', move);
    removeEventListener('touchend', up); removeEventListener('touchcancel', end);
  };
}
