// Ember instances (ember-server): one connection per instance next to the Nookara "home" socket. An instance is one
// community, so each connection is one icon on the rail.
// connections: origin -> { origin, info (/.well-known/bonfire), session, user, ws, conn, retry, acks, isAdmin, isOwner }
// Nookara mode: Nookara signs a short instance token, the instance trades it for a session. Local mode: username + password.
// Sessions live in localStorage['ember_instance_sessions']. The list of instances is always kept locally; signed in
// with Nookara it is merged with (and saved to) /bonfire/instances.
import { apiFetch, getToken } from '../api.js';
import { K, acctKey, registry, hooks, normOrigin, instOf, loadSessions, loadSessionTags, tokenTag, saveSession, fromInstance, parseK } from './ids.js';
import { onInstClientsFrame, rewatchInstClients } from './instClients.js';
import { SHORT } from '../version.js';
import { withCaptcha } from './captcha.js';
import { voiceFromList } from './voiceRail.js';
import { getState, patchState, toast, handleEvent, socialEvent, homeConnected, RESTRICTED_TEXT, instanceVoiceClosed, voiceSocketReady, loadEmojis, syncOcNotify, go, openLink, catchUp, resumeInstanceView, backoff, dropLive, instanceRestricted, instanceRestored, forgetServerCache, dmRewrapped, accountFlagEvent } from './store.js';
import { isV2, hasSeveral, communityOf, parseAddress, parseInviteUrl, parseInviteLink, anyInvite, createErrorText } from './addresses.js';
import { locate, currentOrigin, onSignedOut, roturSession } from './homeserver.js';
import { sourceFor, tagFor, openSession } from './homeAuth.js';
import { askRotur } from './roturAsk.js';
import { SOCIAL_EVENTS, isTradedTag } from './social.js';
import { EMBER_API, INST_AUTH_NOOKARA, WELL_KNOWN, isInstanceSoftware, isNookara, nookaraInfo } from '../compat.js';
import { nookaraFlagEvent } from './nkFlags.js';
import { FRESH, REFUSED, discoverOc, forgetOc, isOcOrigin, makeOc, notOc } from './oc/index.js';

export const connections = new Map();
const LIST_CACHE = () => acctKey('ember_instance_list'); // (per account: an alt must not inherit the main's servers)

