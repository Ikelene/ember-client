// originChats servers in Ember: the app's side of client.js (tokens, what is kept on this device, where pictures are registered).
import { api, apiFetch, getToken } from '../../api.js';
import { EMBER_API } from '../../compat.js';
import { acctKey, normOrigin } from '../ids.js';
import { addEmojiUrls, getState, isMobileDevice, subscribe } from '../store.js';
import { connections } from '../instances.js';
import { OcClient, readHandshake } from './client.js';
import { infoFrom, statusOut } from './map.js';
import { linkOf } from './emojiLinks.js';

export { FRESH, REFUSED } from './client.js';

// which addresses are originChats servers: known before they answer (the rail's icon, and no ember-server lookups first)
const SEEN = 'ember_oc_servers';
let seen = null;
const known = () => { if (!seen) try { const v = JSON.parse(localStorage.getItem(SEEN) || '[]'); seen = new Set(Array.isArray(v) ? v : []); } catch { seen = new Set(); } return seen; };
export const isOcOrigin = origin => known().has(origin);
function remember(origin, on) {
  if (known().has(origin) === on) return;
  if (on) seen.add(origin); else seen.delete(origin);
  try { localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-200))); } catch { /* private mode */ }
}
// -> { origin, info } like instances.js discover(); throws when nothing at that address speaks originChats
export async function discoverOc(input) {
  const origin = normOrigin(input);
  if (!origin) throw new Error('bad_instance_url');
  const hs = await readHandshake(origin);
  remember(origin, true);
  return { origin, info: infoFrom(hs, origin) };
}
export const notOc = origin => remember(origin, false); // (an ember-server answered there)

const key = origin => `${acctKey('ember_oc')}:${origin}`;
const read = origin => { try { return JSON.parse(localStorage.getItem(key(origin)) || '{}') || {}; } catch { return {}; } };
export const forgetOc = origin => { try { localStorage.removeItem(key(origin)); } catch { /* fine */ } };
// mutes / notification settings (client.js #notify keeps them here, an originChats server has nowhere to keep them). store.js
// copies them to and from your account (chat setting oc_notify), so they follow you to other devices.
export const ocOrigins = () => [...known()];
export const ocNotifyLocal = origin => read(origin).notify || {};
export const ocNotifySynced = origin => !!read(origin).notify_synced;
export function setOcNotifyLocal(origin, all) {
  const s = read(origin);
  s.notify = all; s.notify_synced = true;
  try { localStorage.setItem(key(origin), JSON.stringify(s)); } catch { /* full */ }
}

// a validator for one server's sign-in key: Nookara says who I am, that server asks Nookara whether it's true (VELORA docs/ORIGINCHATS.md)
const validator = async k => {
  if (!getToken()) throw Object.assign(new Error('signed_out'), { status: 401 });
  const d = await apiFetch(`${EMBER_API}/originchats/validator`, { method: 'POST', body: JSON.stringify({ key: k }) });
  return d.validator;
};
// which homeservers answer /emojis/<id> (an older one would leave a broken picture there, so it stays :name:)
const answers = host => [...connections.values()].some(c => c.info?.features?.emoji_numbers === true && new URL(c.origin).host === host);
const emojiUrl = eid => getState().emojiUrls[eid];
const emojiNamed = eid => { const s = getState(); return [...(s.personalEmojis?.list || []), ...(s.emojis || []).flatMap(x => x.emojis || [])].find(e => e.eid === eid)?.name; };
const emojiLink = eid => linkOf(eid, emojiUrl(eid), answers);

// my status goes along to every originChats server I'm connected to. Its text only when my profile is public: with a friends-only
// one Nookara shows it to friends alone, and over there everybody would read it
const VIS_FOR = 30000; // (it may have been changed on the website or another device)
let vis = null, shown = null, turn = 0, watching = false;
const isPublic = () => {
  const t = getToken();
  if (!vis || vis.t !== t || Date.now() - vis.at > VIS_FOR) vis = { t, at: Date.now(), p: api.getMe().then(d => d?.profile?.visibility === 'public').catch(() => { vis = null; return false; }) };
  return vis.p;
};
const myPresence = () => { const s = getState(); return (getToken() && s.me && s.presence[s.me.username]) || null; };
const tell = async () => {
  const n = ++turn, want = statusOut(myPresence());
  if (!want) return;
  if (want.text && !(await isPublic())) want.text = '';
  if (n === turn) for (const c of connections.values()) c.oc?.setStatus(want);
};
const watch = () => {
  if (watching) return;
  watching = true;
  subscribe(() => { const p = myPresence(); if (p !== shown) { shown = p; tell(); } });
  addEventListener('ember-profile-visibility', () => { vis = null; tell(); }); // (ProfileEditor.jsx)
};
export function makeOc(origin, onSession) { watch(); queueMicrotask(tell); return newClient(origin, onSession); }
const newClient = (origin, onSession) => new OcClient(origin, {
  WebSocket: globalThis.WebSocket, validator, onSession, onEmojis: addEmojiUrls, emojiUrl, emojiLink, emojiName: emojiNamed, device: isMobileDevice() ? 'mobile' : 'computer', via: 'ember',
  load: name => read(origin)[name] ?? null,
  save: (name, value) => { const all = read(origin); if (value == null) delete all[name]; else all[name] = value; try { localStorage.setItem(key(origin), JSON.stringify(all)); } catch { /* full */ } },
});
