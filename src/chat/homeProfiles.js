// Profiles of people whose account is not on an Ember homeserver, asked where it lives: a Rotur account's from Rotur's public
// lookup (GET api.rotur.dev/v3/users/<id or name>, no login), someone else's on an originChats server from the profile address
// that server names for them. Everything in an answer is untrusted text. Pure: fetch comes in (the node tests load it).
import { ROTUR_DOMAIN } from './rotur.js';

const ROTUR_USERS = 'https://api.rotur.dev/v3/users/';
const TTL = 5 * 60 * 1000, MAX = 300, TIMEOUT = 10000;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
// a bio without the big gaps: a line with nothing you can see on it (invisible characters count as nothing) is empty, and of several
// empty lines in a row one stays
const BLANK = /^[\s\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]*$/u;
const bioText = v => str(v, 2000).split(/\r\n?|\n/).map(l => (BLANK.test(l) ? '' : l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
const https = v => { const s = str(v, 2000); try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; } };
const at = v => { const s = String(v || ''), i = s.lastIndexOf('@'); return i > 0 ? { name: s.slice(0, i), domain: s.slice(i + 1).toLowerCase() } : { name: s, domain: '' }; };

// someone (an author or member) with a Rotur account
export const isRoturPerson = who => !!who && !who.bot && who.kind === 'remote' && (who.domain || at(who.id).domain) === ROTUR_DOMAIN;
export const roturPage = name => `https://rotur.dev/@${encodeURIComponent(name)}`;
// where their profile is -> { url, rotur } | null
export function profileSource(who) {
  if (isRoturPerson(who)) { // (by id: names change. An id that is not Rotur's own shape was made up here, map.js)
    const id = at(who.id).name, key = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ? id : at(who.username).name;
    return key ? { url: ROTUR_USERS + encodeURIComponent(key), rotur: true } : null;
  }
  const url = who?.kind === 'remote' && !who.bot ? https(who.profile_url) : null;
  return url ? { url, rotur: false } : null;
}
// the answer -> what a profile card shows
export function readProfile(d, rotur) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || d.error) return null;
  const n = Number(d.created), created = n > 0 && n < 1e14 ? (n < 1e12 ? n * 1000 : n) : null, name = str(d.username, 64), accent = rotur ? str(d.theme?.accent, 9) : '';
  return {
    account_name: name, display_name: str(d.display_name, 80), pfp_url: https(d.pfp), banner_url: https(d.banner), bio: bioText(d.bio), pronouns: str(d.pronouns, 40),
    color: /^#[0-9a-f]{6}$/i.test(accent) ? accent : null, created_at: created, ...(rotur ? { rotur: true, page: name ? roturPage(name) : 'https://rotur.dev' } : {}),
  };
}

const cache = new Map(); // url -> { at, p: promise }
// -> the profile | null (nowhere to ask, not found, unreachable)
export function homeProfileOf(who, get = globalThis.fetch) {
  const src = profileSource(who);
  if (!src) return Promise.resolve(null);
  const hit = cache.get(src.url);
  if (hit && Date.now() - hit.at < TTL) return hit.p;
  const p = (async () => {
    const r = await get(src.url, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT) });
    return r.ok ? readProfile(await r.json(), src.rotur) : null;
  })().catch(() => { cache.delete(src.url); return null; });
  if (cache.size >= MAX) cache.delete(cache.keys().next().value);
  cache.set(src.url, { at: Date.now(), p });
  return p;
}
