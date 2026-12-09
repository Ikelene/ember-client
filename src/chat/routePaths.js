// Clean addresses on ember.nookara.cc (Nat 2026-12-09: "can we clean up the URL?").
// Ember thinks in its #/ routes (store.js hashFor / readHash); on its own host the address bar shows them as paths under /app:
//   #/home                                         /app/home
//   #/i/https%3A%2F%2Fchat.nookara.cc               /app/chat.nookara.cc
//   #/i/https%3A%2F%2Fchat.nookara.cc/s/<sid>/<cid> /app/chat.nookara.cc/<sid>/<channel name, or its id>[/<message id>]
//   #/i/https%3A%2F%2Fchat.nookara.cc/invite/<code> /app/chat.nookara.cc/invite/<code>
//   #/dm/<name>, #/g/<room>, #/s/..., #/notes ...   /app/dm/<name>, /app/g/<room>, /app/s/..., /app/notes ...
// Anything else (sign-in callbacks, #/invite?u=..., an http:// dev server) stays a #/ route after /app.
// The homepage (/) sends an old ember.nookara.cc/#/... link on to /app#/..., which Ember then shows the clean way.
// No React and no store, so it can be tested.
export const APP = '/app';
// first path parts that are Ember's own routes, not a server's host
const OWN = new Set(['home', 's', 'dm', 'g', 'notes', 'modmail', 'invite', 'gift']);
const HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}(?::\d{1,5})?$|^localhost(?::\d{1,5})?$/i;
const SAFE = /^[^/?#\s]+$/;
// a channel id as homeservers make them (c + 10 hex); anything else in that place may be a channel's name
export const isChannelId = s => /^c[0-9a-f]{10}$/.test(String(s || ''));

// https://chat.nookara.cc -> chat.nookara.cc (only a plain https origin has a short form)
function hostOf(origin) {
  try {
    const u = new URL(origin);
    if (u.protocol !== 'https:' || u.username || u.password || (u.pathname && u.pathname !== '/') || u.search || u.hash) return null;
    return HOST.test(u.host) ? u.host.toLowerCase() : null;
  } catch { return null; }
}

// a #/ route -> the path to show. name(origin, sid, cid) may give the channel's name to show in place of its id
export function routeToPath(hash, name = null) {
  const h = String(hash || '');
  if (!h || h === '#' || h === '#/') return `${APP}/home`;
  if (!h.startsWith('#/') || /[?\s]/.test(h)) return `${APP}${h}`;
  const parts = h.slice(2).split('/');
  if (parts.some(p => !p || !SAFE.test(p))) return `${APP}${h}`;
  if (parts[0] === 'i' && parts[1]) {
    let origin; try { origin = decodeURIComponent(parts[1]); } catch { return `${APP}${h}`; }
    const host = hostOf(origin);
    if (!host) return `${APP}${h}`;
    const [, , a, b, c, d, ...more] = parts;
    if (more.length) return `${APP}${h}`;
    if (!a) return `${APP}/${host}`;
    if (a === 'invite' && b && !c) return `${APP}/${host}/invite/${b}`;
    if (a === 's' && b && b !== 'invite') {
      let shown = c;
      if (c && name) { const n = name(origin, b, c); if (n) shown = encodeURIComponent(n); }
      return `${APP}/${host}/${b}${c ? `/${shown}` : ''}${c && d ? `/${d}` : ''}`;
    }
    return `${APP}${h}`;
  }
  return OWN.has(parts[0]) ? `${APP}/${parts.join('/')}` : `${APP}${h}`;
}

// the path in the address bar -> the #/ route it stands for ('' for /app itself; null when it isn't Ember's)
export function pathToRoute(pathname) {
  const p = String(pathname || '');
  if (p !== APP && !p.startsWith(`${APP}/`)) return null;
  const parts = p.slice(APP.length).split('/').filter(Boolean);
  if (!parts.length) return '';
  if (OWN.has(parts[0])) return `#/${parts.join('/')}`;
  if (!HOST.test(parts[0])) return '';
  const inst = `#/i/${encodeURIComponent(`https://${parts[0].toLowerCase()}`)}`;
  const [, a, b, c, ...more] = parts;
  if (!a) return inst;
  if (a === 'invite') return b && !c ? `${inst}/invite/${b}` : inst;
  if (more.length) return inst;
  return `${inst}/s/${a}${b ? `/${b}` : ''}${b && c ? `/${c}` : ''}`;
}

// the channel to open for what's in the address bar (an id or a name): the channel list [{ cid, name }], cid(x) = the full id
// -> the matching channel's cid, or null when no channel has that id or (one) that name
export function channelFromRoute(seg, channels, cid) {
  if (!seg || !Array.isArray(channels)) return null;
  const byId = channels.find(c => c.cid === cid(seg));
  if (byId) return byId.cid;
  let name; try { name = decodeURIComponent(seg).toLowerCase(); } catch { return null; }
  const named = channels.filter(c => !c.forum_post && String(c.name || '').toLowerCase() === name);
  return named.length === 1 ? named[0].cid : null;
}
// a channel's name, when it can stand in for its id in the address: only one channel has it and it can't be read as an id
export function channelNameFor(channels, fullCid) {
  if (!Array.isArray(channels)) return null;
  const ch = channels.find(c => c.cid === fullCid);
  const n = String(ch?.name || '');
  if (!n || n.length > 64 || /[/?#%\s]/.test(n) || isChannelId(n)) return null;
  const same = channels.filter(c => String(c.name || '').toLowerCase() === n.toLowerCase());
  return same.length === 1 ? n : null;
}
