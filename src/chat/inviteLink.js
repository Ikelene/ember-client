// Ember invite links, recognised in message text so they show as an invite card (LinkEmbeds.jsx InviteEmbed):
//   https://ember.nookara.cc/#/invite/<code>                    (a Nookara-hosted server)
//   https://ember.nookara.cc/#/i/<instance origin, encoded>/invite/<code>
//   https://<instance>/invite/<code>                                  (the instance's own invite page)
// The server (unfurl.js) makes the card data - the instance is asked from Nookara, never from the browser.
import { shortLinkHash } from './shortLinks.js';
import { parseOcInvite } from './oc/text.js';
import { parseAddress, parseInviteUrl, parseInviteLink } from './addresses.js';
const NOOKARA_HOST =/^(www\.)?((?:ember\.)?nookara\.cc|velora\.ikelene\.net)$/i;
const CODE = '[A-Za-z0-9]{4,32}';
const HASH_OWN = new RegExp(`^#/invite/(${CODE})/?$`);
const HASH_INST = new RegExp(`^#/i/([^/]+)/invite/(${CODE})/?$`);
const PATH_INV = new RegExp(`^/invite/(${CODE})/?$`);

// -> { inst: origin | null (Nookara), code, sure } or null. sure = certainly an Ember invite (so its link can hide behind the card);
// a plain https://host/invite/code only counts as sure on nookara.cc hosts: other sites have /invite/ links too (chime.ikelene.net).
export function inviteRef(href) {
  let u;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (NOOKARA_HOST.test(u.hostname)) {
    const short = shortLinkHash(u.pathname); // ember.nookara.cc/invite/<code>, /invite/<instance host>/<code>
    if (!short && !/^\/(chat\/?)?$/.test(u.pathname)) return null;
    const hash = short || u.hash;
    let m = HASH_OWN.exec(hash);
    if (m) return { inst: null, code: m[1], sure: true };
    m = HASH_INST.exec(hash);
    if (!m) return null;
    try { const o = new URL(decodeURIComponent(m[1])); return o.protocol === 'https:' ? { inst: o.origin, code: m[2], sure: true } : null; } catch { return null; }
  }
  const m = PATH_INV.exec(u.pathname);
  if (!m || u.protocol !== 'https:') return null;
  return { inst: u.origin, code: m[1], sure: /(^|\.)nookara\.cc$/i.test(u.hostname) };
}
// links Ember has a card or player of its own for, also where the server makes the previews itself (originChats servers)
export const hasOwnCard = u => !!(addressInviteRef(u) || inviteRef(u)?.sure || giftRef(u) || paymentRef(u) || glintRef(u) || driveRef(u) || forumRef(u) || siteRef(u)) || /^https?:\/\/(?:(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?|shorts\/|live\/)|youtu\.be\/)/i.test(u);

