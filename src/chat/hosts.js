import { OLD_HOST, OLD_ORIGIN } from '../compat.js';
import { APP, routeToPath, pathToRoute } from './routePaths.js';
// Where Ember / Nookara live. Three hosts count as "home": the old velora.ikelene.net, nookara.cc (the app under /chat)
// and ember.nookara.cc (the app at its root, same backend, so API + websocket are same-origin there too).
export const EMBER_HOST = 'ember.nookara.cc';
export const NOOKARA_ORIGIN = 'https://nookara.cc';
export const EMBER_ORIGIN = `https://${EMBER_HOST}`;
export const HOME_HOSTS = [EMBER_HOST, 'nookara.cc', OLD_HOST];
export const isHomeHost = h => HOME_HOSTS.includes(String(h || '').toLowerCase().replace(/^www\./, ''));
const here = () => { try { return location.hostname.toLowerCase(); } catch { return ''; } };
export const onEmberHost = () => here() === EMBER_HOST;
// is this page the web client (as opposed to a desktop / android shell)? /chat on the Nookara-era hosts, the root on ember.nookara.cc
export const onWebClientPath = () => onEmberHost() || /^\/chat(\/|$)/.test(location.pathname);
// path the client lives at, for history.pushState and sign-in return links
export const clientPath = () => (onEmberHost() ? APP : '/chat'); // (ember.nookara.cc's root is its homepage since 2026-12-09)
// shareable link to a view hash such as '#/s/1': always the canonical Ember host (a local dev server keeps its own origin)
export const shareLink = hash => (/^(localhost|127\.|\[::1\])/i.test(here()) ? `${location.origin}/chat${hash}` : `${EMBER_ORIGIN}${routeToPath(hash)}`);
// a hosted instance's address: <slug> -> https://e-<slug>.nookara.cc (older ones: e_<slug>.nookara.cc, <slug>-bonfire.ikelene.net)
export const INSTANCE_DOMAIN = 'nookara.cc';
// e_<slug>.nookara.cc (2026-10-30/31, before the dash: OpenSSL clients reject underscores) is read as e-<slug>.nookara.cc, so saved
// entries, invites and typed addresses go straight to the dash host. -> the host to use
export const hostedAlias = host => String(host || '').toLowerCase().replace(/^e_([a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9]))\.nookara\.cc$/, 'e-$1.nookara.cc');
// URL for history.pushState / replaceState of a view hash ('#/home'): /chat#.. on the Nookara-era hosts, /#.. on ember.nookara.cc
// (on ember.nookara.cc: a clean path, routePaths.js - /app/chat.nookara.cc/<server>/<channel name>)
let channelNamer = null;
export const setChannelNamer = f => { channelNamer = f; };
export const clientUrl = hash => (onEmberHost() ? routeToPath(hash, channelNamer) : `/chat${hash || ''}`);
// the #/ route the address bar stands for: the real #/ part when there is one, else (ember.nookara.cc) the clean path read back
export const routeHash = () => {
  const h = location.hash;
  if (h && h !== '#') return h;
  return onEmberHost() ? pathToRoute(location.pathname) || '' : h;
};
// a path on the Nookara website (/me, /u/name, /upgrade...). ember.nookara.cc serves only the chat, so there it becomes an
// absolute nookara.cc link (callers open it in a new tab); elsewhere it stays relative.
export const siteHref = p => (onEmberHost() ? `${NOOKARA_ORIGIN}${p}` : p);
export const notifLinkUrl = link => {
  const l = typeof link === 'string' ? link.trim() : '';
  if (l.startsWith('/') && !l.startsWith('//')) return `${NOOKARA_ORIGIN}${l}`;
  return /^https?:\/\//i.test(l) ? l : null;
};
export const openSite = p => { window.open(siteHref(p), '_blank', 'noopener,noreferrer'); };
// "Sign in with Nookara" on ember.nookara.cc: a popup on nookara.cc posts the token back (no navigation, no site login page)
export const AUTH_POPUP_URL = () => `${NOOKARA_ORIGIN}/auth/popup?client=ember&origin=${encodeURIComponent(location.origin)}`;
export const AUTH_ORIGINS = [NOOKARA_ORIGIN, OLD_ORIGIN];
