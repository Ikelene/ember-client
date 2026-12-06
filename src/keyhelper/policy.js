// The key window's rules, kept apart from the page so they can be tested (test/keyhelper.test.js).
// The key window (keys.html, served at nookara.cc/chat/keys) holds the same end-to-end encryption keys Ember on nookara.cc holds, and
// lets a Scratch project the person approved ask it to seal a DM or open DMs. The keys never leave it: only envelopes and opened
// text go back. Who may ask: a page on one of these sites that opened the window itself (window.opener), and only after the person
// said yes to that site in the window.

// Sites whose pages run the Nookara extension unsandboxed (an extension in a sandbox has the origin "null" and is never let in).
// A packaged project (file://, or whatever site it was put on) can't be told apart from anything else on that site, so it isn't here.
export const ALLOWED_ORIGINS = Object.freeze([
  'https://turbowarp.org',
  'https://staging.turbowarp.org',
  'https://mirror.turbowarp.xyz',
  'https://penguinmod.com',
  'https://studio.penguinmod.com',
  'https://ikelene.net', // Nookara's own editor (ikelene.net/editor)
]);
export const isAllowedOrigin = (o, extra = []) => typeof o === 'string' && (ALLOWED_ORIGINS.includes(o) || extra.includes(o));

// a site name to show in the consent prompt: the host, no scheme
export const siteName = o => { try { return new URL(o).host; } catch { return String(o); } };

export const MAX_TEXT = 4000;
export const MAX_OPEN = 200;
const USERNAME = /^[A-Za-z0-9_.-]{1,64}$/;

// a request from the page -> { op, ... } it may make, or { error } (nothing else in it is ever used)
//   hello { user? }          the window is here; user = who the project is signed in as (checked against the window's account)
//   seal  { to, text, fresh? } -> { enc } an envelope for POST /im/send
//   open  { messages: [...] } -> { messages: [{ id, state, body, signature, files }] }
export function parseRequest(d) {
  if (!d || typeof d !== 'object' || d.nk !== 'keys') return null; // not for us
  const id = typeof d.id === 'number' || typeof d.id === 'string' ? d.id : null;
  const bad = error => ({ id, error });
  switch (d.op) {
    case 'hello': return { id, op: 'hello', user: typeof d.user === 'string' && USERNAME.test(d.user) ? d.user : '' };
    case 'seal': {
      if (typeof d.to !== 'string' || !USERNAME.test(d.to.trim())) return bad('bad_request');
      if (typeof d.text !== 'string' || !d.text.trim() || d.text.length > MAX_TEXT) return bad('bad_request');
      return { id, op: 'seal', to: d.to.trim(), text: d.text, fresh: d.fresh === true, user: typeof d.user === 'string' ? d.user : '' };
    }
    case 'open': {
      if (!Array.isArray(d.messages) || d.messages.length > MAX_OPEN) return bad('bad_request');
      const messages = d.messages.filter(m => m && typeof m === 'object' && m.enc && typeof m.enc === 'object' && m.id != null).map(m => ({
        id: m.id, from: String(m.from ?? ''), from_id: m.from_id, to_id: m.to_id, edited_at: m.edited_at || null, enc: m.enc,
      }));
      return { id, op: 'open', messages, user: typeof d.user === 'string' ? d.user : '' };
    }
    default: return bad('bad_request');
  }
}

// the sites the person approved, per account: { [origin]: { user, at } } in localStorage on nookara.cc
const SITES = 'nk_keyhelper_sites';
export function makeSites(storage) {
  const read = () => { try { const v = JSON.parse(storage.getItem(SITES) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const write = v => { try { storage.setItem(SITES, JSON.stringify(v)); } catch { /* private mode: asked again next time */ } };
  return {
    list: () => Object.entries(read()).map(([origin, v]) => ({ origin, ...v })),
    // approved for this account (an approval given while signed in as someone else doesn't count)
    approved: (origin, user) => { const v = read()[origin]; return !!v && String(v.user).toLowerCase() === String(user).toLowerCase(); },
    approve: (origin, user) => { const all = read(); all[origin] = { user, at: Date.now() }; write(all); },
    revoke: origin => { const all = read(); delete all[origin]; write(all); },
  };
}

// what goes back for an opened message: its text and how it went, never anything of the keys
export const openedView = m => ({
  id: m.id,
  state: m.sealed?.state || 'failed',
  body: m.sealed?.state === 'open' ? m.body : '',
  signature: m.sealed?.signature || 'none',
  files: m.sealed?.state === 'open' ? (m.sealed.files || []) : [],
});
