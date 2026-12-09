// originChats' GIF library (gifs.originchats.com, what their app's GIF picker uses) in Ember's GIF picker: the newest ones as a
// category, and matches at the top of a search. Its API answers every origin (CORS *), so the browser asks it directly, the way
// their own app does. A GIF is sent as its link (https://gifs.originchats.com/api/gif/<id>): Ember shows that link as the GIF
// (linkPatterns.js ocGif), and so does every originChats server, where an attachment would have to be copied first.
export const OC_GIFS = 'https://gifs.originchats.com';
const ID = /^[\w-]{1,80}$/;

// one GIF of theirs -> a picker tile (the shape Klipy's come in), or null
export function ocGifTile(g) {
  if (!g || typeof g !== 'object' || !ID.test(String(g.id || ''))) return null;
  const url = `${OC_GIFS}/api/gif/${g.id}`, n = v => (Number(v) > 0 && Number(v) < 10000 ? Math.round(Number(v)) : undefined);
  return { id: `oc:${g.id}`, url, preview: url, title: String(g.title || '').slice(0, 120) || 'GIF', width: n(g.width), height: n(g.height), oc: true, link: url };
}
const tiles = d => (d && d.ok !== false && Array.isArray(d.gifs) ? d.gifs.map(ocGifTile).filter(Boolean) : []);

// GET /api/gifs: { q?, sort: newest | likes | views, limit, offset } -> { gifs: [tiles], total }
export async function ocGifs({ q = '', sort = 'newest', limit = 30, offset = 0, signal, fetchImpl = globalThis.fetch } = {}) {
  const p = new URLSearchParams();
  if (q.trim()) p.set('q', q.trim().slice(0, 100));
  p.set('sort', sort); p.set('limit', String(limit));
  if (offset) p.set('offset', String(offset));
  const r = await fetchImpl(`${OC_GIFS}/api/gifs?${p}`, { signal: signal || AbortSignal.timeout(8000), headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('oc_gifs_failed');
  const d = await r.json();
  return { gifs: tiles(d), total: Number(d?.total) || 0 };
}
// the same, but never throws: nothing from them is never a reason for no GIFs at all
export const ocGifsOrNone = opts => ocGifs(opts).catch(() => ({ gifs: [], total: 0 }));

// a search's results: theirs first, then Klipy's (none twice)
export function mixGifs(oc, klipy) {
  const seen = new Set(), out = [];
  for (const g of [...(oc || []), ...(klipy || [])]) if (g && !seen.has(g.id)) { seen.add(g.id); out.push(g); }
  return out;
}
