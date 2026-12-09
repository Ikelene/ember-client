// The controls an app puts on my status (activity.ui, the same parts as dynamic channels, PROTOCOL 18.4). No imports (the node tests read it).
const INPUTS = new Set(['input', 'number', 'slider', 'toggle', 'select', 'radio', 'checkboxes', 'duration', 'datetime']);
const freeInputs = nodes => (nodes || []).some(n => INPUTS.has(n.type) || (n.type !== 'form' && freeInputs(n.children)));
export const MAX_QUICK = 3;
// { quick, rest }: the first buttons with an icon sit on the row itself as little icon buttons (play, skip...), the rest is behind the arrow.
// A button that sends what's filled in next to it stays with those inputs.
export function splitUi(nodes) {
  const quick = [], rest = [], filled = freeInputs(nodes);
  for (const n of nodes || []) (n.type === 'button' && n.icon && n.style !== 'link' && (n.submit === false || !n.id || !filled) && quick.length < MAX_QUICK ? quick : rest).push(n);
  return { quick, rest };
}
// where a song is now (ms): progress is what the app said, at progress_at; without those it is counted from `since`
export function playhead(a, now) {
  const duration = Number(a.duration) || 0, sampled = Number(a.progress), at = Number(a.progress_at);
  if (!duration) return 0;
  const p = a.paused ? sampled || 0 : Number.isFinite(sampled) && at > 0 ? sampled + Math.max(0, now - at) : now - Number(a.since || now);
  return Math.min(duration, Math.max(0, p));
}
// which app sent it ("via Spotify"); never for games - "Playing via Bonfire" / "via Discord RPC" only named the desktop app
export const viaApp = a => (a.app && a.app !== a.name && a.type !== 'custom' && (a.type || 'playing') !== 'playing' ? a.app : '');
// the line under an activity's name
export const activityLine = (a, verb) => a.details || a.state || (a.type === 'custom' ? a.app || '' : [verb || 'Playing', viaApp(a) ? `via ${viaApp(a)}` : ''].filter(Boolean).join(' '));
