// nookara.cc/chat/keys: the key window a Scratch project opens to send and read end-to-end encrypted DMs.
// It is Ember on nookara.cc as far as the keys go (the same IndexedDB, the same sign-in, session.js), so it is the same keys Ember
// already has, unlocked the same way. A project only ever gets back an envelope to send or the text of a message it asked to open.
// Why a window and not a hidden frame: a frame inside turbowarp.org gets its own empty storage (browsers partition it), so it would
// never see Ember's keys or sign-in; a window is nookara.cc itself. It also can't be hidden under something to trick a click.
import * as E2EE from '../chat/e2ee/session.js';
import { getToken } from '../api.js';
import { parseRequest, isAllowedOrigin, makeSites, siteName, openedView } from './policy.js';

const $ = sel => document.querySelector(sel);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (v != null) el.setAttribute(k, v);
  for (const k of kids) el.append(k);
  return el;
};

// a local dev copy (npm run dev) also takes pages from localhost, so the handshake can be tried without a real site
const devOrigins = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? [location.origin, 'http://localhost:8601', 'http://127.0.0.1:8601'] : [];
const sites = makeSites(localStorage);
let me = ''; // the account the window is signed in as
let pageOrigin = ''; // the origin of the page that opened this window, once it said hello
let pageUser = ''; // who the project says it is signed in as
let pending = null; // { origin, resolve } while the consent prompt is up
const waiting = new Set(); // requests waiting for an unlock
const log = [];

function state() {
  if (!getToken()) return 'signed_out';
  const s = E2EE.getStatus(); // loading | none | locked | ready
  if (s === 'ready' && pageUser && me && pageUser.toLowerCase() !== me.toLowerCase()) return 'wrong_account';
  return s;
}
function post(msg) {
  if (!pageOrigin || !window.opener) return;
  try { window.opener.postMessage({ nk: 'keys', ...msg }, pageOrigin); } catch { /* the page went away */ }
}
const pushState = () => post({ op: 'state', state: state(), approved: !!pageOrigin && sites.approved(pageOrigin, me) });

function note(text) {
  log.unshift({ at: new Date(), text });
  log.length = Math.min(log.length, 30);
  render();
}

// ── asking the person ──
function askConsent(origin) {
  if (sites.approved(origin, me)) return Promise.resolve(true);
  if (pending?.origin === origin) return pending.promise;
  let resolve;
  const promise = new Promise(ok => { resolve = ok; });
  pending = { origin, resolve, promise };
  render();
  try { window.focus(); } catch { /* fine */ }
  return promise;
}
function decide(yes) {
  if (!pending) return;
  const { origin, resolve } = pending;
  pending = null;
  if (yes) { sites.approve(origin, me); note(`Allowed ${siteName(origin)}.`); } else note(`Refused ${siteName(origin)}.`);
  resolve(yes);
  pushState();
  render();
}
// a request waits up to 3 minutes for the person to unlock
function whenReady() {
  if (state() === 'ready') return Promise.resolve(true);
  return new Promise(ok => {
    const w = { ok, t: setTimeout(() => { waiting.delete(w); ok(false); }, 180000) };
    waiting.add(w);
  });
}
function wake() {
  if (state() !== 'ready') return;
  for (const w of waiting) { clearTimeout(w.t); w.ok(true); }
  waiting.clear();
}

// ── requests from the page ──
async function handle(req, origin) {
  if (req.error) return { error: req.error };
  if (req.op === 'hello') {
    pageUser = req.user || pageUser;
    render();
    return { state: state(), approved: sites.approved(origin, me), user: me };
  }
  if (req.user) pageUser = req.user;
  if (state() === 'signed_out') return { error: 'signed_out' };
  if (state() === 'none') return { error: 'no_keys_setup' };
  if (!(await whenReady())) return { error: 'e2ee_locked' };
  if (state() === 'wrong_account') return { error: 'wrong_account', user: me };
  if (!(await askConsent(origin))) return { error: 'not_approved' };
  if (req.op === 'seal') {
    try {
      const enc = await E2EE.seal(req.to, req.text, { fresh: req.fresh });
      note(`Sealed a message to ${req.to} for ${siteName(origin)}.`);
      return { enc };
    } catch (e) { return { error: e?.message || 'seal_failed' }; }
  }
  if (req.op === 'open') {
    const out = [];
    for (const m of req.messages) out.push(openedView(await E2EE.openMessage(m)));
    if (out.length) note(`Opened ${out.length} message${out.length === 1 ? '' : 's'} for ${siteName(origin)}.`);
    return { messages: out };
  }
  return { error: 'bad_request' };
}

