// Requests in the Inbox: people waiting for an answer get a card with Accept and Decline, so the notification that says
// the same thing isn't listed next to it. No React here (test/inbox-requests.test.js).
export const isRequestNotif = n => n?.kind === 'friend_request' || n?.kind === 'dm_request';
const low = v => String(v ?? '').trim().toLowerCase();
// who a request notification is about: 'f:<name>' | 'r:<id>' (someone on another homeserver) | 'd:<name>' | null when it doesn't say
export function requestKey(n) {
  if (n?.kind === 'friend_request') {
    const id = n.data?.from_id, name = n.data?.from_username || n.actor?.username;
    return id ? `r:${id}` : name ? `f:${low(name)}` : null;
  }
  if (n?.kind === 'dm_request') { const m = /^@(\S+) wants to message you/.exec(String(n.body || '')); return m ? `d:${low(m[1])}` : null; }
  return null;
}
// what a message request card says under the name: the last message they sent with it (encrypted ones can't be read here)
export function dmRequestLine(r) {
  const n = Number(r?.messages) || 0;
  if (!n) return '';
  if (r.preview) return String(r.preview).replace(/\s+/g, ' ').trim().slice(0, 140) + (n > 1 ? ` (${n} messages)` : '');
  return n === 1 ? 'Sent you a message' : `Sent you ${n} messages`;
}
// everyone waiting, newest first: friends = /friends/requests incoming, dms = /account/dm-requests requests, far = the home's own list
export function requestCards({ friends = [], dms = [], far = [] }) {
  const at = v => { const t = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };
  return [
    ...friends.map(r => ({ key: `f:${low(r.from_username)}`, kind: 'friend', id: r.id, name: r.from_username, pfp: r.pfp_url || null, at: at(r.created_at) })),
    ...far.map(r => ({ key: `r:${r.id}`, kind: 'far', id: r.id, person: r, pfp: r.pfp || null, note: r.message || '', at: at(r.since) })),
    ...dms.map(r => ({ key: `d:${low(r.username)}`, kind: 'dm', id: r.id, name: r.username, pfp: r.pfp || null, at: at(r.created_at), note: dmRequestLine(r) })),
  ].sort((a, b) => b.at - a.at);
}
// notifications -> { list: the ones to show as notifications, done: ids of request ones whose request was answered already }
// cards: null while the requests haven't loaded (nothing is called answered then). asked: the ids that were there when they were asked for
export function splitNotifs(notifs, cards, asked = new Set()) {
  const waiting = cards && new Set(cards.map(c => c.key)), list = [], done = [];
  for (const n of notifs || []) {
    const k = isRequestNotif(n) ? requestKey(n) : null;
    if (!k) { list.push(n); continue; }
    if (waiting && !waiting.has(k) && asked.has(String(n.id))) done.push(n.id);
  }
  return { list, done };
}
