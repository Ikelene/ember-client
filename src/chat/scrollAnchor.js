// Keeps a conversation still while things above or below grow (pictures, embeds, older messages, edits).
// At the bottom: stay at the bottom. Reading further up: the message in the middle of the screen is held, so what loads above
// it expands upwards and what loads below it expands downwards. (The idea is the originChats client's, by Mistium.)
// The browser's own scroll anchoring is off for the list (chat.css): it holds the top row, Safari has none, and two would fight.

const NEAR = 60; // px from the end that still counts as being there
const anchors = new WeakMap(); // the scrolling element -> its anchor

// the first row that ends at or below y (rows are in order, top to bottom)
export function rowIndexAt(rows, y) {
  let lo = 0, hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].getBoundingClientRect().bottom < y) lo = mid + 1; else hi = mid;
  }
  return lo;
}

// where a row is laid out: one that just came in is still sliding up into its place
const boxOf = row => {
  const r = row.getBoundingClientRect(), t = getComputedStyle(row).transform;
  const y = t && t !== 'none' ? new DOMMatrixReadOnly(t).m42 : 0;
  return { top: r.top - y, bottom: r.bottom - y, height: r.height };
};

// el: what scrolls, content: what's in it, column: what the rows are in (it may be mid-glide, so rows are measured against it)
export function createScrollAnchor({ el, content, column }) {
  const rows = column.getElementsByClassName('vc-msg');
  let stick = true;  // following the newest message
  let follows = true; // false: the end of the list isn't the newest message (a window of older ones)
  let held = [];     // the middle row, then its neighbours (in case it gets deleted): { row, edge, at }
  let top = el.scrollTop;
  let glide = null;  // a smooth scroll on its way somewhere: { stop }

  const left = () => el.scrollHeight - el.scrollTop - el.clientHeight;
  const inside = () => (column.offsetParent === content ? column.offsetTop : column.offsetTop - content.offsetTop); // (where the column is laid out in it)
  const base = () => content.getBoundingClientRect().top + inside() - el.getBoundingClientRect().top - column.getBoundingClientRect().top;
  const write = y => { if (Math.abs(el.scrollTop - y) >= 0.5) el.scrollTop = y; top = el.scrollTop; };
  const toEnd = () => write(el.scrollHeight - el.clientHeight);

  function capture() {
    top = el.scrollTop;
    held = [];
    if (stick || !rows.length) return;
    const b = base(), mid = el.clientHeight / 2, i = rowIndexAt(rows, mid - b);
    for (const row of [rows[i], rows[i + 1], rows[i - 1], rows[i + 2], rows[i - 2]]) {
      if (!row) continue;
      const r = boxOf(row);
      const edge = r.top + b < mid ? 'bottom' : 'top'; // a row that starts above the middle grows upwards
      held.push({ row, edge, at: r[edge] + b });
    }
  }
  // put everything back where it was, after the layout changed
  function hold() {
    if (glide) return;
    if (stick) { toEnd(); return; }
    const a = held.find(x => column.contains(x.row));
    if (!a) { capture(); return; }
    // scrolling that no scroll event has told about yet is the reader's own, unless the list got shorter and the browser cut it off
    const moved = el.scrollTop - top, cut = moved < 0 && left() < 1;
    const off = boxOf(a.row)[a.edge] + base() - (a.at - (cut ? 0 : moved));
    if (Math.abs(off) >= 0.5) write(el.scrollTop + off);
    capture();
  }
  // a scroll event: ours, the reader's, or the browser's
  function scrolled() {
    if (glide) { top = el.scrollTop; return; }
    const up = el.scrollTop < top - 1;
    if (stick) {
      const l = left();
      if (up && l < 8) return; // (a nudge; a slow scroll up adds up until it counts)
      if (!up) { if (l >= 1) toEnd(); else top = el.scrollTop; return; } // (the list grew: that isn't leaving the bottom)
      stick = false;
      capture();
      return;
    }
    hold();
    stick = follows && left() < (up ? 8 : NEAR);
    if (stick) held = [];
  }
  // scroll to a place that is worked out again at the end, since things load on the way
  function go(where, { smooth = false, end = false } = {}) {
    glide?.stop();
    stick = false;
    let t = null;
    const events = [];
    const stop = () => { clearTimeout(t); for (const [n, f] of events) el.removeEventListener(n, f); glide = null; };
    const land = () => {
      stop();
      write(Math.max(0, where()));
      stick = follows && (end || left() < 1);
      capture();
    };
    if (!smooth) { land(); return; }
    const from = Date.now();
    const ended = () => { if (Date.now() - from > 100 || Math.abs(el.scrollTop - where()) < 2) land(); }; // (an early one is from the scroll before this)
    const quit = () => { stop(); el.scrollTo({ top: el.scrollTop, behavior: 'instant' }); capture(); }; // the reader took over
    events.push(['wheel', quit], ['touchstart', quit], ['pointerdown', quit], ['scrollend', ended]);
    t = setTimeout(land, 1200); // (Safari has no scrollend)
    for (const [n, f] of events) el.addEventListener(n, f, { passive: true });
    glide = { stop };
    el.scrollTo({ top: Math.max(0, where()), behavior: 'smooth' });
    if (Math.abs(el.scrollTop - Math.min(Math.max(0, where()), el.scrollHeight - el.clientHeight)) < 1) land(); // already there: no scrollend comes
  }
  const end = () => el.scrollHeight - el.clientHeight;

  const api = {
    get stuck() { return stick; },
    follow(on) { follows = on; if (!on && stick) { stick = false; capture(); } },
    hold, scrolled,
    toBottom({ smooth = false } = {}) {
      if (!smooth) { glide?.stop(); stick = true; held = []; toEnd(); return; }
      el.scrollTop = Math.max(el.scrollTop, el.scrollHeight - el.clientHeight * 3); // from far up: start close to the end
      go(end, { smooth, end: true });
    },
    // at: px from the top of the list, or the middle of it
    toRow(row, { smooth = false, at = null } = {}) {
      go(() => {
        const r = boxOf(row), y = r.top + base();
        return el.scrollTop + y - (at ?? Math.max(0, (el.clientHeight - r.height) / 2));
      }, { smooth });
    },
    destroy() { glide?.stop(); anchors.delete(el); },
  };
  anchors.set(el, api);
  return api;
}

// go to a message that is on the page, from anywhere (pins, replies, search): it stays there while things around it load
export function scrollToMessage(row, { smooth = false } = {}) {
  const a = anchors.get(row.closest('.vc-scroll'));
  if (a) a.toRow(row, { smooth }); else row.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
}
