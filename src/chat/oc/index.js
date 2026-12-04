// originChats servers in Ember: the app's side of client.js (tokens, what is kept on this device, where pictures are registered).
import { apiFetch, getToken } from '../../api.js';
import { EMBER_API } from '../../compat.js';
import { acctKey, normOrigin } from '../ids.js';
import { addEmojiUrls, getState, isMobileDevice } from '../store.js';
import { connections } from '../instances.js';
import { OcClient, readHandshake } from './client.js';
import { infoFrom } from './map.js';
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

// a validator for one server's sign-in key: Nookara says who I am, that server asks Nookara whether it's true (VELORA docs/ORIGINCHATS.md)
const validator = async k => {
  if (!getToken()) throw Object.assign(new Error('signed_out'), { status: 401 });
  const d = await apiFetch(`${EMBER_API}/originchats/validator`, { method: 'POST', body: JSON.stringify({ key: k }) });
  return d.validator;
};
// which homeservers answer /emojis/<id> (an older one would leave a broken picture there, so it stays :name:)
const answers = host => [...connections.values()].some(c => c.info?.features?.emoji_links === true && new URL(c.origin).host === host);
const emojiUrl = eid => getState().emojiUrls[eid];
const emojiNamed = eid => { const s = getState(); return [...(s.personalEmojis?.list || []), ...(s.emojis || []).flatMap(x => x.emojis || [])].find(e => e.eid === eid)?.name; };
const emojiLink = (eid, name) => linkOf(eid, emojiNamed(eid) || name, emojiUrl(eid), answers);
export const makeOc = (origin, onSession) => new OcClient(origin, {
  WebSocket: globalThis.WebSocket, validator, onSession, onEmojis: addEmojiUrls, emojiUrl, emojiLink, device: isMobileDevice() ? 'mobile' : 'computer', via: 'ember',
  load: name => read(origin)[name] ?? null,
  save: (name, value) => { const all = read(origin); if (value == null) delete all[name]; else all[name] = value; try { localStorage.setItem(key(origin), JSON.stringify(all)); } catch { /* full */ } },
});
