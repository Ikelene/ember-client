// The key window's rules, kept apart from the page so they can be tested (test/keyhelper.test.js).
// nookara.cc/chat/keys (keys.html) is where a Scratch project's encrypted DMs get unlocked: the PIN, password or recovery code is typed
// HERE, on nookara.cc, never into the project. Once the person says yes, the window hands the keys to the page that opened it, and the
// project keeps them in memory only (never in its storage) until it stops or locks them.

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

// a site name to show in the prompt: the host, no scheme
export const siteName = o => { try { return new URL(o).host; } catch { return String(o); } };

const USERNAME = /^[A-Za-z0-9_.-]{1,64}$/;
// a request from the page -> { id, op, user } (nothing else in it is ever used), null = not for us
//   hello  the window is here: -> { state, user }
//   keys   ask the person; -> { keys: { user, user_id, kid, enc_pub, sig_pub, enc_priv, sig_priv } } or { error }
export function parseRequest(d) {
  if (!d || typeof d !== 'object' || d.nk !== 'keys') return null;
  const id = typeof d.id === 'number' || typeof d.id === 'string' ? d.id : null;
  const user = typeof d.user === 'string' && USERNAME.test(d.user) ? d.user : '';
  if (d.op === 'hello' || d.op === 'keys') return { id, op: d.op, user };
  return { id, error: 'bad_request' };
}
// the same account on both sides, or nothing is handed over
export const sameUser = (a, b) => !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();
