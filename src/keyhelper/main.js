// nookara.cc/chat/keys: where a Scratch project's encrypted DMs get unlocked. The PIN, password or recovery code is typed here, on
// nookara.cc, so the project never sees it. This is Ember on nookara.cc as far as keys go (the same IndexedDB, sign-in and session.js):
// already unlocked here = one click. Once the person allows it, the keys go to the page that opened this window (and only to it), and
// the project keeps them in memory until it stops. Why a window and not a hidden frame: a frame inside turbowarp.org gets its own empty
// storage (browsers partition it), so it would never see Ember's keys or sign-in, and it could be laid under something to steal a click.
import * as E2EE from '../chat/e2ee/session.js';
import { getToken } from '../api.js';
import { parseRequest, isAllowedOrigin, siteName, sameUser } from './policy.js';

const $ = sel => document.querySelector(sel);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (v != null) el.setAttribute(k, v);
  for (const k of kids) el.append(k);
  return el;
};

// a local dev copy (npm run dev) also takes pages from localhost, so the handshake can be tried without a real site
const devOrigins = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? ['http://localhost:8601', 'http://127.0.0.1:8601'] : [];
let me = ''; // the account this window is signed in as
let pageOrigin = ''; // the page that opened this window, once it said hello
let pageUser = ''; // who the project says it is signed in as
let asking = null; // { id, origin } while a project waits for an answer
let done = '';

function state() {
  if (!getToken()) return 'signed_out';
  return E2EE.getStatus(); // loading | none | locked | ready
}
function post(origin, msg) {
  try { window.opener?.postMessage({ nk: 'keys', ...msg }, origin); } catch { /* the page went away */ }
}
function answer(msg) {
  if (!asking) return;
  post(asking.origin, { op: 'reply', id: asking.id, ...msg });
  asking = null;
}

async function allow() {
  if (!asking || state() !== 'ready') return;
  if (!sameUser(me, pageUser)) return;
  try {
    const keys = await E2EE.keysForHandoff();
    answer({ keys });
    done = `Done. ${siteName(pageOrigin)} can now send and read your encrypted DMs until the project stops. This window closes by itself.`;
    render();
    setTimeout(() => window.close(), 1500);
  } catch (x) { answer({ error: x?.message || 'failed' }); render(); }
}
function refuse() {
  answer({ error: 'not_approved' });
  done = 'Refused. You can close this window.';
  render();
}

addEventListener('message', e => {
  // only the page that opened this window, and only from a site on the list. Anything else is ignored without an answer.
  if (!window.opener || e.source !== window.opener) return;
  if (!isAllowedOrigin(e.origin, devOrigins)) return;
  const req = parseRequest(e.data);
  if (!req) return;
  pageOrigin = e.origin;
  if (req.user) pageUser = req.user;
  if (req.error) { post(e.origin, { op: 'reply', id: req.id, error: req.error }); return; }
  if (req.op === 'hello') { post(e.origin, { op: 'reply', id: req.id, state: state(), user: me }); render(); return; }
  // a new ask replaces an older one still waiting
  if (asking) answer({ error: 'replaced' });
  asking = { id: req.id, origin: e.origin };
  done = '';
  render();
  try { window.focus(); } catch { /* fine */ }
});
addEventListener('beforeunload', () => answer({ error: 'window_closed' }));

async function unlock(form) {
  const f = new FormData(form);
  const err = $('#nk-err');
  err.textContent = '';
  const btn = form.querySelector('button');
  btn.disabled = true;
  btn.textContent = 'Unlocking…';
  try {
    if (f.get('kind') === 'recovery') await E2EE.unlockRecovery(String(f.get('secret') || ''));
    else await E2EE.unlockPasscode(String(f.get('secret') || ''));
  } catch (x) {
    btn.disabled = false; btn.textContent = 'Unlock';
    const left = E2EE.passcodeInfo()?.tries_left;
    err.textContent = /passcode|auth|unlock|Operation/i.test(x?.message || x?.name || '') ? `That didn't unlock them.${left != null ? ` ${left} tries left.` : ''}` : `Couldn't unlock: ${x?.message || 'unknown error'}`;
  }
}

function render() {
  const root = $('#app');
  const st = state();
  const site = pageOrigin ? siteName(pageOrigin) : '';
  root.replaceChildren(h('h1', {}, 'Unlock encrypted DMs'));
  if (done) { root.append(h('p', {}, done)); return; }
  if (!pageOrigin) { root.append(h('p', { class: 'muted' }, 'A Scratch project with the Nookara extension opens this window to unlock your encrypted DMs. Your PIN, password or recovery code is only typed here, never into the project.')); }

  const card = h('section', { class: 'card' + (asking ? ' consent' : '') });
  if (st === 'signed_out') card.append(h('p', {}, 'Sign in to Ember on nookara.cc first, then come back to this window.'), h('a', { href: '/chat', target: '_blank', rel: 'noopener' }, 'Open Ember'), h('button', { onclick: () => location.reload() }, 'I signed in'));
  else if (st === 'loading') card.append(h('p', {}, 'Reading your keys…'));
  else if (st === 'none') card.append(h('p', {}, `${me || 'This account'} hasn't set up encrypted DMs yet. Set them up in Ember first (it gives you a PIN and a recovery code), then try again.`), h('a', { href: '/chat', target: '_blank', rel: 'noopener' }, 'Open Ember'));
  else if (asking && pageUser && me && !sameUser(me, pageUser)) card.append(h('p', { class: 'err' }, `This window is signed in as ${me}, but the project is signed in as ${pageUser}. Sign in to the same account in both.`));
  else {
    if (asking) {
      card.append(h('h2', {}, `A project on ${site} wants to unlock your encrypted DMs`),
        h('p', {}, `It will be able to read and send all of ${me}'s encrypted DMs until it stops. Your PIN or password stays here.`),
        h('p', { class: 'muted' }, `Only allow it if you trust the project you are running right now. Other extensions running with it on ${site} could reach the keys too.`));
    }
    if (st === 'locked') {
      const p = E2EE.passcodeInfo();
      const form = h('form', { onsubmit: ev => { ev.preventDefault(); unlock(form); } },
        h('label', {}, `Unlock for ${me}`),
        h('select', { name: 'kind' }, h('option', { value: 'passcode' }, p?.type === 'pin' ? 'With my PIN' : 'With my password'), h('option', { value: 'recovery' }, 'With my recovery code')),
        h('input', { name: 'secret', type: 'password', autocomplete: 'off', required: '', autofocus: '' }),
        h('button', { class: asking ? '' : 'primary', type: 'submit' }, 'Unlock'),
        h('p', { id: 'nk-err', class: 'err', role: 'alert' }));
      card.append(form);
    } else if (!asking) card.append(h('p', {}, `Unlocked for ${me}. Waiting for the project…`));
    if (asking) card.append(h('div', { class: 'row' }, h('button', { class: 'primary', disabled: st === 'ready' ? null : '', onclick: allow }, 'Allow'), h('button', { onclick: refuse }, 'Not now')));
  }
  root.append(card);
}

E2EE.onChange(() => render());
render();
if (getToken()) {
  // the account name (for the prompt and the account check), then the keys
  fetch('/im/keys/me', { headers: { Authorization: `Bearer ${getToken()}` } }).then(r => r.json()).then(d => { me = d?.username || ''; }).catch(() => {})
    .then(() => E2EE.init()).catch(() => {}).then(render);
}
