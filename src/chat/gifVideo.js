// Klipy GIFs play as the .mp4 Klipy made of them (a fraction of the size, smoother). The .mp4's name is random, so Nookara is asked
// which one goes with a GIF (GET /chat/gifs/videos, it keeps the pairs it handed out). Asked in batches, remembered for the session.
import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';

export const KLIPY_GIF = /^https:\/\/static\.klipy\.com\/[\w/.-]{1,400}\.(?:gif|webp)$/i;
const known = new Map(); // gif url -> mp4 url | null (none)
const waiting = new Map(); // gif url -> [resolve]
let timer = null;

function flush() {
  timer = null;
  const urls = [...waiting.keys()].slice(0, 50);
  const ask = new Map(urls.map(u => [u, waiting.get(u)]));
  urls.forEach(u => waiting.delete(u));
  if (waiting.size) timer = setTimeout(flush, 0);
  const q = urls.map(u => `u=${encodeURIComponent(u)}`).join('&');
  apiFetch(`/chat/gifs/videos?${q}`).then(d => d?.videos || {}).catch(() => ({})).then(videos => {
    for (const [u, done] of ask) { const v = typeof videos[u] === 'string' ? videos[u] : null; known.set(u, v); done.forEach(f => f(v)); }
  });
}
// the mp4 for a GIF: a promise of the url, or null when there is none
export function gifVideo(url) {
  if (!KLIPY_GIF.test(String(url || ''))) return Promise.resolve(null);
  if (known.has(url)) return Promise.resolve(known.get(url));
  return new Promise(ok => {
    waiting.set(url, [...(waiting.get(url) || []), ok]);
    if (!timer) timer = setTimeout(flush, 30);
  });
}
export const knownGifVideo = url => known.get(url) || null;
export const rememberGifVideo = (gif, mp4) => { if (gif && mp4) known.set(gif, mp4); };
// undefined while asking, then the mp4 url or null
const now = url => (KLIPY_GIF.test(String(url || '')) ? (known.has(url) ? known.get(url) : undefined) : null);
export function useGifVideo(url) {
  const [got, setGot] = useState(() => ({ url, v: now(url) }));
  const v = got.url === url ? got.v : now(url); // (another GIF: what's known about that one)
  useEffect(() => {
    let live = true;
    if (now(url) === undefined) gifVideo(url).then(x => { if (live) setGot({ url, v: x }); });
    else setGot({ url, v: now(url) });
    return () => { live = false; };
  }, [url]);
  return v;
}
// "name.gif" -> "name.mp4"
export const asMp4Name = name => (String(name || 'gif').replace(/\.(gif|webp)$/i, '') || 'gif') + '.mp4';
