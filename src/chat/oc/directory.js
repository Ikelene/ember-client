// Discover's originChats section: originChats' own public directory, cut down to the servers that take accounts from other
// platforms. The directory doesn't say which do, so each one is asked (its first frame lists what it can do, no sign-in).
import { readHandshake } from './client.js';
import { federates, infoFrom } from './map.js';

const LIST = 'https://discovery.host.originchats.com/api/servers?mine=false&limit=200&offset=0';
const KEEP = 5 * 60e3, AT_ONCE = 6, TIMEOUT = 6000;
let cache = null; // { at, rows }

const originOf = r => { // (its WebSocket address, else its web one; only public https ones)
  for (const v of [r?.websocket_url, r?.url]) {
    try { const u = new URL(String(v).replace(/^ws/i, 'http')); if (u.protocol === 'https:') return u.origin; } catch { /* next */ }
  }
  return null;
};
export const rowFrom = (r, origin, hs) => {
  const info = infoFrom(hs, origin);
  return {
    key: origin, origin, host: origin.replace('https://', ''), info, name: info.name, icon_url: info.icon_url, banner_url: info.banner_url, join_policy: info.community.join_policy,
    description: String(r.description || '').slice(0, 400), tags: (Array.isArray(r.tags) ? r.tags : String(r.tags || '').split(',')).map(t => String(t).trim()).filter(Boolean).slice(0, 8), owner: info.oc.owner,
  };
};
// onRows(rows): called as servers answer. -> the whole list
export async function loadOcDirectory(onRows = () => {}, { fetch: get = fetch, hello = o => readHandshake(o, undefined, TIMEOUT), now = Date.now } = {}) {
  if (cache && now() - cache.at < KEEP) { onRows(cache.rows); return cache.rows; }
  const r = await get(LIST, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('request_failed');
  const list = (await r.json())?.servers;
  if (!Array.isArray(list)) throw new Error('request_failed');
  const queue = [...new Map(list.map(s => [originOf(s), s]).filter(([o]) => o))], order = queue.map(([o]) => o);
  let rows = [];
  const run = async () => {
    for (let next; (next = queue.shift());) {
      const [origin, s] = next, hs = await hello(origin).catch(() => null); // (down: not shown)
      if (!hs || !federates(hs)) continue;
      rows = [...rows, rowFrom(s, origin, hs)].sort((a, b) => order.indexOf(a.origin) - order.indexOf(b.origin));
      onRows(rows);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, run));
  cache = { at: now(), rows };
  return rows;
}
export const forgetOcDirectory = () => { cache = null; };
export const filterOc = (rows, q) => { const w = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); return rows.filter(r => { const t = [r.name, r.host, r.description, ...r.tags].join(' ').toLowerCase(); return w.every(x => t.includes(x)); }); };