addEventListener('message', async e => {
  // only the page that opened this window, and only from a site on the list. Anything else is ignored without an answer.
  if (!window.opener || e.source !== window.opener) return;
  if (!isAllowedOrigin(e.origin, devOrigins)) return;
  const req = parseRequest(e.data);
  if (!req) return;
  if (pageOrigin !== e.origin) { pageOrigin = e.origin; render(); }
  const r = await handle(req, e.origin);
  if (pageOrigin === e.origin) post({ op: 'reply', id: req.id, ...r });
});

// ── the page ──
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
    note('Unlocked.');
  } catch (x) {
    err.textContent = x?.message === 'bad_passcode' || x?.message === 'unlock_failed' || x?.message === 'OperationError' ? "That didn't unlock them. Try again." : `Couldn't unlock: ${x?.message || 'unknown error'}`;
  } finally { btn.disabled = false; btn.textContent = 'Unlock'; }
}

function render() {
  const root = $('#app');
  const st = state();
  root.replaceChildren();
  root.append(h('h1', {}, 'Nookara encrypted DMs'));
  root.append(h('p', { class: 'muted' }, pageOrigin
    ? `Opened by a project on ${siteName(pageOrigin)}. Keep this window open while it sends and reads your DMs.`
    : 'A Scratch project with the Nookara extension opens this window to send and read your end-to-end encrypted DMs.'));

  if (pending) {
    root.append(h('section', { class: 'card consent' },
      h('h2', {}, `${siteName(pending.origin)} wants to read and send your encrypted DMs`),
      h('p', {}, `Any project on ${siteName(pending.origin)} that you run while this is allowed can ask this window to open the DMs it fetches and to send DMs as you (${me}). It never gets your keys.`),
      h('p', { class: 'muted' }, 'Only allow it if you trust the project you are running right now. You can take it back below at any time.'),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => decide(true) }, 'Allow'), h('button', { onclick: () => decide(false) }, 'Not now'))));
  }

  const status = h('section', { class: 'card' });
  if (st === 'signed_out') status.append(h('p', {}, 'Sign in to Ember on nookara.cc first, then come back to this window.'), h('a', { href: '/chat', target: '_blank', rel: 'noopener' }, 'Open Ember'), h('button', { onclick: () => location.reload() }, 'I signed in'));
  else if (st === 'loading') status.append(h('p', {}, 'Reading your keys…'));
  else if (st === 'none') status.append(h('p', {}, `${me || 'This account'} hasn't set up encrypted DMs yet. Set them up in Ember first (it gives you a PIN and a recovery code), then reopen this window.`), h('a', { href: '/chat', target: '_blank', rel: 'noopener' }, 'Open Ember'));
  else if (st === 'locked') {
    const p = E2EE.passcodeInfo();
    const form = h('form', { onsubmit: ev => { ev.preventDefault(); unlock(form); } },
      h('label', {}, `Unlock encrypted DMs for ${me}`),
      h('select', { name: 'kind' }, h('option', { value: 'passcode' }, p?.type === 'pin' ? 'With my PIN' : 'With my password'), h('option', { value: 'recovery' }, 'With my recovery code')),
      h('input', { name: 'secret', type: 'password', autocomplete: 'off', required: '', autofocus: '' }),
      h('button', { class: 'primary', type: 'submit' }, 'Unlock'),
      h('p', { id: 'nk-err', class: 'err', role: 'alert' }));
    status.append(form);
  } else if (st === 'wrong_account') status.append(h('p', { class: 'err' }, `This window is signed in as ${me}, but the project is signed in as ${pageUser}. Sign in to the same account in both.`));
  else status.append(h('p', {}, `Unlocked for ${me}.`));
  root.append(status);

  const list = sites.list();
  if (list.length) {
    root.append(h('section', { class: 'card' }, h('h2', {}, 'Allowed sites'),
      ...list.map(s => h('div', { class: 'row site' }, h('span', {}, `${siteName(s.origin)} (as ${s.user})`), h('button', { onclick: () => { sites.revoke(s.origin); note(`Took back ${siteName(s.origin)}.`); pushState(); } }, 'Take back')))));
  }
  if (log.length) root.append(h('section', { class: 'card' }, h('h2', {}, 'What happened'), h('ul', { class: 'log' }, ...log.map(l => h('li', {}, `${l.at.toLocaleTimeString()} ${l.text}`)))));
}

E2EE.onChange(() => { render(); wake(); pushState(); });
E2EE.onKeyChange(who => note(`${who}'s keys changed since you last talked. Check your safety numbers in Ember.`));
render();
if (getToken()) {
  // the account name (for the prompt and the account check), then the keys
  fetch('/im/keys/me', { headers: { Authorization: `Bearer ${getToken()}` } }).then(r => r.json()).then(d => { me = d?.username || ''; }).catch(() => {})
    .then(() => E2EE.init()).catch(() => {}).then(() => { render(); pushState(); });
}