const rawOrigin = u => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.origin : null; } catch { return null; } };
export const hostOf = o => { try { return new URL(o).host; } catch { return String(o).replace(/^https?:\/\//, ''); } };
// each server's name + icon from the last time it answered (kept here and on Nookara, so "Connecting to <name>" before it does)
const NAMES = () => `${LIST_CACHE()}:names`;
let namesAt = null, namesVal = {};
function savedLabels() {
  const k = NAMES();
  if (k !== namesAt) { namesAt = k; try { const v = JSON.parse(localStorage.getItem(k) || '{}'); namesVal = v && typeof v === 'object' ? v : {}; } catch { namesVal = {}; } }
  return namesVal;
}
const writeLabels = all => { namesVal = all; try { localStorage.setItem(NAMES(), JSON.stringify(all)); } catch { /* fine */ } };
function rememberLabel(c) {
  const name = String(c.info?.community?.name || c.info?.name || '').trim().slice(0, 100);
  if (!name) return;
  const icon = c.info?.community?.icon_url || c.info?.icon_url || null;
  const all = savedLabels(), old = all[c.origin];
  if (old?.name === name && (old.icon || null) === icon) return;
  writeLabels({ ...all, [c.origin]: { name, icon } });
  if (getToken()) apiFetch(`${EMBER_API}/instances/prefs`, { method: 'PATCH', body: JSON.stringify({ url: c.origin, name, icon: /^https?:\/\//i.test(icon || '') ? icon : null }) }).catch(() => {});
}
// an originChats server (rotur's chat platform), reached with my Nookara account: Ember talks to it through chat/oc/client.js, which
// answers like an ember-server would. c.oc is that client, c.session its own session there
export const isOc = k => { const o = /^https?:[^|]*$/.test(k || '') ? k : instOf(k), c = connections.get(o); return c?.info ? !!c.info.oc : isOcOrigin(o); };
const ocClient = c => (c.oc ||= makeOc(c.origin, token => { if (connections.get(c.origin) !== c) return; c.session = token || FRESH; saveSession(c.origin, c.session, tokenTag(getToken())); }));
export const instView = c => ({
  oc: c.info?.oc || (!c.info && isOcOrigin(c.origin) ? {} : null),
  sleep: c.sleep || (c.peeking ? 'idle' : null), // 'idle' (sleep mode) | 'manual' (disconnected by hand) | null
  origin: c.origin, host: hostOf(c.origin), name: c.info?.name || savedLabels()[c.origin]?.name || hostOf(c.origin), icon: c.info?.icon_url || savedLabels()[c.origin]?.icon || null, description: c.info?.description || '',
  // a homeserver with many servers (protocol_version 2): the ones it lists, and what it calls itself
  v2: isV2(c.info), communities: Array.isArray(c.info?.communities) ? c.info.communities : [], homeserver: c.info?.homeserver && typeof c.info.homeserver === 'object' ? c.info.homeserver : null,
  invites: c.info?.invites && typeof c.info.invites === 'object' ? c.info.invites : null, // where its invite links point (url_base) and the apps that open them
  community: c.info?.community || null, mode: c.info?.accounts_mode || null, status: c.peeking && c.status !== 'open' ? 'asleep' : c.status, claimed: c.info?.claimed !== false, features: c.info?.features || {}, dms: c.info?.dms || null,
  registration: c.info?.registration || 'closed', isAdmin: !!c.isAdmin, isOwner: !!c.isOwner, user: c.user || null, error: c.error || null, restricted: c.restricted || null,
  needsNookara: isNookara(c.info?.accounts_mode) && !getToken() && srcOf(c) === 'legacy', pending: !!c.pending, failed: !!c.failed,
  viaNookara: srcOf(c) === 'nookara' || (nookaraSignsIn(c.info) && srcOf(c) === 'legacy'), // my Nookara account signs me in there (its instance token, or a token it signs for that homeserver)
  source: c.source || null, // 'home' (my homeserver, on its own session) | 'remote' (signed in from my homeserver) | 'nookara' (signed in from Nookara) | null (as before)
  quiet: !!(c.dmHost || c.source === 'home'), // only there for my account or a DM: no rail entry until I'm in a server on it
  loaded: !!c.loaded, // this account's communities on it have been fetched (so "not in it" is known)
  prefs: c.prefs || null, // Nookara's push consent for it ({ muted, push }), signed in only
  retryAt: c.retryAt || 0, // not connected: when the next try is (it never gives up)
  voiceQuota: c.voiceQuota || null, // its admins: this month's voice minutes from Nookara { cap_minutes, used_minutes } (cap null = no cap)
  serverInfo: c.isAdmin ? (c.serverInfo || null) : null, // its admins: /instance/info (build, runtime, stats, update)
  managed: c.info?.managed || null, // hosted by Nookara: { plan, limits, host }
  readOnly: !!(c.info?.read_only || c.info?.community?.read_only), // hosted by Nookara and its paid time ran out
  // addresses it had before (old signatures name them): exact origins, NOT normOrigin (that reads e_<x> as e-<x>, but a message signed
  // while the server was e_<x>.nookara.cc names e_<x>)
  previousUrls: Array.isArray(c.info?.previous_urls) ? c.info.previous_urls.map(rawOrigin).filter(Boolean) : [],

});
const mirror = () => patchState({ instances: [...connections.values()].map(instView) });
function setStatus(c, status, error = null) {
  if (c.peeking && ['login', 'banned', 'restricted', 'error'].includes(status)) c.peeking = false; // (a look that found a real problem: show it, not a moon)
  if (c.restricted && ['connecting', 'closed', 'error'].includes(status)) return mirror(); // Ember is switched off for this account: the notice stays until the server says otherwise
  c.status = status; c.error = error; mirror();
}
// Staff switched Ember off for this account (account_restricted, from the gateway, a REST 403 or Nookara refusing the instance token):
// the server's view becomes a calm notice, voice is over, and nothing retries quickly - a socket that is still open hears account_restored
const RESTRICTED_RETRY = 120000;
function restrict(c, message) {
  if (!connections.has(c.origin)) return;
  const text = typeof message === 'string' && message.trim() ? message.trim().slice(0, 300) : RESTRICTED_TEXT;
  if (c.restricted === text && c.status === 'restricted') return;
  c.restricted = text;
  clearTimeout(c.timer); c.retry = 0; c.retryAt = 0; c.failed = false;
  instanceVoiceClosed(c.origin);
  const v = getState().view;
  const here = (v.sid && instOf(v.sid) === c.origin) || v.inst === c.origin;
  setStatus(c, 'restricted');
  if (here && v.kind !== 'instance') go({ kind: 'instance', inst: c.origin, then: v.sid ? { kind: 'server', sid: v.sid } : undefined }, { replace: true });
  instanceRestricted(); // (account-wide: the whole app locks, store.js checks with Nookara)
}
// The whole account is locked (store.js lockAccount): nothing connects or retries. Open sockets stay up but quiet (their
// events are dropped) so a restricted one can still say account_restored. Lifted: the open ones say hello again (chat_ready
// reloads what was missed), the rest connect; one that still says restricted keeps its own notice until it says restored.
let held = false;
export function holdInstances(on) {
  held = !!on;
  for (const c of connections.values()) {
    clearTimeout(c.timer); c.retryAt = 0;
    if (held) { instanceVoiceClosed(c.origin); continue; }
    c.retry = 0;
    if (c.restricted) { if (!c.ws) scheduleRetry(c, RESTRICTED_RETRY); continue; } // (as before the lockout: slow tries)
    if (c.ws?.readyState === 1) { setStatus(c, 'connecting'); sendTo(c.origin, { type: 'chat_hello' }); } else if (!c.ws) connect(c.origin);
  }
  mirror();
}
hooks.restricted = (origin, message) => { const c = connections.get(origin); if (c) restrict(c, message); };
const restrictedErr = e => e?.status === 403 && ['account_restricted', 'scope_disabled'].includes(e.error);

// ── talking to an instance without a session (discovery, login) ──
async function plain(origin, path, body, method = 'POST') {
  let res;
  try { res = await fetch(origin + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw Object.assign(new Error('instance_unreachable'), { status: 0 }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'request_failed'), { status: res.status, ...data });
  return data;
}
// what an address is: the instance's public face, or why it isn't one.
// A Nookara-hosted server that moved (e-<name>.nookara.cc; before that e_<name>, <name>-bonfire.ikelene.net) redirects its old address for two weeks: then the answer is the new
// origin plus movedFrom, and callers keep the new one (the server says the same in public_url).
export async function discover(input) {
  const origin = normOrigin(input);
  if (!origin) throw new Error('bad_instance_url');
  if (isOcOrigin(origin)) try { return await discoverOc(origin); } catch { /* something else may live there by now */ }
  let res = null, info = null;
  for (const path of WELL_KNOWN) { // /.well-known/ember, then the old name for servers that haven't moved yet
    let r;
    try { r = await fetch(`${origin}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) }); } catch { continue; }
    res = r; info = await r.json().catch(() => null);
    if (res.ok && info) break;
  }
  if (!res?.ok || !isInstanceSoftware(info?.software) || !info.accounts_mode) {
    const d = isInstanceSoftware(connections.get(origin)?.info?.software) ? null : await discoverOc(origin).catch(() => null); // (a WebSocket that says hello the originChats way)
    if (d) return d;
    throw new Error(res ? 'not_an_instance' : 'instance_unreachable');
  }
  notOc(origin);
  const landed = res.redirected ? normOrigin(res.url) : null;
  const moved = landed && landed !== origin && normOrigin(info.public_url) === landed ? landed : null;
  if (moved) return { origin: moved, movedFrom: origin, info: fromInstance(moved, info, '/instance') };
  return { origin, info: fromInstance(origin, info, '/instance') };
}

// ── sessions ──
// Which sign-in this server gets (homeAuth.js): 'legacy' = the Nookara instance token or its own login, everything below as it
// always was. 'home' / 'remote' only happen on a v2 homeserver session with no Nookara sign-in. 'nookara' is a Nookara session
// on a v2 homeserver that lets other homeservers' accounts in: Nookara signs a token for it (never over a login of its own there).
const ownLogin = c => !!c.session && !c.source && !isTradedTag(loadSessionTags()[c.origin]);
const srcOf = c => sourceFor(c.origin, c.info, !!getToken(), ownLogin(c));
// does the Nookara instance token sign me in there: a server in Nookara-accounts mode, or (signed in with Nookara) a homeserver
// whose accounts are Nookara accounts (discovery accounts.nookara_identity: chat.nookara.cc)
export const nookaraSignsIn = info => isNookara(info?.accounts_mode) || (info?.accounts?.nookara_identity === true && !!getToken());
const nookaraKey = () => tokenTag(getToken());
// the token Nookara signs for another homeserver (POST /api/v2/auth/remote-token, with the Nookara token)
const nookaraAuth = () => ({ key: nookaraKey(), token: async audience => { const d = await apiFetch('/api/v2/auth/remote-token', { method: 'POST', body: JSON.stringify({ audience }) }); if (typeof d?.token !== 'string' || !d.token) throw Object.assign(new Error('request_failed'), { status: 502 }); return d.token; } });
const openFor = (c, renew = false) => openSession(c.origin, c.info, { legacy: !!getToken(), renew, nookara: getToken() ? nookaraAuth() : null });
export const homeHere = () => (!getToken() && currentOrigin() ? normOrigin(currentOrigin()) : null);
// (a 429 isn't refused: it is tried again, after retry_after)
const refused = e => Object.assign(new Error(e?.code || e?.message || 'request_failed'), { status: e?.status ?? 0, refused: e?.status >= 400 && e?.status < 500 && e?.status !== 429, ...(e?.retry_after ? { retry_after: e.retry_after } : {}) });
const waitOf = e => (e?.retry_after ? e.retry_after * 1000 : 0);
function adoptHome(c, r) {
  c.session = r.session; c.source = r.source;
  registry.set(c.origin, c);
  saveSession(c.origin, r.source === 'home' ? null : r.session, r.source === 'home' ? null : r.tag); // (home's token lives with the home session, nowhere else)
}
let homeWas = null; // the home homeserver the sessions below were made with
async function ensureHome(c, source) {
  homeWas = homeHere();
  if (c.session && !c.source && source === 'nookara' && loadSessionTags()[c.origin] === tagFor(c.origin, c.info, true, nookaraKey())) c.source = source; // (kept from before a reload: used until it says 401)
  if (c.session && c.source !== source) { c.session = null; registry.delete(c.origin); }
  if (c.session && source !== 'home' && loadSessionTags()[c.origin] !== tagFor(c.origin, c.info, !!getToken(), nookaraKey())) { c.session = null; registry.delete(c.origin); saveSession(c.origin, null); } // another account's
  if (source === 'home' || !c.session) {
    try { adoptHome(c, await openFor(c)); } catch (e) {
      const err = refused(e);
      if (source === 'nookara' && err.refused && getToken()) { setStatus(c, 'login', err.message); return false; } // it won't take my Nookara account: its own login is still there
      throw err;
    }
  }
  else { c.source = source; registry.set(c.origin, c); }
  await me(c); // (a 401 goes through hooks.refresh below: a refresh, or the trip to home and back, once)
  return true;
}
function adopt(c, { session, user, instance_admin, instance_owner }) {
  c.session = session; c.source = null;
  if (user) c.user = user;
  if (instance_admin !== undefined) { c.isAdmin = !!instance_admin; c.isOwner = !!instance_owner; }
  registry.set(c.origin, c);
  saveSession(c.origin, session, nookaraSignsIn(c.info) ? tokenTag(getToken()) : null);
}
// -> { session, user } (nothing is stored until the instance is added or adopts it)
export async function nookaraSession(origin) {
  if (isOcOrigin(origin)) return { session: FRESH }; // (its socket signs in: the key to sign for comes with the connection)
  let t;
  try { t = await apiFetch(`${EMBER_API}/instance-token`, { method: 'POST', body: JSON.stringify({ instance: origin }) }); }
  catch (e) { throw restrictedErr(e) ? Object.assign(new Error('account_restricted'), { status: 403, restricted: true, text: e.error === 'account_restricted' ? e.message : '' }) : e; } // (Nookara won't sign new instance tokens while Ember is off for the account)
  return plain(origin, INST_AUTH_NOOKARA, { token: t.token });
}
// register: { pending: true } (registration by approval) is no session: it says so as Error('account_waiting')
export const localSession = (origin, kind, username, password, invite) => plain(origin, `/api/v1/auth/${kind === 'register' ? 'register' : 'login'}`, { username, password, ...(invite ? { invite } : {}) })
  .then(r => { if (r?.pending && !r.session) throw Object.assign(new Error('account_waiting'), { pending: true }); return r; });
async function authNookara(c) {
  try { const r = await nookaraSession(c.origin); adopt(c, r); return r; }
  catch (e) { if (e.restricted) restrict(c, e.text); throw e; }
}
// forget this instance's session (and tell it)
function dropSession(c) {
  if (c.session && c.source !== 'home' && !c.info?.oc) fetch(`${c.origin}/api/v1/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${c.session}` }, keepalive: true }).catch(() => {});
  c.session = null; registry.delete(c.origin); saveSession(c.origin, null);
}
// Nookara sign-out: Nookara-login instances lose their session (local-account ones keep theirs)
export function dropNookaraSessions() { for (const c of connections.values()) if (nookaraSignsIn(c.info) || c.source === 'nookara' || /^nk:/.test(loadSessionTags()[c.origin] || '')) dropSession(c); }
// an existing (logged out) local-mode instance: log in again
export async function loginInstance(origin, kind, username, password, invite) {
  const c = connections.get(origin);
  if (!c) throw new Error('instance_not_connected');
  adopt(c, await localSession(origin, kind, username, password, invite));
  await me(c).catch(() => {});
  if (!c.ws) openSocket(c); else mirror();
}
async function me(c) {
  if (c.info?.oc) return { user: c.user, scopes: [] }; // (who I am there comes with the socket)
  const d = await apiFetch('/api/v1/me', { inst: c.origin });
  c.user = d.user; c.isAdmin = !!d.instance_admin; c.isOwner = !!d.instance_owner;
  return d;
}
const refreshing = new Map();
// a 401 from the instance: a new session (automatic in Nookara mode, a login in local mode)
hooks.refresh = origin => {
  const c = connections.get(origin);
  if (!c) return Promise.resolve(false);
  if (!refreshing.has(origin)) {
    const p = (async () => {
      const source = srcOf(c);
      if (source !== 'legacy') { // a v2 session: home refreshes its token, another homeserver gets a new one from home
        try { adoptHome(c, await openFor(c, true)); return true; } catch (e) {
          c.session = null; c.source = null; registry.delete(origin); saveSession(origin, null);
          if (e?.code === 'signed_out') { setStatus(c, 'login'); return false; }
          const err = refused(e);
          if (source === 'nookara' && err.refused) { setStatus(c, 'login', err.message); return false; }
          c.failed = true; setStatus(c, err.refused ? 'error' : 'closed', err.message);
          if (!err.refused) scheduleRetry(c, waitOf(err));
          return false;
        }
      }
      c.session = null; registry.delete(origin); saveSession(origin, null);
      if (srcOf(c) === 'nookara') { // (a login of its own there ran out, and it lets my Nookara account in)
        try { adoptHome(c, await openFor(c)); return true; } catch { c.session = null; c.source = null; registry.delete(origin); setStatus(c, 'login'); return false; }
      }
      if (!nookaraSignsIn(c.info) || !getToken()) { setStatus(c, 'login'); return false; }
      // Nookara rejecting the token signs out (api.js); anything else (Nookara / the instance unreachable) is retried
      try { await authNookara(c); return true; } catch (e) { c.failed = true; setStatus(c, getToken() ? 'closed' : 'login', e.message); if (getToken()) scheduleRetry(c, e.restricted ? RESTRICTED_RETRY : 0); return false; }
    })().finally(() => refreshing.delete(origin));
    refreshing.set(origin, p);
  }
  return refreshing.get(origin);
};
async function ensureSession(c) {
  const source = srcOf(c);
  if (source !== 'legacy') return ensureHome(c, source);
  if (c.source) { c.session = null; c.source = null; registry.delete(c.origin); saveSession(c.origin, null); } // (was on a homeserver session that is gone)
  if (isNookara(c.info.accounts_mode) && !getToken()) { dropSession(c); setStatus(c, 'login'); return false; } // Nookara-login instances need the Nookara sign-in
  if (c.session && nookaraSignsIn(c.info) && loadSessionTags()[c.origin] !== tokenTag(getToken())) dropSession(c); // from an older Ember sign-in
  if (c.session && isTradedTag(loadSessionTags()[c.origin])) dropSession(c); // (traded for with a sign-in that is not the one in use)
  if (c.session) {
    registry.set(c.origin, c);

    try { await me(c); return true; } catch (e) { if (e.status !== 401 && e.message !== 'instance_not_connected') throw e; }
    c.session = null; registry.delete(c.origin); saveSession(c.origin, null);
    if (srcOf(c) !== 'legacy') return ensureHome(c, srcOf(c)); // (that login is over, and my Nookara account is let in)
  }
  if (nookaraSignsIn(c.info)) { await authNookara(c); await me(c).catch(() => {}); return true; }
  setStatus(c, 'login');
  return false;
}

// ── the gateway ──
function openSocket(c) {
  if (c.ws && c.ws.readyState <= 1) return;
  if (c.sleep) { mirror(); return; } // (disconnected while it was still connecting)
  setStatus(c, 'connecting');
  const ws = c.info?.oc ? ocClient(c).socket() : new WebSocket(`${c.origin.replace(/^http/, 'ws')}/gateway`);
  c.ws = ws;
  c.started = Date.now();
  setTimeout(() => { if (c.ws === ws && ws.readyState === 0) dropWs(c); }, CONNECT_TIMEOUT); // never opened: start over (phones, see resumeInstances)
  ws.onopen = () => { c.heard = Date.now(); ws.send(JSON.stringify({ type: 'auth', session: c.session, client: { version: SHORT }, ...(getState().settings?.share_client === false ? { hide_client: true } : {}) })); }; // (`client`: shown to Manage users holders, PROTOCOL §7.1)
  ws.onmessage = e => {
    if (c.ws !== ws || typeof e.data !== 'string') return;
    c.heard = Date.now();
    let m; try { m = JSON.parse(e.data); } catch { return; }
    onFrame(c, m);
  };
  ws.onclose = ev => {
    if (c.ws !== ws) return;
    c.ws = null;
    instanceVoiceClosed(c.origin, { dropped: true }); // (a call waits for the next socket to resume it)
    if (!connections.has(c.origin)) return;
    if (ev.code === 4003 || (ev.code === REFUSED && ev.reason === 'oc_banned')) { setStatus(c, 'banned'); return; }
    if (ev.code === REFUSED) { c.failed = true; setStatus(c, ev.reason === 'signed_out' ? 'login' : 'error', ev.reason); return; } // (an originChats server's answer: it stays until I do something about it)
    if (ev.code === 4001) { // the session was rejected: get a fresh one
      hooks.refresh(c.origin).then(ok => { if (ok) openSocket(c); });
      return;
    }
    if (c.peeking) { sleepInstance(c, 'idle'); return; } // (a look for new messages that didn't work out: back to sleep, next look later)
    c.failed = true;
    setStatus(c, 'closed');
    scheduleRetry(c, c.restricted ? RESTRICTED_RETRY : ev.code === 4010 ? 3000 : 0);
  };
  ws.onerror = () => {};
}
function scheduleRetry(c, min = 0) {
  clearTimeout(c.timer);
  if (held) { c.retryAt = 0; mirror(); return; } // (locked: holdInstances(false) connects it)
  const wait = Math.max(min, backoff(c.retry++));
  c.retryAt = Date.now() + wait; mirror();
  c.timer = setTimeout(() => { if (connections.get(c.origin) === c) connect(c.origin); }, wait);
}
// Phones (Ikelene 2026-11-22): back from another app, a gateway socket is often stuck connecting or open-but-dead, and waiting for
// the OS to notice took minutes. dropWs lets it go now (running its close handling, so it reconnects at once).
const CONNECT_TIMEOUT = 8000;
function dropWs(c) {
  const ws = c.ws;
  if (!ws) return;
  clearTimeout(c.probe); c.probe = null;
  const closed = ws.onclose;
  ws.onclose = null;
  try { ws.close(); } catch { /* already gone */ }
  c.retry = 0;
  closed?.({ code: 1006 });
}
// back in the app: stuck connecting -> start over; open but quiet a while (pings stop in the background) -> ping it, and drop it if
// nothing answers within 3.5 s (the gateway answers ping with pong, PROTOCOL); then everything closed tries again now
export function resumeInstances() {
  if (held) return;
  const t = Date.now();
  for (const c of connections.values()) {
    const ws = c.ws;
    if (!ws) continue;
    if (ws.readyState === 0 && t - (c.started || 0) > 3000) { dropWs(c); continue; }
    if (ws.readyState !== 1 || t - (c.heard || 0) < 30000 || c.probe) continue;
    const asked = t;
    try { ws.send('{"type":"ping"}'); } catch { dropWs(c); continue; }
    c.probe = setTimeout(() => { c.probe = null; if (c.ws === ws && (c.heard || 0) < asked) dropWs(c); }, 3500);
  }
  retryInstances();
}
// the network / tab came back, or the server was opened: every instance that isn't connected tries again now
export function retryInstances(origin) {
  if (held) return;
  for (const c of connections.values()) {
    if ((origin && c.origin !== origin) || c.busy || (c.ws && c.ws.readyState <= 1) || !['closed', 'error'].includes(c.status)) continue;
    if (c.error === 'rotur_sign_in' && !roturSession(c.origin)) continue; // (only a sign-in helps: its button stays put)
    clearTimeout(c.timer); c.retry = 0;
    connect(c.origin);
  }
}
export const sendTo = (origin, obj) => {
  const c = connections.get(origin);
  if (c?.ws?.readyState === 1) { c.ws.send(JSON.stringify(obj)); return true; }
  return false;
};
setInterval(() => connections.forEach(c => { if (c.ws?.readyState === 1) c.ws.send('{"type":"ping"}'); }), 25000);

// ── sleep mode (chat setting sleep_servers, on by default): a server nobody is chatting in and you haven't opened for a while is let go,
// then looked at again now and then for new messages (connect, catch up, and if nothing came in, sleep again). Never the server you're
// looking at or in voice on. Disconnect (right-click) does the same by hand and stays off, across reloads, until you open or reconnect it.
const SLEEP_AFTER = 15 * 60e3, PEEK_EVERY = 10 * 60e3, PEEK_FOR = 60e3;
const MANUAL = () => acctKey('ember_disconnected');
function readManual() { try { const v = JSON.parse(localStorage.getItem(MANUAL()) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } }
function writeManual(origin, on) {
  const all = readManual();
  if (on) all.add(origin); else all.delete(origin);
  try { if (all.size) localStorage.setItem(MANUAL(), JSON.stringify([...all])); else localStorage.removeItem(MANUAL()); } catch { /* fine */ }
}
const sleepOn = () => getState().settings?.sleep_servers !== false;
const inVoiceOn = origin => { const v = getState().voice; return !!v && [v.room, v.info?.sid, v.info?.cid].some(k => k && instOf(String(k)) === origin); };
const unreadSig = origin => JSON.stringify(getState().servers.filter(x => x.inst === origin).map(x => [x.sid, x.unread ? 1 : 0, x.mentions || 0]));
function sleepInstance(c, why) {
  clearTimeout(c.timer); clearTimeout(c.peekT); c.peekT = null;
  c.retry = 0; c.retryAt = 0; c.failed = false; c.peeking = false;
  c.sleep = why; c.sleepSig = unreadSig(c.origin);
  const ws = c.ws; c.ws = null;
  const close = () => { try { ws?.close(1000, 'sleep'); } catch { /* gone */ } };
  if (why === 'manual' && c.wakeT) { // (it was asleep with a sign-up: off for real now, not "here")
    clearInterval(c.wakeT); c.wakeT = null;
    apiFetch('/api/v1/wake', { method: 'DELETE', inst: c.origin }).catch(() => {});
  }
  // a server that can ping us (features.wake): sign up first, so we stay "here" on it and hear when something new arrives. The socket
  // closes once the sign-up is in (or after 3 s), so the server never sees us gone in between
  if (why === 'idle' && c.info?.features?.wake && c.session) { const t = setTimeout(close, 3000); signUpWake(c).finally(() => { clearTimeout(t); close(); }); }
  else { if (why === 'idle') c.peekT = setTimeout(() => peek(c), PEEK_EVERY); close(); }
  instanceVoiceClosed(c.origin);
  c.status = 'asleep'; c.error = null; mirror();
}
// the wake sign-up (ember-server PROTOCOL §7.2): renewed while it sleeps. A server that can't ping (pings: false), or one that
// didn't answer, gets the old look every few minutes instead
const WAKE_RENEW = 2 * 60e3;
function signUpWake(c) {
  const fallback = () => { if (c.sleep === 'idle' && !c.peekT) c.peekT = setTimeout(() => peek(c), PEEK_EVERY); };
  const go = () => apiFetch('/api/v1/wake', { method: 'POST', inst: c.origin })
    .then(r => { c.wakePings = !!r?.pings; if (!c.wakePings) fallback(); })
    .catch(() => fallback());
  const first = go();
  clearInterval(c.wakeT);
  c.wakeT = setInterval(() => { if (c.sleep !== 'idle' || connections.get(c.origin) !== c) { clearInterval(c.wakeT); c.wakeT = null; return; } go(); }, WAKE_RENEW);
  return first;
}
// Nookara's socket came back: a ping could have gone missing while it was down, so each server asleep with pings has one look
export function recheckSleepers() {
  for (const c of connections.values()) {
    if (c.sleep !== 'idle' || !c.wakePings || c.peekT) continue;
    c.peekT = setTimeout(() => { c.peekT = null; peek(c); }, 2000 + Math.random() * 20000);
  }
}
// Nookara passed on a ping from a sleeping server (store.js instance_wake): something new there. Marked unread; it connects when opened
export function instanceWoke(origin) {
  const c = connections.get(normOrigin(origin));
  if (!c || c.sleep !== 'idle') return; // (connected in this window, or disconnected by hand: not ours to mark)
  patchState(s => ({ servers: s.servers.map(x => (x.inst === c.origin ? { ...x, unread: true } : x)) }));
  c.sleepSig = null; // (a look, if one happens, keeps it awake)
}
// Nookara passed on that I read something there on another device: if it shows as unread here, look again
export function instanceRead(origin) {
  const c = connections.get(normOrigin(origin));
  if (!c || c.sleep !== 'idle' || !getState().servers.some(x => x.inst === c.origin && (x.unread || x.mentions))) return;
  clearTimeout(c.peekT); c.peekT = setTimeout(() => { c.peekT = null; peek(c); }, Math.random() * 2000);
}
function peek(c) {
  if (connections.get(c.origin) !== c || c.sleep !== 'idle' || held) return;
  c.sleep = null; c.peeking = true;
  connect(c.origin);
}
function endPeek(c) {
  if (!c.peeking) return;
  c.peeking = false;
  // something new while it slept, or you opened it meanwhile: it stays awake
  if (unreadSig(c.origin) !== c.sleepSig || onScreen(c.origin) || inVoiceOn(c.origin) || !sleepOn()) { c.activeAt = Date.now(); mirror(); return; }
  sleepInstance(c, 'idle');
}
// open / click / Reconnect: it connects again (and a hand-disconnected one is on again from now on)
export function wakeInstance(origin) {
  const c = connections.get(origin);
  if (!c) return;
  if (c.sleep === 'manual') writeManual(origin, false);
  clearTimeout(c.peekT); clearInterval(c.wakeT); c.wakeT = null; // (connecting ends the wake sign-up on the server)
  const was = c.sleep || c.peeking;
  c.sleep = null; c.peeking = false; c.activeAt = Date.now();
  if (was && c.status === 'asleep') { c.status = 'connecting'; mirror(); }
  if (!c.ws || c.ws.readyState > 1) connect(origin);
}
// Disconnect (right-click): off until you open it again
export function disconnectInstance(origin) {
  const c = connections.get(origin);
  if (!c) return;
  writeManual(origin, true);
  sleepInstance(c, 'manual');
  const v = getState().view;
  if (onScreen(origin) && v.kind !== 'instance') go({ kind: 'instance', inst: origin, then: v.sid ? { kind: 'server', sid: v.sid } : undefined }, { replace: true });
}
export const isAsleep = origin => !!connections.get(origin)?.sleep;
setInterval(() => {
  if (held) return;
  const now = Date.now();
  for (const c of connections.values()) {
    if (c.sleep === 'idle' && !sleepOn()) { wakeInstance(c.origin); continue; } // (the setting was turned off)
    if (c.sleep || c.peeking || c.status !== 'open' || !sleepOn()) continue;
    if (c.source === 'home') { c.activeAt = now; continue; } // (friends, DMs and presence come over it)
    if (onScreen(c.origin) || inVoiceOn(c.origin)) { c.activeAt = now; continue; }
    if (now - (c.activeAt || now) > SLEEP_AFTER) sleepInstance(c, 'idle');
  }
}, 60e3);

// the instance's build / stats / update status (admins only: the rest of the call is public build info); on connect and every ~10 min
// (the server's own check is cached 10 min). refresh = Server info > Refresh: the server really asks Nookara again
export async function loadServerInfo(c, { refresh = false } = {}) {
  if (!c.isAdmin) return;
  try { const d = await apiFetch(`/api/v1/instance/info${refresh ? '?refresh=1' : ''}`, { inst: c.origin }); c.serverInfo = d?.admin ? { ...d, fetchedAt: Date.now() } : null; mirror(); } catch { /* fine */ }
}
setInterval(() => connections.forEach(c => { if (c.isAdmin && c.status === 'open') loadServerInfo(c); }), 10 * 60 * 1000);

function onFrame(c, m) {
  switch (m.type) {
    case 'pong': return;
    case 'auth_success':
      c.user = m.user; c.isAdmin = !!m.instance_admin; c.isOwner = !!m.instance_owner;
      if (c.oc) c.info = c.oc.info;
      c.ws.send(JSON.stringify({ type: 'chat_hello' }));
      mirror();
      return;
    case 'account_restricted':
      restrict(c, m.message);
      return;
    case 'account_restored': // Ember is on again: say hello as after any connect (chat_ready then reloads the server list)
      c.restricted = null; c.retry = 0; c.failed = false;
      setStatus(c, 'connecting');
      sendTo(c.origin, { type: 'chat_hello' });
      instanceRestored(); // (the app's lockout too, once Nookara agrees)
      return;
    case 'account_payments_update': // the Nookara account linked for payments changed (19.0c): My account's card
      dispatchEvent(new CustomEvent('ember-payments', { detail: { origin: c.origin, payments: m.payments || null } }));
      return;
    case 'chat_tier_update': // a server's tier purchase moved on (19.0a): Server settings > Plan
      dispatchEvent(new CustomEvent('ember-tier', { detail: { origin: c.origin, ...m } }));
      break;
    case 'chat_error':
      if (m.error === 'account_restricted') { restrict(c, m.message); return; } // (any chat_ / voice_ frame after the notice: no toast per request)
      if (m.request === 'chat_clients_watch') { onInstClientsFrame(c.origin, m); return; } // (not allowed to see them: no row, no toast)
      break;
    case 'chat_clients': // a watched member's live clients (instClients.js)
      onInstClientsFrame(c.origin, m);
      return;
    case 'social_friends_update': case 'social_presence': case 'social_dm_update': case 'social_dm_remove': case 'social_dm_activity':
      socialEvent(c.origin, m); // (as sent: these are not a server's events, nothing in them is namespaced)
      return;
    case 'account_flag_update': // a warning flag on an account changed (PROTOCOL §4c.8)
      accountFlagEvent(c.origin, m);
      nookaraFlagEvent(m.account, m.flag); // (a Nookara DM's person, PROTOCOL §4c.8)
      return;
    case 'social_dm_rewrapped': // someone wrapped earlier messages again for my new key: open them again
      dmRewrapped(m.dm);
      return;
    case 'homeserver_pending': { // (admins) someone asked for an account or a server: Manage shows the queue
      const where = c.info?.homeserver?.domain || hostOf(c.origin);
      toast(m.kind === 'server' ? `${m.request?.account?.username || 'Someone'} asked for a server on ${where}: ${m.request?.name || ''}` : `${m.account?.username || 'Someone'} asked for an account on ${where}.`, true);
      dispatchEvent(new CustomEvent('ember-hs-pending', { detail: { origin: c.origin, kind: m.kind } }));
      return;
    }
    case 'server_request_update': { // my server request was answered
      const r = m.request || {};
      toast(r.status === 'approved' ? `Your server ${r.name} was approved.` : r.status === 'rejected' ? `Your request for ${r.name} was declined${r.reason ? `: ${r.reason}` : '.'}` : `Your request for ${r.name} was updated.`, r.status === 'approved');
      if (r.status === 'approved') loadInstanceData(c.origin).catch(() => {});
      dispatchEvent(new CustomEvent('ember-server-request', { detail: { origin: c.origin, request: r } }));
      return;
    }
    case 'chat_ready':
      if (held) return; // (the account is locked: holdInstances(false) says hello again)
      c.restricted = null;
      c.retry = 0; c.failed = false; c.retryAt = 0;
      setStatus(c, 'open');
      rememberLabel(c);
      voiceSocketReady(c.origin);
      rewatchInstClients(c.origin); // (open profile cards: the new socket doesn't know what the old one watched)
      c.activeAt = Date.now();
      if (c.source === 'home') homeConnected(c.origin);
      if (c.source) dispatchEvent(new CustomEvent('ember-hs-ready', { detail: { origin: c.origin } })); // (push.js: this homeserver gets a pusher)
      loadInstanceData(c.origin).then(() => { catchUp(c.origin); if (autoJoin.has(c.origin)) joinOnce(c); if (c.peeking) { clearTimeout(c.peekT); c.peekT = setTimeout(() => endPeek(c), PEEK_FOR); } });

      // its own accounts, and my profile there follows my Nookara one: bring over what changed while I was away (accountProfile.js)
      if (c.info?.accounts_mode === 'local' && c.info.features?.account_profiles && getToken()) import('./accountProfile.js').then(x => x.syncAccountProfile(c.origin)).catch(() => {});
      if (c.isAdmin) loadServerInfo(c);
      if (c.isAdmin) apiFetch('/api/v1/instance/settings', { inst: c.origin }).then(d => { c.voiceQuota = nookaraInfo(d)?.voice || null; mirror(); }).catch(() => {});
      return;
    case 'instance_restarting':
      toast('Instance restarting…');
      return;
    case 'instance_update':
      c.info = { ...c.info, ...fromInstance(c.origin, m.settings || {}, '/instance') };
      if (m.voice_quota !== undefined) c.voiceQuota = m.voice_quota;
      rememberLabel(c);

      mirror();
      return;
    default: break;
  }
  if (/^chat_message/.test(m.type)) c.activeAt = Date.now(); // (people chatting there keeps it awake)
  if (m.type === 'chat_identity_update' && c.user && m.user?.id === c.user.id) setInstanceUser(c.origin, m.user); // (my own name / picture, changed on another device)
  handleEvent(fromInstance(c.origin, m), c.origin);
}

// ── what an instance holds for me ──
export async function loadInstanceData(origin) {
  const c = connections.get(origin);
  if (!c?.session) return;
  try {
    const [srv, notify] = await Promise.all([apiFetch('/chat/servers', { inst: origin }), apiFetch('/chat/notify', { inst: origin }).catch(() => null)]);
    c.loaded = true; mirror();
    // (these counts are the newest: what was counted live here before goes, also what I read on another device meanwhile)
    patchState(s => ({ servers: [...s.servers.filter(x => x.inst !== origin), ...srv.servers], notify: { ...s.notify, ...(notify?.notify || {}) }, ...dropLive(s, new Set(srv.servers.map(x => x.sid).filter(sid => !s.detail[sid] || s.detail[sid].cached))), ...voiceFromList(s, srv.servers) }));
    if (c.info?.oc) syncOcNotify(); // (your account's copy of its mutes wins over this device's)
    loadEmojis();
    for (const [key] of Object.entries(getState().detail)) if (parseK(key).inst === origin && !srv.servers.some(x => x.sid === key)) { forgetServerCache(key); patchState(s => { const detail = { ...s.detail }; delete detail[key]; return { detail }; }); }
    if (srv.servers.length && c.pending) { c.pending = false; mirror(); }
    // in nothing there, nothing asked for, anyone could join (so no request is waiting) and not on screen: a server you left. Off the list.
    // (Not a homeserver with several servers: being connected there and in none of them yet is normal, e.g. right after adding it)
    if (!srv.servers.length && !c.pending && !autoJoin.has(origin) && !hasSeveral(c.info) && c.info?.community?.join_policy === 'open' && !onScreen(origin) && !c.dmHost && c.source !== 'home') { removeInstance(origin); return; }
    resumeInstanceView(origin);
  } catch (e) { if (e.status === 401) hooks.refresh(origin); }
}

// ── the list ──
const onScreen = origin => { const v = getState().view; return v.inst === origin || (!!v.sid && instOf(v.sid) === origin); };
// you're in no server there any more (left, kicked, banned, it was deleted): it leaves the list on every device
export function forgetIfEmpty(origin) {
  const c = connections.get(origin);
  if (c && !c.dmHost && c.source !== 'home' && !getState().servers.some(x => x.inst === origin)) removeInstance(origin);
}
const newConn = (origin, info) => {
  const off = readManual().has(origin); // (disconnected by hand: stays off, even after a reload, until it's opened or reconnected)
  return { origin, info: info || null, session: loadSessions()[origin] || null, user: null, ws: null, status: off ? 'asleep' : 'connecting', sleep: off ? 'manual' : null, retry: 0, acks: new Map(), isAdmin: false, isOwner: false };
};
function addConnection(origin, info) {
  let c = connections.get(origin);
  if (c) return c;
  c = newConn(origin, info);
  connections.set(origin, c);
  mirror();
  return c;
}
export async function connect(origin) {
  const c = connections.get(origin);
  if (!c || c.busy || held || c.sleep) return; // (asleep / disconnected by hand: wakeInstance)
  c.busy = true;
  clearTimeout(c.timer); c.retryAt = 0;
  let movedTo = null;
  try {
    if (c.ws && c.ws.readyState <= 1) return;
    setStatus(c, 'connecting');
    const hung = new Promise((_, no) => setTimeout(() => no(new Error('instance_unreachable')), 25000)); // a request that never answers is a failed try
    const found = c.info?.oc ? { info: c.info } : await Promise.race([discover(origin), hung]); // (an originChats server says it all in its first frame)
    if (found.movedFrom) { movedTo = found.origin; return; } // (followed below, once this try is over)
    c.info = found.info;
    if (await Promise.race([ensureSession(c), hung])) openSocket(c); else mirror();
  } catch (e) {
    if (e.message === 'instance_moved' && e.moved_to) { movedTo = normOrigin(e.moved_to); return; } // Nookara: that address moved

    if (c.sleep) { c.status = 'asleep'; mirror(); return; } // (disconnected while this try was running)
    if (c.peeking) { sleepInstance(c, 'idle'); return; }
    c.failed = true;
    setStatus(c, e.message === 'insufficient_scope' || e.refused ? 'error' : 'closed', e.message);
    if (!e.refused) scheduleRetry(c, e.restricted ? RESTRICTED_RETRY : waitOf(e));
  } finally { c.busy = false; if (movedTo) moveInstance(origin, movedTo); }
}
// A server moved to a new address: the rail entry, its session (same server, same database) and the saved list follow, and the
// old address is dropped. Nookara rewrote the synced list already; this is for this device's copy (and an open tab).
const moved = new Set();
export async function moveInstance(from, to) {
  const c = connections.get(from);
  if (!c || !to || from === to || moved.has(from)) return;
  moved.add(from);
  try {
    const session = loadSessions()[from], tag = loadSessionTags()[from];
    clearTimeout(c.timer);
    const ws = c.ws; c.ws = null; try { ws?.close(); } catch { /* gone */ }
    instanceVoiceClosed(from);
    registry.delete(from); saveSession(from, null);
    const view = getState().view;
    const wasHere = (view.sid && parseK(view.sid).inst === from) || view.inst === from;
    const order = [...connections.keys()];
    const old = new Map(connections);
    connections.clear();
    for (const o of order) {
      if (o === from) { if (!old.has(to)) connections.set(to, { ...newConn(to), session: session || null, prefs: c.prefs }); }
      else connections.set(o, old.get(o));
    }
    if (session && !old.has(to)) saveSession(to, session, tag);
    const gone = k => parseK(k).inst === from;
    patchState(s => {
      const pick = o => Object.fromEntries(Object.entries(o).filter(([k]) => !gone(k.replace(/^(c|d|g|mm):/, ''))));
      return {
        servers: s.servers.filter(x => x.inst !== from), detail: pick(s.detail), members: pick(s.members), msgs: pick(s.msgs), unread: pick(s.unread), unreadN: pick(s.unreadN), typing: pick(s.typing),
        mentions: pick(s.mentions), srvMentions: pick(s.srvMentions), notify: pick(s.notify), voiceStates: pick(s.voiceStates), lastCid: pick(s.lastCid),
        emojis: (s.emojis || []).filter(x => !gone(x.sid)), instances: [...connections.values()].map(instView),
      };
    });
    toast(`${hostOf(from)} moved to ${hostOf(to)}.`, true);
    await saveList();
    await connect(to);
    if (wasHere) go({ kind: 'instance', inst: to });
  } finally { moved.delete(from); }
}
// the instance refused something for a missing permission (e.g. signing): trade a fresh instance token from the current
// Ember sign-in (which may have been approved for more since) and reconnect. -> the new session's scopes, or null
const renewing = new Map();
export function renewNookaraSession(origin) {
  const c = connections.get(origin);
  if (!c || !nookaraSignsIn(c.info) || !getToken()) return Promise.resolve(null);
  if (!renewing.has(origin)) {
    renewing.set(origin, (async () => {
      try {
        dropSession(c);
        await authNookara(c);
        const d = await me(c).catch(() => null);
        const ws = c.ws; c.ws = null; try { ws?.close(); } catch { /* gone */ }
        openSocket(c);
        return d?.scopes || null;
      } catch (e) { scheduleRetry(c, e.restricted ? RESTRICTED_RETRY : 0); return null; }
    })().finally(() => setTimeout(() => renewing.delete(origin), 30000))); // (at most one try per half minute)
  }
  return renewing.get(origin);
}
// "Retry": start over right now

export function reconnect(origin) {
  const c = connections.get(origin);
  if (!c) return;
  if (c.sleep || c.peeking) { wakeInstance(origin); return; }
  clearTimeout(c.timer); c.retry = 0; c.failed = false; c.retryAt = 0;
  const ws = c.ws; c.ws = null; try { ws?.close(); } catch { /* gone */ }
  connect(origin);
}
// Servers added on this device that Nookara's list hasn't got yet (signed out, or the save didn't go through). Only these go back to
// Nookara when the lists are merged: anything else missing from Nookara's list was removed on another device, so it goes here too.
// (Before, every device pushed its whole list back, so a server removed on one device came back from another one, flashed on
// the rail while it reconnected, and vanished again once it saw you weren't in it. Ikelene 2026-11-13.)
const ADDS = () => `${LIST_CACHE()}:adds`;
const readAdds = () => { try { const v = JSON.parse(localStorage.getItem(ADDS()) || '[]'); return new Set(Array.isArray(v) ? v.map(normOrigin).filter(Boolean) : []); } catch { return new Set(); } };
const writeAdds = set => { try { if (set.size) localStorage.setItem(ADDS(), JSON.stringify([...set])); else localStorage.removeItem(ADDS()); } catch { /* fine */ } };
const readList = () => { try { const v = JSON.parse(localStorage.getItem(LIST_CACHE()) || '[]'); return Array.isArray(v) ? v.map(normOrigin).filter(Boolean) : []; } catch { return []; } };
// always saved here; signed in with Nookara it goes there too (the same list on every device)
const listed = () => [...connections.values()].filter(c => !c.dmHost).map(c => c.origin);
const saveList = () => {
  const urls = listed();
  try { localStorage.setItem(LIST_CACHE(), JSON.stringify(urls)); } catch { /* fine */ }
  return getToken() ? apiFetch(`${EMBER_API}/instances`, { method: 'PUT', body: JSON.stringify({ instances: urls.map(url => ({ url })) }) }).then(d => { writeAdds(new Set()); applyPrefs(d); followMoves(d); }).catch(() => {}) : Promise.resolve();
};
// Nookara saw an old address of a server that moved (PUT /bonfire/instances answers { moved: { old: new } })
function followMoves(d) {
  for (const [from, to] of Object.entries(d?.moved || {})) { const f = normOrigin(from), t = normOrigin(to); if (f && t && connections.has(f)) moveInstance(f, t); }
}
function applyPrefs(d) {
  const labels = { ...savedLabels() };
  for (const i of d?.instances || []) {
    const o = normOrigin(i.url), c = connections.get(o);
    if (c) c.prefs = { muted: !!i.muted, push: i.push !== false };
    if (o && i.name && !c?.info) labels[o] = { name: i.name, icon: i.icon || null }; // (one that already answered keeps what it said)
  }
  writeLabels(labels);
  mirror();
}
// signed in: Nookara's list and this device's, together (Nookara's order first); whatever only this device had goes back to Nookara
async function mergeWithNookara() {
  const d = await apiFetch(`${EMBER_API}/instances`).catch(() => null);
  if (!d?.instances) return;
  const remote = [...new Set(d.instances.map(i => normOrigin(i.url)).filter(Boolean))];
  const adds = readAdds();
  const gone = [...connections.keys()].filter(o => !remote.includes(o) && !adds.has(o)); // removed on another device
  for (const o of gone) await removeInstance(o, { sync: false });
  const order = [...new Set([...remote, ...connections.keys()])];
  const old = new Map(connections);
  connections.clear();
  order.forEach(o => connections.set(o, old.get(o) || newConn(o)));
  applyPrefs(d);
  // Nookara's official server is added to every account once, flagged auto_join: join its community once connected
  for (const i of d.instances) if (i.auto_join) autoJoin.add(normOrigin(i.url));
  order.filter(o => !old.has(o)).forEach(o => connect(o));
  autoJoin.forEach(o => { const c = connections.get(o); if (c?.status === 'open') joinOnce(c); });
  try { localStorage.setItem(LIST_CACHE(), JSON.stringify(order)); } catch { /* fine */ }
  if (order.join() !== remote.join()) saveList();
}
const autoJoin = new Set();
async function joinOnce(c) {
  if (!autoJoin.delete(c.origin)) return;
  try {
    if (c.info?.community && !hasSeveral(c.info) && !getState().servers.some(s => s.inst === c.origin)) await joinCommunity(c.origin);
  } catch { /* banned / full / request-only: Nookara still marks it done, the gate shows the rest */ }
  apiFetch(`${EMBER_API}/instances/default-joined`, { method: 'POST', body: JSON.stringify({ url: c.origin }) }).catch(() => {});
}
// on start: this device's list connects right away, then (signed in) Nookara's list is merged in
export function startInstances() {
  readList().forEach(o => { if (!connections.has(o)) connections.set(o, newConn(o)); }); // (not on the rail yet: see below)
  const home = homeHere(); // a v2 homeserver session: my homeserver is always connected (my account, friends and DMs are on it)
  if (home && !connections.has(home)) connections.set(home, newConn(home));
  const off = readManual();
  for (const c of connections.values()) if (off.has(c.origin)) { c.sleep = 'manual'; c.status = 'asleep'; }
  const go_ = () => { mirror(); [...connections.keys()].forEach(o => connect(o)); }; // (connect skips one already connecting / open)
  if (!getToken()) { go_(); return; }
  // signed in: Nookara's list first (one quick request), so a server removed on another device isn't shown and dropped again;
  // after 2.5 s without an answer this device's list connects anyway
  let started = false;
  const once = () => { if (!started) { started = true; go_(); } };
  const t = setTimeout(once, 2500);
  mergeWithNookara().catch(() => {}).finally(() => { clearTimeout(t); once(); });
}
// the dialog finished (it holds a session): the instance goes on the rail and the list is saved
export async function addInstance(origin, info, got) {
  const c = addConnection(origin, info);
  { const a = readAdds(); a.add(normOrigin(origin)); writeAdds(a); } // (until Nookara's list has it)
  c.info = info || c.info;
  c.dmHost = false;
  if (got) adopt(c, got);
  await saveList();
  if (c.session) { await me(c).catch(() => {}); if (!c.ws) openSocket(c); } else await connect(origin);
  mirror();
  return c;
}
// sync: false = Nookara's list already doesn't have it (removed on another device): just drop it here
export async function removeInstance(origin, { sync = true } = {}) {
  const c = connections.get(origin);
  if (!c) return;
  { const a = readAdds(); if (a.delete(origin)) writeAdds(a); }
  writeManual(origin, false); clearTimeout(c.peekT); clearInterval(c.wakeT); c.wakeT = null;
  if (c.info?.oc || isOcOrigin(origin)) forgetOc(origin);
  else if (c.session && c.sleep) await fetch(`${origin}/api/v1/wake`, { method: 'DELETE', headers: { Authorization: `Bearer ${c.session}` } }).catch(() => {}); // (not "here" any more)
  if (c.session && c.source !== 'home' && !c.oc && !isOcOrigin(origin)) await fetch(`${origin}/api/v1/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${c.session}` } }).catch(() => {});
  clearTimeout(c.timer);
  connections.delete(origin);
  registry.delete(origin);
  saveSession(origin, null);
  const ws = c.ws; c.ws = null; try { ws?.close(); } catch { /* gone */ }
  instanceVoiceClosed(origin);
  const gone = k => parseK(k).inst === origin;
  const view = getState().view;
  patchState(s => {
    const pick = o => Object.fromEntries(Object.entries(o).filter(([k]) => !gone(k.replace(/^(c|d|g|mm):/, ''))));
    return {
      servers: s.servers.filter(x => x.inst !== origin), detail: pick(s.detail), members: pick(s.members), msgs: pick(s.msgs), unread: pick(s.unread), unreadN: pick(s.unreadN), typing: pick(s.typing),
      mentions: pick(s.mentions), srvMentions: pick(s.srvMentions), notify: pick(s.notify), voiceStates: pick(s.voiceStates), lastCid: pick(s.lastCid),
      emojis: (s.emojis || []).filter(x => !gone(x.sid)), instances: [...connections.values()].map(instView),
    };
  });
  if ((view.sid && gone(view.sid)) || view.inst === origin) go({ kind: 'home' });
  if (sync) await saveList();
  else try { localStorage.setItem(LIST_CACHE(), JSON.stringify(listed())); } catch { /* fine */ }
  loadEmojis();
}
// drag and drop on the rail: `from` goes before / after `to`
export async function reorderInstances(from, to, after) {
  if (from === to || !connections.has(from) || !connections.has(to)) return;
  const order = [...connections.keys()].filter(o => o !== from);
  order.splice(order.indexOf(to) + (after ? 1 : 0), 0, from);
  const old = new Map(connections);
  connections.clear();
  order.forEach(o => connections.set(o, old.get(o)));
  mirror();
  await saveList();
}
// join the instance's community (or ask to, per its join policy) - or use an invite code -> { sid } | { pending: true }
// password: for a server that asks for one (join_policy 'password'); an invite code always gets in
// which: the server's id there, on a homeserver with several (none = the one its discovery names)
export async function joinCommunity(origin, code, password, which) {
  const c = connections.get(origin);
  const sid = which ?? (hasSeveral(c?.info) ? null : c?.info?.community?.sid);
  if (!code && sid == null) throw new Error('server_not_found');
  // a server that asks for a captcha first (PROTOCOL §6.10) answers captcha_required: the popup, then the same again with its token
  const d = await withCaptcha(extra => (code
    ? apiFetch(`/chat/join/${encodeURIComponent(String(code).trim().split(/[/#?]/).filter(Boolean).pop())}`, { method: 'POST', inst: origin, body: JSON.stringify(extra) })
    : apiFetch(`/chat/servers/${K(origin, sid)}/join`, { method: 'POST', body: JSON.stringify(password ? { password, ...extra } : extra) })));
  if (d.pending) { c.pending = true; mirror(); return { pending: true }; }
  await loadInstanceData(origin);
  // The server adds a socket to the new server's events only once that socket has finished its chat_hello. A join that lands
  // while the socket is still saying hello (a server added and joined in one go) was left out, so nothing showed up live
  // until a reload: say hello again, which subscribes the socket to every server it is in now.
  const now = connections.get(origin);
  if (now?.ws?.readyState === 1) sendTo(origin, { type: 'chat_hello' });
  return { sid: d.server.sid };
}
export const instanceConn = origin => connections.get(origin);

// ── a v2 homeserver session (no Nookara sign-in): servers connect with it ──
// can this server be connected without asking for a login: it is my homeserver, or it lets other homeservers' accounts in
export const canHomeConnect = (origin, info) => sourceFor(origin, info, !!getToken()) !== 'legacy';
// put it on the rail and sign in there with the homeserver session. -> the connection; throws Error(code) when it says no
// want: { invite, server } being joined, so a rotur sign-in that has to leave the page can come back to it
export async function homeConnect(origin, info, want) {
  if (!canHomeConnect(origin, info)) throw new Error('instance_not_connected');
  const c = addConnection(origin, info);
  c.info = info || c.info; c.dmHost = false;
  if (!c.session) {
    const enter = async () => { if (!(await ensureHome(c, srcOf(c)))) throw Object.assign(new Error(c.error || 'remote_accounts_off'), { status: 403, refused: true }); };
    // (a Rotur account signs in on each homeserver once: asked for now, and then in)
    try { try { await enter(); } catch (e) { if (e?.message !== 'rotur_sign_in' || !(await askRotur(origin, c.info, want))) throw e; await enter(); } }
    catch (e) { if (!getState().servers.some(x => x.inst === origin)) removeInstance(origin, { sync: false }); throw e; }
  }
  await saveList();
  if (!c.ws && !c.sleep) openSocket(c);
  mirror();
  return c;
}
// A DM that lives on another homeserver: connect there (no rail entry, not kept in the list) and wait until it is up.
// -> true when its socket is open; false when it can't be reached or won't let me in (the connection says why)
export async function ensureHost(input) {
  const origin = normOrigin(input);
  if (!origin) return false;
  let c = connections.get(origin);
  if (!c) { c = newConn(origin); c.dmHost = true; connections.set(origin, c); mirror(); }
  if (c.sleep || c.peeking) wakeInstance(origin);
  else if (c.status !== 'open') { clearTimeout(c.timer); c.retry = 0; connect(origin); }
  for (let i = 0; i < 100; i++) {
    if (connections.get(origin) !== c) return false;
    if (c.status === 'open') return true;
    if (['login', 'error', 'banned', 'restricted'].includes(c.status) && !c.busy) return false;
    await new Promise(r => setTimeout(r, 200));
  }
  return c.status === 'open';
}
// the home session ended (signed out, or the homeserver refused it): its connection and the ones made with it go
onSignedOut(origin => {
  const o = normOrigin(origin);
  if (o !== homeWas || homeHere() === o) return; // (another homeserver's session, not the one in use)
  for (const c of [...connections.values()]) {
    if (c.source === 'remote' || c.dmHost) { c.session = null; registry.delete(c.origin); saveSession(c.origin, null); if (c.dmHost) removeInstance(c.origin, { sync: false }); else { const ws = c.ws; c.ws = null; try { ws?.close(); } catch { /* gone */ } setStatus(c, 'login'); } }
    else if (c.origin === o && c.source === 'home') { c.session = null; registry.delete(o); const ws = c.ws; c.ws = null; try { ws?.close(); } catch { /* gone */ } if (getState().servers.some(x => x.inst === o)) setStatus(c, 'login'); else removeInstance(o, { sync: false }); }
  }
});
// my account on an instance changed (its own accounts: I edited my profile there, here or on another device)
export function setInstanceUser(origin, user) {
  const c = connections.get(origin);
  if (!c || !user?.id || (c.user && c.user.id !== user.id)) return;
  c.user = { ...c.user, ...user };
  mirror();
}
// Nookara's per-server push consent (PROTOCOL §12.3): may this server push to me through Nookara, and is it muted
export async function setInstancePrefs(origin, patch) {
  const c = connections.get(origin);
  try {
    const d = await apiFetch(`${EMBER_API}/instances/prefs`, { method: 'PATCH', body: JSON.stringify({ url: origin, ...patch }) });
    if (c) { c.prefs = { muted: !!d?.muted, push: d?.push !== false }; mirror(); }
    toast(patch.muted !== undefined ? (patch.muted ? 'Muted - this server can\'t push to you.' : 'Unmuted.') : patch.push ? 'Push notifications from this server are on.' : 'Push notifications from this server are off.', true);
  } catch (e) { toast(e.message === 'instance_not_in_list' ? "This server isn't in your synced list yet - try again in a moment." : "Couldn't save that."); }
}
// after claiming / changing settings: who I am there now, and what it calls itself
export async function refreshInstance(origin) {
  const c = connections.get(origin);
  if (!c) return;
  if (c.info?.oc) return;
  try { c.info = (await discover(origin)).info; await me(c); } catch { /* keep what we had */ }
  mirror();
}


// ── one-click join (Ikelene 2026-11-13: no "Connect with Nookara" / invite pop-up, just put it on the rail and open it) ──
// An Ember server that signs you in with your Nookara account: connect with this account, join (with the invite code when
// there is one) and open it. -> { sid } | { pending: true, name } | null when it needs the full dialog: signed out, a server
// with its own accounts, one nobody has set up, or one that wants a join password / approval and no invite code was given.
// sid: which server, on a homeserver with several (an address, a Discover card)
export async function quickJoin(input, code, sid) {
  if (!getToken() && !homeHere()) return null;
  const d = await discover(input);
  const info = d.info || {};
  if (info.oc) return null; // (the Add a server dialog hands it to the originChats one)
  const com = communityOf(info, sid);
  if (sid == null && !code && hasSeveral(info)) { const mine = getState().servers.find(x => x.inst === d.origin); if (mine) return { sid: mine.sid }; } // (just the homeserver, and I'm on it already)
  const viaHome = canHomeConnect(d.origin, info); // (a v2 session: my homeserver's own token, or one it signs for that homeserver)
  if (!(viaHome || (getToken() && nookaraSignsIn(info))) || info.claimed === false || !(sid != null || code ? isV2(info) || info.community : com)) return null;
  // one server of a homeserver with many, with my homeserver account: it says itself whether I'm in, asked to wait, or why not
  // (no Add a server dialog: that is for servers with their own logins). Only a join password needs the dialog.
  const direct = viaHome && isV2(info) && (sid != null || code) && (code || com?.join_policy !== 'password');
  if (!code && com && com.join_policy !== 'open' && !direct) return null; // (a server it doesn't list: only asking tells)
  try {
    let c = connections.get(d.origin);
    if (!c?.session && viaHome) c = await homeConnect(d.origin, info, { ...(code ? { invite: code } : {}), ...(sid != null ? { server: String(sid) } : {}) });
    else if (!c?.session) c = await addInstance(d.origin, info, await nookaraSession(d.origin));
    else if (c.status !== 'open') await connect(d.origin);
    // in it already (with several servers there, an invite or an address is for one of them: being in another doesn't count)
    const already = getState().servers.find(x => x.inst === d.origin && (sid != null ? x.sid === K(d.origin, sid) : !(isV2(info) && code)));
    if (already) return { sid: already.sid };
    const r = await joinCommunity(d.origin, code, undefined, sid);
    return r.pending ? { pending: true, name: com?.name } : r;
  } catch (e) {
    if (direct && e && typeof e === 'object') e.direct = true; // (joinAndOpen says why, in plain words)
    throw e;
  }
}
// An originChats server: signing in there is joining it. The connection goes on the rail once it let me in; a refusal (its code: what it
// wants to hear) takes a new one off again. password / invite / application: what it asked for. -> { sid }
export async function joinOc(origin, info, { password, invite, application } = {}) {
  const had = connections.has(origin);
  const c = addConnection(origin, info);
  const mine = getState().servers.find(x => x.inst === origin);
  if (mine && c.status === 'open') return { sid: mine.sid };
  clearTimeout(c.timer); c.info = info || c.info; c.sleep = null; writeManual(origin, false);
  const oc = ocClient(c);
  if (password) oc.setPassword(password);
  oc.invite = invite || null; oc.application = application ?? null;
  adopt(c, { session: c.session || FRESH });
  const ws = c.ws; c.ws = null; try { ws?.close(); } catch { /* gone */ }
  openSocket(c);
  try { await oc.whenReady(); }
  catch (e) { if (!had) await removeInstance(origin, { sync: false }); throw e; }
  { const a = readAdds(); a.add(origin); writeAdds(a); }
  await saveList();
  if (!getState().servers.some(x => x.inst === origin)) await loadInstanceData(origin);
  return { sid: K(origin, oc.sid) };
}
// A link to a place on an originChats server (tokens.js parseEmberLink): there when I'm in that server, else the way in (and then there)
export async function openOcPlace(link) {
  const c = connections.get(link.inst);
  if (!c?.info?.oc || !getState().servers.some(x => x.inst === link.inst)) { dispatchEvent(new CustomEvent('vc-dialog', { detail: { kind: 'oc-join', origin: link.inst, then: link } })); return; }
  if (c.status !== 'open' || !link.oc.channel) { openLink(link.hash); return; } // (asleep or reconnecting: opening it wakes it)
  const at = await ocClient(c).placeOf(link.oc).catch(() => null);
  if (!at?.cid) { openLink(link.hash.replace(/\/c[0-9a-f]{10}$/, '')); toast("That channel doesn't show in Ember, or you can't see it."); return; }
  if (link.oc.message && !at.mid) toast('That message is gone - it may have been deleted.');
  openLink(`${link.hash}${at.mid ? `/${at.mid}` : ''}`);
}
// Join buttons (invite embeds, the invite pop-up, Discover): straight in when it can, the Add a server dialog when it can't
export async function joinAndOpen(origin, code, sid, { oc = false } = {}) {
  if (oc || isOc(origin) || isOcOrigin(normOrigin(origin))) { dispatchEvent(new CustomEvent('vc-dialog', { detail: { kind: 'oc-join', origin: normOrigin(origin), invite: code } })); return false; }
  const dialog = () => dispatchEvent(new CustomEvent('vc-dialog', { detail: { kind: 'add-instance', url: origin, ...(code ? { invite: code } : {}), ...(sid != null ? { server: String(sid) } : {}) } }));
  let r = null;
  try { r = await quickJoin(origin, code, sid); }
  catch (e) {
    if (e?.direct) { toast(createErrorText(e)); return false; } // (a homeserver's server turned my account away: say why, no login dialog)
    r = null; // (anything odd: the dialog shows what went wrong)
  }
  if (!r) { dialog(); return false; }
  if (r.pending) { toast(`Asked to join ${r.name || 'the server'}.`, true); return true; }
  go({ kind: 'server', sid: r.sid });
  return true;
}

// ── servers by address (slug@domain, on a homeserver with many servers) ──
// the domain's homeserver (its /.well-known/ember may point somewhere else), then that homeserver's id for the slug
// (an invite link whose host isn't the domain, { slug, origin }: that origin's discovery doc says which homeserver it is)
// -> { origin, sid, slug, address }; throws an Error whose message createErrorText (addresses.js) puts in plain words
export async function resolveAddress({ slug, domain, origin: at }) {
  let hs;
  try { hs = await locate(at ? { origin: normOrigin(at), domain: domain || hostOf(at) } : domain); }
  catch (e) { throw new Error(e?.code === 'unreachable' ? 'instance_unreachable' : 'not_an_instance'); }
  if (!domain) domain = (hs.doc?.homeserver && typeof hs.doc.homeserver === 'object' && hs.doc.homeserver.domain) || hostOf(at);
  const origin = normOrigin(hs.origin);
  if (!origin) throw new Error('not_an_instance');
  const path = `/api/v1/servers/resolve?address=${encodeURIComponent(`${slug}@${domain}`)}`;
  let r;
  try { r = connections.get(origin)?.session ? await apiFetch(path, { inst: origin }) : await plain(origin, path, null, 'GET'); }
  catch (e) {
    if (e.status === 404 && !['server_not_found', 'wrong_homeserver'].includes(e.message)) throw new Error(hs.protocol_version >= 2 ? 'server_not_found' : 'not_found'); // (an older server has no addresses)
    throw e;
  }
  if (r?.sid == null) throw new Error('server_not_found');
  return { origin, sid: String(r.sid), slug: r.slug || slug, address: r.address || `${slug}@${domain}` };
}
// ── invite links: <invites.url_base><code> (servers have no addresses people see any more) ──
// the homeserver behind the link (the link's host says, /.well-known/ember), then the invite there (GET /api/v1/invite/<code>,
// public). A one-segment link that is no invite but an older https://<domain>/i/<slug> link to a listed server: that server.
// inv: { code, origin, slug? } -> { origin, sid, code, server } (server: the invite's server view, null for a listed one)
export async function resolveInvite(inv) {
  const link = inv.link || `${normOrigin(inv.origin)}/i/${encodeURIComponent(inv.code)}`;
  let r = null;
  try { r = await fetch(link, { credentials: 'omit', redirect: 'follow', headers: { Accept: 'application/json' } }); } catch { r = null; } // (a host that doesn't let other sites read it: asked the other way below)
  const d = r?.ok ? await r.json().catch(() => null) : null;
  if (d?.server?.sid != null) {
    let origin = null;
    try { origin = normOrigin(new URL(r.url || link).origin); } catch { /* no */ }
    if (origin) return { origin, domain: (String(d.server.address || '').split('@')[1]) || hostOf(origin), sid: String(d.server.sid), code: d.code || null, url: d.url || null, server: { ...d.server, icon: d.server.icon_url || d.server.icon || null } };
  }
  let hs;
  try { hs = await locate({ origin: normOrigin(inv.origin), domain: hostOf(inv.origin) }); }
  catch (e) { throw new Error(e?.code === 'unreachable' ? 'instance_unreachable' : 'not_an_instance'); }
  const origin = normOrigin(hs.origin);
  if (!origin) throw new Error('not_an_instance');
  const domain = (hs.doc?.homeserver && typeof hs.doc.homeserver === 'object' && hs.doc.homeserver.domain) || hs.domain;
  let res = null;
  try { res = await fetch(`${origin}/api/v1/invite/${encodeURIComponent(inv.code)}`, { credentials: 'omit', headers: { Accept: 'application/json' } }); }
  catch { throw new Error('instance_unreachable'); }
  if (res.ok) {
    const server = fromInstance(origin, await res.json().catch(() => ({})), '/invite').server || null;
    if (server?.sid == null) throw new Error('invalid_invite');
    return { origin, domain, sid: String(server.sid).split('|').pop(), code: inv.code, server };
  }
  if (res.status === 404 && inv.slug) {
    const at = await resolveAddress({ slug: inv.slug, origin: inv.origin }).catch(() => null);
    if (at) return { origin: at.origin, domain, sid: at.sid, code: null, server: null };
  }
  throw new Error(res.status === 404 ? 'invalid_invite' : 'instance_unreachable');
}
// a pasted or opened invite link: signed out, what server it is first (AddressInvite.jsx); else in (or the way in)
export async function joinByInvite(inv) {
  if (!getToken() && !homeHere()) { dispatchEvent(new CustomEvent('vc-invite', { detail: { address: { code: inv.code, origin: inv.origin, link: inv.link || null, slug: inv.slug || null } } })); return true; }
  let at;
  try { at = await resolveInvite(inv); } catch (e) { toast(createErrorText(e)); return false; }
  const mine = connections.get(at.origin) && getState().servers.find(x => x.sid === K(at.origin, at.sid));
  if (mine) { go({ kind: 'server', sid: mine.sid }); return true; }
  return joinAndOpen(at.origin, at.code || undefined, at.sid);
}
// typed, pasted or opened (#/i/slug@domain/code): find the server, then the usual join (straight in when it can, the Add a
// server dialog when it has to ask). -> true when it went somewhere, false when it isn't an address or didn't work (a toast says why)
export async function joinByAddress(input) {
  const a = typeof input === 'string' ? anyInvite(input) || parseAddress(input) : input;
  if (a?.code && !a.slug && a.origin) return joinByInvite(a);
  if (a?.link && a.origin) return joinByInvite(a); // (a one-segment /i/ link: a code, or an older listed server's slug)
  if (!a?.slug || !(a.domain || a.origin)) return false;
  // signed out: what server it is, with the homeserver sign-in (AddressInvite.jsx), never a server's own login
  if (!getToken() && !homeHere()) { dispatchEvent(new CustomEvent('vc-invite', { detail: { address: { slug: a.slug, domain: a.domain, origin: a.origin, code: a.code || null } } })); return true; }
  let at;
  try { at = await resolveAddress(a); } catch (e) { toast(createErrorText(e)); return false; }
  const mine = connections.get(at.origin) && getState().servers.find(x => x.sid === K(at.origin, at.sid));
  if (mine) { go({ kind: 'server', sid: mine.sid }); return true; }
  return joinAndOpen(at.origin, a.code || undefined, at.sid);
}