// Nookara Pro gifts (Nookara pro-gifts.js), shown as a gift card (Gifts.jsx GiftEmbed) that opens the gift popup:
//   https://nookara.cc/gift/<code>               (the website's gift page)
//   https://ember.nookara.cc/gift/<code>         (Ember's short link)
//   https://ember.nookara.cc/#/gift/<code>       (and /chat#/gift/<code> on the Nookara hosts)
// <code>: 16 letters and digits. -> { code, sure: true } or null
const GIFT_CODE = /^[A-Za-z0-9]{16}$/;
export function giftRef(href) {
  let u;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password || !NOOKARA_HOST.test(u.hostname)) return null;
  let m = /^\/gift\/([^/]+)\/?$/.exec(u.pathname);
  if (m && !u.hash && !u.search && GIFT_CODE.test(m[1])) return { code: m[1], sure: true };
  if (/^\/(chat\/?)?$/.test(u.pathname) && (m = /^#\/gift\/([^/]+)\/?$/.exec(u.hash)) && GIFT_CODE.test(m[1])) return { code: m[1], sure: true };
  return null;
}

// Nookara payment links, shown as a payment card (LinkEmbeds.jsx PaymentEmbed; unfurl.js makes the data):
//   https://nookara.cc/pay/<username>          (pay a person)
//   https://nookara.cc/pay/bp_<32 hex>         (a bot's payment request)
//   https://nookara.cc/payment/<32 hex>        (a payment request, e.g. from a project or a chat bot)
// -> { kind: 'user' | 'bot' | 'request', sure: true } or null
export function paymentRef(href) {
  let u;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' || !NOOKARA_HOST.test(u.hostname) || u.hash) return null;
  if (/^\/payment\/[a-f0-9]{32}\/?$/.test(u.pathname)) return { kind: 'request', sure: true };
  if (/^\/pay\/bp_[a-f0-9]{32}\/?$/.test(u.pathname)) return { kind: 'bot', sure: true };
  if (/^\/pay\/[A-Za-z0-9_.-]{2,32}\/?$/.test(u.pathname)) return { kind: 'user', sure: true };
  return null;
}
// Glint clips, shown as a clip card with Ember's player (LinkEmbeds.jsx GlintEmbed; unfurl.js reads the clip page):
//   https://clips.nookara.cc/c/<10-char id>, or the old https://ikelene.net/glint/c/<10-char id> in older messages
// -> { id, sure: true } or null
export function glintRef(href) {
  let u;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' || u.port) return null;
  const onClips = /^clips\.nookara\.cc$/i.test(u.hostname);
  if (!onClips && !/^(www\.)?ikelene\.net$/i.test(u.hostname)) return null;
  const m = (onClips ? /^\/c\/([A-Za-z0-9]{10})\/?$/ : /^\/glint\/c\/([A-Za-z0-9]{10})\/?$/).exec(u.pathname);
  return m ? { id: m[1], sure: true } : null;
}
// Nookara Drive + Forums links, shown as their own cards (LinkEmbeds.jsx; service-embeds.js on the server makes the data). Only the real hosts over https with
// nothing odd in the address count, so a lookalike can't get a card that looks like ours. Ember asks Nookara for these, never the instance a message is on.
function serviceUrl(href, host) {
  let u;
  try { u = new URL(href); } catch { return null; }
  return u.protocol === 'https:' && u.hostname.toLowerCase() === host && !u.port && !u.username && !u.password ? u : null;
}
//   https://drive.nookara.cc/#/s/<32 hex>[/<20 hex>]  a share link, or something inside a shared folder
//   https://drive.nookara.cc/#/drive/<20 hex>         someone's own view of their Drive: its card only ever says "not available", so its link stays in the text
// -> { service: 'drive', sure } or null
export function driveRef(href) {
  const u = serviceUrl(href, 'drive.nookara.cc');
  if (!u || u.pathname !== '/' || u.search) return null;
  if (/^#\/s\/[0-9a-f]{32}(\/[0-9a-f]{20})?\/?$/.test(u.hash)) return { service: 'drive', sure: true };
  return /^#\/drive\/[0-9a-f]{20}\/?$/.test(u.hash) ? { service: 'drive', sure: false } : null;
}
//   https://forums.nookara.cc/t/<id>[?page=n][#p<id>], /c/<slug>, /u/<name>
// -> { service: 'forum', sure: true } or null
export function forumRef(href) {
  const u = serviceUrl(href, 'forums.nookara.cc');
  if (!u) return null;
  const path = u.pathname.replace(/\/+$/, '');
  return /^\/(t\/[1-9][0-9]{0,18}|c\/[^/]+|u\/[^/]+)$/.test(path) ? { service: 'forum', sure: true } : null;
}
//   https://s-<name>.nookara.cc/<any page>  a Nookara Site
//   https://<a custom address>/<any page>      one of the addresses staff attached to a site (Nookara's list: GET /sites/api/hosts, kept here and refreshed)
// -> { service: 'site', sure: false } or null (not sure: a site can have its own preview turned on, then the link is a plain one)
let customSiteHosts = new Set();
const siteHostListeners = new Set();
let siteHostsAt = 0;
// fetch(url) -> the list; asked at most every 30 minutes (5 after it failed: every message with a link asks), listeners hear when it changes (LinkEmbeds re-asks for those links' cards)
export function loadSiteHosts(fetchList) {
  if (Date.now() - siteHostsAt < 30 * 60 * 1000) return;
  siteHostsAt = Date.now();
  fetchList().then(d => {
    const next = new Set((Array.isArray(d?.hosts) ? d.hosts : []).map(h => String(h).toLowerCase()).filter(h => /^[a-z0-9.-]{4,253}$/.test(h)));
    if (next.size === customSiteHosts.size && [...next].every(h => customSiteHosts.has(h))) return;
    customSiteHosts = next;
    siteHostListeners.forEach(f => f());
  }).catch(() => { siteHostsAt = Date.now() - 25 * 60 * 1000; });
}
export function onSiteHosts(f) { siteHostListeners.add(f); return () => siteHostListeners.delete(f); }
export function siteRef(href) {
  let u;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  return (/^s-[a-z0-9](?:[a-z0-9-]{0,59}[a-z0-9])?\.nookara\.cc$/.test(h) && !/--/.test(h)) || customSiteHosts.has(h) ? { service: 'site', sure: false } : null;
}
// Invites to a server by its address (addresses.js), shown as an invite card (LinkEmbeds.jsx AddressInviteEmbed):
//   https://<domain>/i/<slug>/<code>                  (any client can open it: the homeserver's page lists them)
//   <a homeserver's invites.url_base><slug>/<code>    (one whose links aren't on its domain, e.g. http://localhost:4102/i/)
//   https://<an Ember app>/#/i/<slug>@<domain>/<code>
// A homeserver this device uses is known (setInviteHomes): its links hide behind the card. Anyone can have /i/ paths on a
// site, so an unknown domain's https://<domain>/i/... gets the card but keeps its link in the text.
let inviteHomes = { domains: new Set(), bases: [] };
// homes: [{ domain, bases: [url prefixes its invite links start with] }] (store.js keeps it in step with the connected homeservers)
// (origin: the homeserver itself, which a link on another host - url_base https://nookara.cc/i/ - is about)
export function setInviteHomes(homes) {
  inviteHomes = { domains: new Set(homes.map(h => h.domain).filter(Boolean)), bases: homes.flatMap(h => h.bases || []).filter(Boolean), homeOf: homes.flatMap(h => (h.bases || []).filter(Boolean).map(b => [b, h.origin || null])) };
}
// -> { slug, domain?, origin?, code, sure } or null
export function addressInviteRef(href) {
  const s = String(href || '');
  if (!/^https?:\/\/\S+$/i.test(s)) return null;
  const a = parseAddress(s);
  if (a?.code) return { slug: a.slug, domain: a.domain, address: a.address, code: a.code, sure: /#\/i\//.test(s) || inviteHomes.domains.has(a.domain) };
  const base = (inviteHomes.homeOf || []).find(([b]) => s.startsWith(b));
  const n = parseInviteLink(s); // <url_base><code>, the form invites have now
  const hs = base?.[1] ? { hsOrigin: base[1] } : {};
  if (n && base) return { ...n, ...hs, sure: true };
  const l = parseInviteUrl(s);
  return l && base ? { ...l, ...hs, sure: true } : null;
}
// what a link to a card is called where the card itself isn't shown (a reply preview)
export function embedLabel(href) {
  if (inviteRef(href)?.sure || addressInviteRef(href)?.sure || parseOcInvite(href)) return 'Server Invite';
  if (giftRef(href)) return 'Nookara Pro Gift';
  if (paymentRef(href)) return 'Payment';
  if (glintRef(href)) return 'Glint Clip';
  if (driveRef(href)) return 'Nookara Drive';
  if (forumRef(href)) return 'Nookara Forums';
  return null;
}
// a line that is only an invite / payment / Glint clip / Drive share / Forums link: the link hides (the card replaces it)
export function isHiddenInviteLine(line) {
  const t = String(line || '').trim();
  if (!/^https?:\/\/\S+$/.test(t)) return false;
  return !!(inviteRef(t)?.sure || addressInviteRef(t)?.sure || parseOcInvite(t) || giftRef(t) || paymentRef(t) || glintRef(t) || driveRef(t)?.sure || forumRef(t));
}
