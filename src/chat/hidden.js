// Block / ignore for people Nookara can't block: local accounts on Ember homeservers, accounts from other homeservers,
// Rotur and originChats accounts. Nobody is told and no server knows: it's a list on this device that hides them here.
// Nookara accounts (nookara.cc ones signed in from their own homeserver too) use Nookara's own Block / Ignore instead.
// Pure apart from localStorage, so the node tests load it.
import { faceId } from '../compat.js';

// every name this person goes by in the list. inst: the server they're seen on; domain: its homeserver's, when known
export function hiddenKeys(u, inst, domain) {
  if (!u || u.webhook || u.bridge || u.system || u.id == null || faceId(u)) return [];
  if (u.kind === 'remote') return [String(u.id)];
  if (u.kind !== 'local') return [];
  const here = inst ? `${inst}|${u.id}` : null;
  return [domain ? `${u.id}@${domain}` : null, here].filter(Boolean); // (the first is how other homeservers name them)
}
export const hiddenEntry = (list, u, inst, domain) => {
  if (!list?.length) return null;
  const keys = hiddenKeys(u, inst, domain);
  return keys.length ? list.find(e => keys.includes(e.key) || keys.includes(e.alt)) || null : null;
};
// the Nookara username behind a nookara.cc account that signed in from its own homeserver ("nat@nookara.cc" -> "nat")
export const nookaraName = u => String(u?.username || '').replace(/@nookara\.cc$/i, '');

export function readHidden(key) {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter(e => e && typeof e.key === 'string' && (e.mode === 'block' || e.mode === 'ignore')) : []; } catch { return []; }
}
export function writeHidden(key, list) { try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* private mode: lasts until the page closes */ } }
// the list with this person blocked / ignored (mode), or taken off it (null)
export function setHiddenIn(list, u, inst, domain, mode) {
  const keys = hiddenKeys(u, inst, domain);
  if (!keys.length) return list;
  const rest = list.filter(e => !keys.includes(e.key) && !keys.includes(e.alt));
  return mode ? [...rest, { key: keys[0], ...(keys[1] ? { alt: keys[1] } : {}), mode, name: String(u.username || ''), pfp: u.pfp || null, at: Date.now() }] : rest;
}
