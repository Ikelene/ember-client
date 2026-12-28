// Slowmode (PROTOCOL 6.13): how long until I may send in a channel again. The server is what enforces it; this only keeps the
// wait so the message box can show it. No imports (the node tests read it).
export const SLOWMODE_CHOICES = [0, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21600];
const until = new Map(); // channel cid -> when I may send there again
const subs = new Set();
const emit = () => subs.forEach(f => f());
export const subscribeSlowmode = f => { subs.add(f); return () => subs.delete(f); };
export function holdFor(cid, ms, now = Date.now()) { if (cid && ms > 0) { until.set(cid, now + ms); emit(); } }
export function release(cid) { if (until.delete(cid)) emit(); }
export const waitLeft = (cid, now = Date.now()) => Math.max(0, (until.get(cid) || 0) - now);
// "30 seconds", "5 minutes", "1 hour"
export function slowLabel(seconds) {
  const [n, unit] = seconds >= 3600 && seconds % 3600 === 0 ? [seconds / 3600, 'hour'] : seconds >= 60 && seconds % 60 === 0 ? [seconds / 60, 'minute'] : [seconds, 'second'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}
// what's left, as a clock: 0:09, 4:00, 1:00:00
export function countdown(ms) {
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = x => String(x).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
