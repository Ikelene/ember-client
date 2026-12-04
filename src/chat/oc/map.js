// originChats (rotur's chat platform) -> Ember's shapes. An originChats server has its own ids (channel names, uuids, role names);
// Ember's tokens, links and stores want the ones an ember-server makes, so everything here gets one that is worked out from the
// original and is therefore the same after a reload and on every device. Only links.js is imported: the node tests load this file.
// VELORA docs/ORIGINCHATS.md says what maps to what and what doesn't exist over there.

import { OC_LINK, iconOfName, ocPlaceLink, parseOcLink } from './links.js';

export const OC_SOFTWARE = 'originchats';
export const ROTUR = 'rotur.dev';
export const NOOKARA_HOST = 'nookara.cc';
// the commands a server that lets accounts from other home servers in has (what Discover looks for)
export const FEDERATION_COMMANDS = ['federation_get', 'federation_update', 'federation_url_add', 'federation_url_remove'];
export const federates = hs => Array.isArray(hs?.capabilities) && FEDERATION_COMMANDS.every(c => hs.capabilities.includes(c));

// Ember's permission bits (perms.js P)
const BITS = { SEND: 1, MANAGE_MESSAGES: 64, MENTION_EVERYONE: 128, ATTACH: 256, ADD_REACTIONS: 65536, EMBED_LINKS: 131072, READ_HISTORY: 262144, EXTERNAL_EMOJIS: 524288, PIN: 1048576 };
const NAMES = { send_messages: BITS.SEND, manage_messages: BITS.MANAGE_MESSAGES, attach_files: BITS.ATTACH, add_reactions: BITS.ADD_REACTIONS, embed_links: BITS.EMBED_LINKS, read_message_history: BITS.READ_HISTORY, use_external_emojis: BITS.EXTERNAL_EMOJIS, pin_messages: BITS.PIN, view_channel: 1024 };
const ALL = Object.values(NAMES).reduce((a, b) => a | b, 0);
export const BASE_PERMS = BITS.SEND | BITS.ATTACH | BITS.ADD_REACTIONS | BITS.EMBED_LINKS | BITS.READ_HISTORY | BITS.EXTERNAL_EMOJIS;

// 53 bits of a string (cyrb53)
function hash(str) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); a = Math.imul(a ^ ch, 2654435761); b = Math.imul(b ^ ch, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}
const h10 = str => hash(str).toString(16).padStart(14, '0').slice(-10);
export const sidOf = host => `s${h10(`server:${host}`)}`;
export const cidOf = (name, thread) => `c${h10(thread ? `thread:${thread}` : `channel:${name}`)}`;
export const ridOf = id => `r${h10(`role:${id}`)}`;
export const eidOf = (host, id) => `e${h10(`${host}/${id}`)}`;
const str = v => (typeof v === 'string' ? v : '');
const httpUrl = u => (/^https?:\/\//i.test(str(u)) ? u : null);

// ── the sign-in key ──
// originChats-<the server's own address>-<32 characters>: only one that names the server this socket is on may go to Nookara.
// (A server that passed on another server's key would get a validator it could sign in there with, as me.)
export function keyIsFor(key, origin) {
  const m = /^originChats-(https?:\/\/.+)-([A-Za-z0-9_-]{32})$/.exec(str(key));
  if (!m) return false;
  try { const u = new URL(m[1]); return u.origin === origin && u.pathname === '/' && !u.search && !u.hash && !u.username; } catch { return false; }
}

// ── what the handshake says -> what an instance's /.well-known/ember would ──
export function infoFrom(hs, origin) {
  const host = new URL(origin).host, s = hs?.server || {};
  const mode = hs?.access_control?.mode || 'open';
  const sid = sidOf(host);
  return {
    software: OC_SOFTWARE, name: str(s.name) || host, icon_url: httpUrl(s.icon), banner_url: httpUrl(s.banner), description: '', claimed: true,
    accounts_mode: 'nookara', features: {}, registration: 'closed', public_url: origin, protocol_version: 1,
    community: { sid, name: str(s.name) || host, icon_url: httpUrl(s.icon), banner_url: httpUrl(s.banner), join_policy: joinPolicy(mode, hs?.access_control?.has_password) },
    oc: {
      version: str(hs?.version) || null, owner: str(s.owner?.name) || null, federates: federates(hs), auth_mode: hs?.auth_mode || 'rotur', mode, has_password: !!hs?.access_control?.has_password,
      max_length: Number(hs?.limits?.post_content) || 2000, capabilities: Array.isArray(hs?.capabilities) ? hs.capabilities : [],
    },
  };
}
const joinPolicy = (mode, pass) => ({ open: 'open', password: 'password', invite: 'invite', application: 'request', whitelist: 'invite' }[mode] || (pass ? 'password' : 'open'));

// ── people ──
// an account from elsewhere is "<id>~<host>" / "<name>~<host>", a rotur one is plain, the server's own is "USR:local_<name>"
export function splitHost(v) { const s = str(v), i = s.lastIndexOf('~'); return i > 0 ? { id: s.slice(0, i), host: s.slice(i + 1).toLowerCase() } : { id: s, host: null }; }
const PRINCIPAL = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}@[a-z0-9.-]{1,253}$/;
const principal = (id, host) => { const p = `${id}@${host}`; return PRINCIPAL.test(p) ? p : `x${h10(p)}@${/^[a-z0-9.-]{1,253}$/.test(host) ? host : 'unknown'}`; };
export function personOf(u, server) {
  const oid = str(u.id) || str(u.username);
  const local = /^USR:/i.test(oid);
  const at = local ? { id: oid.replace(/^USR:(local_)?/i, ''), host: server } : splitHost(oid);
  const host = at.host || ROTUR;
  const plain = local ? (str(u.username).replace(/^USR:(local_)?/i, '') || at.id) : splitHost(u.username).id || at.id;
  const pfp = httpUrl(u.pfp);
  const extra = { ...(u.bot ? { bot: true } : {}), ...(str(u.nickname) ? { nick: u.nickname } : {}) };
  if (host === NOOKARA_HOST && /^[1-9]\d{0,15}$/.test(at.id)) { // a Nookara account: the same person as anywhere else in Ember
    return { id: `v:${at.id}`, kind: 'velora', velora_id: Number(at.id), username: plain, display_name: str(u.nickname) || plain, pfp, ...extra };
  }
  return { id: principal(at.id, host), kind: 'remote', remote: true, domain: host, username: `${plain}@${host}`, handle: `${plain}@${host}`, display_name: str(u.nickname) || plain, velora_id: null,
    pfp: pfp || (host === ROTUR && !u.bot && /^[0-9a-f-]{36}$/i.test(at.id) ? `https://avatars.rotur.dev/${at.id}` : null), ...(httpUrl(u.profile) && !local ? { profile_url: u.profile } : {}), ...extra };
}

// ── roles and what they let me do ──
export function rolesFrom(val) {
  const list = Object.entries(val && typeof val === 'object' ? val : {}).map(([name, r]) => ({ ...r, name: str(r?.name) || name, key: name }));
  list.sort((a, b) => (Number(b.position) || 0) - (Number(a.position) || 0)); // (0 is the top over there, the biggest number is the top here)
  return list.map((r, i) => ({
    key: r.key, oid: str(r.id) || r.key,
    view: {
      rid: ridOf(str(r.id) || r.key), name: r.key, color: colorOf(r.color), icon: null, position: r.key === 'user' ? 0 : i + 1, permissions: r.key === 'user' ? BASE_PERMS : 0, hoist: !!r.hoisted && r.key !== 'user',
      mentionable: false, is_default: r.key === 'user', permission_names: [], upload_max_mb: null,
    },
  }));
}
const colorOf = c => (/^#[0-9a-f]{6}$/i.test(str(c)) ? c : /^#[0-9a-f]{3}$/i.test(str(c)) ? `#${c.slice(1).replace(/./g, '$&$&')}` : null);
// a channel's permission is a list of role names: "!name" keeps a role out, a list with no plain names lets everyone else in
export function allows(list, mine) {
  if (mine.includes('owner')) return true;
  const l = Array.isArray(list) ? list.map(String) : typeof list === 'string' ? [list] : [];
  if (l.some(r => r[0] === '!' && mine.includes(r.slice(1)))) return false;
  const yes = l.filter(r => r[0] !== '!');
  return !yes.length || yes.some(r => mine.includes(r));
}
export function channelBits(permissions, mine, { locked = false } = {}) {
  const p = permissions || {}, can = k => allows(p[k], mine);
  let b = NAMES.view_channel | BITS.READ_HISTORY | BITS.EMBED_LINKS | BITS.EXTERNAL_EMOJIS;
  if (can('send') && !locked) b |= BITS.SEND | BITS.ATTACH;
  if (can('react')) b |= BITS.ADD_REACTIONS;
  if (can('delete')) b |= BITS.MANAGE_MESSAGES;
  if (can('pin')) b |= BITS.PIN;
  return b;
}
export const bitNames = bits => Object.keys(NAMES).filter(n => (bits & NAMES[n]) === NAMES[n]);
// written as my own overwrite, which beats everything else in Ember's order
export const overwriteFor = (myId, bits) => [{ type: 'member', id: myId, allow: bits & ALL, deny: ALL & ~bits }];

// ── channels ──
// -> [{ cid, name, channel, thread, type, permissions, locked, ... }] in the server's order
// A forum is a channel of its own, followed by its posts: those are channels too, with `forum` = the cid of the one they're in, so Ember
// can leave them out of the channel list and list them in the forum instead (OcForum.jsx). A separator (it has no name) is left out.
export const threadTags = list => (Array.isArray(list) ? list : []).map(t => (typeof t === 'string' ? { id: t, name: t } : { id: str(t?.id) || str(t?.name), name: str(t?.name), color: colorOf(t?.color), icon: httpUrl(t?.icon) })).filter(t => t.name);
export function layout(channels) {
  const out = [];
  for (const c of channels || []) {
    const name = str(c?.name);
    if (!name || c.type === 'separator') continue;
    if (c.type === 'forum') {
      const forum = cidOf(name);
      out.push({ cid: forum, name: str(c.display_name) || name, channel: name, thread: null, type: 'forum', icon: httpUrl(c.icon) || iconOfName(name), topic: str(c.description) || str(c.topic), permissions: c.permissions, locked: false });
      for (const t of Array.isArray(c.threads) ? c.threads : []) {
        if (!t?.id) continue;
        out.push({
          cid: cidOf(name, t.id), name: str(t.name) || 'post', channel: name, thread: String(t.id), forum, type: 'text', icon: 'message-circle', topic: '', permissions: c.permissions, locked: !!t.locked || !!t.archived, last: t.last_message_id, lastAt: t.last_message,
          post: { by: str(t.created_by), at: Number(t.created_at) || 0, count: Number(t.message_count) || 0, pinned: !!t.pinned, archived: !!t.archived, locked: !!t.locked, tags: threadTags(t.tags), people: Array.isArray(t.participants) ? t.participants.map(String) : [] }, raw: t,
        });
      }
      continue;
    }
    const type = c.type === 'voice' ? 'voice' : c.type === 'link' ? 'link' : 'text';
    out.push({ cid: cidOf(name), name: str(c.display_name) || name, channel: name, thread: null, type, icon: httpUrl(c.icon) || (type === 'text' ? iconOfName(name) : null), topic: str(c.description) || str(c.topic), permissions: c.permissions, locked: false, last: c.last_message_id, lastAt: c.last_message, url: httpUrl(c.url) || httpUrl(c.link) });
  }
  return out;
}

// ── message ids ──
// Ember's are numbers that grow with time; over there they are uuids. The time in microseconds, the last three digits from the uuid.
export class MessageIds {
  constructor() { this.byUuid = new Map(); this.byNum = new Map(); }
  static at(seconds) { return Math.round((Number(seconds) || 0) * 1000) * 1000; }
  static msOf(num) { return Math.floor(Number(num) / 1000); }
  add(uuid, seconds, where) {
    const old = this.byUuid.get(uuid);
    if (old) return old;
    const base = MessageIds.at(seconds), h = hash(uuid) % 1000;
    let num = null;
    for (let i = 0; i < 1000; i++) { const n = String(base + ((h + i) % 1000)); if (!this.byNum.has(n)) { num = n; break; } }
    if (!num) num = String(base + h);
    this.byUuid.set(uuid, num); this.byNum.set(num, { uuid, ...where });
    return num;
  }
  num(uuid) { return this.byUuid.get(uuid) || null; }
  get(num) { return this.byNum.get(String(num)) || null; }
}

// ── text ──
// x: { person(oid) -> Ember person | null, byName(username), role(id) -> rid, emoji(host, id) -> { eid, name }, host }
const EMOJI = /<emoji:([a-z0-9.:-]+)\/([A-Za-z0-9_-]+)>|originChats:<emoji>\/\/([a-z0-9.:-]+)\/([A-Za-z0-9_-]+)|originChats:\/\/([a-z0-9.:-]+)\/emojis\/([A-Za-z0-9_-]+)/gi;
const MESSAGE = /originChats:<message>\/\/([^/\s]+\/[^/\s]+(?:\/[^/\s]+)?\/[a-f0-9-]{8,})/g; // (a link to a message, as their older clients and the pin notices write it)
const STICKER = /<sticker:([a-z0-9.:-]+)\/([A-Za-z0-9_-]+)>/gi;
const code = /(```[\s\S]*?```|`[^`\n]+`)/g; // (nothing in code is a token)
const outside = (text, f) => text.split(code).map((part, i) => (i % 2 ? part : f(part))).join('');
export function textIn(text, x, pings) {
  const stickers = [];
  let body = outside(str(text), part => part
    .replace(MESSAGE, (all, path) => `https://originchats.com/message/${path}`)
    .replace(OC_LINK, (all, inner) => { const l = parseOcLink(inner || all), cid = l?.host === x.host && l.channel && cidOf(l.channel, l.thread); return cid && x.place?.(cid) ? `<#${cid}>` : all; }) // (a channel here: the app's own token)
    .replace(STICKER, (all, host, id) => { stickers.push({ host: host.toLowerCase(), id }); return ''; })
    .replace(EMOJI, (all, a, b, c, d, e, f) => { const m = x.emoji((a || c || e).toLowerCase(), b || d || f); return m ? `<:${m.name}:${m.eid}>` : all; })
    .replace(/<@&([^>\s]+)>/g, (all, id) => { const rid = x.role(id); return rid ? `<@&${rid}>` : all; })
    .replace(/<@([^&>\s][^>\s]*)>/g, (all, id) => { const p = x.person(id); return p ? `<@${p.id}>` : all; }));
  for (const name of Array.isArray(pings?.users) ? pings.users : []) { // an older message's plain @name that did ping someone
    const n = str(name), p = n && x.byName(n);
    if (!p || !body.includes(`@${n}`)) continue;
    body = outside(body, part => part.split(`@${n}`).map((s, i, all) => (i === all.length - 1 ? s : /[A-Za-z0-9_<]$/.test(s) || /^[A-Za-z0-9_]/.test(all[i + 1]) ? `${s}@${n}` : `${s}<@${p.id}>`)).join(''));
  }
  return { body: stickers.length ? body.trim() : body, stickers };
}
// y: { oidOf(emberId) -> originChats id, roleId(rid), channelName(cid), emojiRef(eid, name) -> { host, id } | null }
export function textOut(text, y) {
  return outside(str(text), part => part
    .replace(/<a?:([A-Za-z0-9_]+):(e[0-9a-f]{10})>/g, (all, name, eid) => { const r = y.emojiRef(eid, name); return r ? `<emoji:${r.host}/${r.id}>` : `:${name}:`; })
    .replace(/<@&(r[0-9a-f]{10})>/g, (all, rid) => { const id = y.roleId(rid); return id ? `<@&${id}>` : ''; })
    .replace(/<#(c[0-9a-f]{10})>/g, (all, cid) => { const p = y.place(cid); return p ? `<${ocPlaceLink({ host: y.host, channel: p.channel, thread: p.thread })}>` : all; })
    .replace(/<@!?([^&>\s][^>\s]*)>/g, (all, id) => { const oid = y.oidOf(id); return oid ? `<@${oid}>` : all; }));
}

// ── files, embeds ──
export const kindOf = mime => (/^image\//i.test(str(mime)) ? 'image' : /^video\//i.test(str(mime)) ? 'video' : /^audio\//i.test(str(mime)) ? 'audio' : 'file');
export function attachmentIn(a) {
  const url = httpUrl(a?.url);
  if (!url) return null;
  const n = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : undefined);
  return { url, type: kindOf(/^(image|video|audio)\//i.test(str(a.mime_type)) ? a.mime_type : MIME[/\.([a-z0-9]{1,5})$/i.exec(url.split(/[?#]/)[0])?.[1]?.toLowerCase()] || a.mime_type || a.type), name: str(a.filename) || str(a.original_name) || str(a.name) || decodeURIComponentSafe(url.split(/[?#]/)[0].split('/').pop()) || 'attachment', size: n(a.size), width: n(a.width), height: n(a.height) };
}
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', pdf: 'application/pdf', txt: 'text/plain', zip: 'application/zip' };
export function attachmentOut(a, id) {
  // (a GIF from the picker is called by its title, so the address says what it is)
  const ext = [str(a.name), str(a.url).split(/[?#]/)[0]].map(x => /\.([a-z0-9]{1,5})$/i.exec(x)?.[1]?.toLowerCase()).find(x => MIME[x]);
  const mime = str(a.mime) || MIME[ext] || { image: 'image/png', gif: 'image/gif', video: 'video/mp4', audio: 'audio/mpeg' }[a.type] || 'application/octet-stream';
  return { id, filename: a.name || 'attachment', original_name: a.name || 'attachment', mime_type: mime, url: a.url, ...(a.size ? { size: a.size } : {}), ...(a.width ? { width: a.width, height: a.height } : {}) };
}
export function embedIn(e) {
  if (!e || typeof e !== 'object') return null;
  if (e.type === 'poll' || e.poll) { // (a poll can be read here, voting happens over there)
    const p = e.poll || {};
    const opts = (Array.isArray(p.options) ? p.options : []).map(o => `- ${str(o?.emoji) ? `${o.emoji} ` : ''}${str(o?.text) || str(o?.label) || str(o)}`).filter(x => x !== '- ');
    return { title: str(p.question) || str(e.title) || 'Poll', description: opts.join('\n') || undefined, footer: { text: "Poll - voting doesn't work in Ember" } };
  }
  const url = v => httpUrl(typeof v === 'string' ? v : v?.url);
  const c = typeof e.color === 'number' ? e.color : /^#?[0-9a-f]{6}$/i.test(str(e.color)) ? parseInt(String(e.color).replace('#', ''), 16) : null;
  const out = {
    title: str(e.title) || undefined, description: str(e.description) || undefined, url: url(e.url) || undefined, color: c,
    author: str(e.author?.name) ? { name: e.author.name, url: url(e.author.url) || undefined, icon_url: url(e.author.icon_url) || undefined } : str(e.provider?.name) ? { name: e.provider.name } : undefined,
    footer: str(e.footer?.text) ? { text: e.footer.text, icon_url: url(e.footer.icon_url) || undefined } : undefined,
    image: url(e.image) ? { url: url(e.image) } : undefined, thumbnail: url(e.thumbnail) ? { url: url(e.thumbnail) } : undefined,
    fields: (Array.isArray(e.fields) ? e.fields : []).filter(f => str(f?.name) || str(f?.value)).slice(0, 25).map(f => ({ name: str(f.name), value: str(f.value), inline: !!f.inline })),
  };
  // the preview of a link in the message (their server's, or the sender's): a small card like Ember's own, not a bot's embed
  if ((e.type === 'link' || e.type === 'article') && out.title && out.url) {
    out.link = { site: str(e.site_name) || out.footer?.text || out.author?.name, title: out.title, url: out.url, description: out.description, color: c, image: (out.image || out.thumbnail)?.url };
  }
  if (e.generated && e.type === 'image' && out.image) out.direct = out.image.url; // (a link straight to a picture: Ember may show it from the text already)
  return out.title || out.description || out.author || out.image || out.thumbnail || out.fields.length || out.footer ? out : null;
}

// ── custom emoji in a reaction: the character, or one of the forms above ──
export function reactionIn(emoji, x) {
  EMOJI.lastIndex = 0;
  const m = EMOJI.exec(str(emoji)); EMOJI.lastIndex = 0;
  if (!m) return str(emoji);
  const e = x.emoji((m[1] || m[3] || m[5]).toLowerCase(), m[2] || m[4] || m[6]);
  return e ? `<:${e.name}:${e.eid}>` : str(emoji);
}

// ── what a refusal is called in Ember (errorText / OcJoin have the words) ──
export const authCode = m => (({
  banned: 'oc_banned', not_whitelisted: 'oc_not_whitelisted', password_required: 'oc_password_required', password_incorrect: 'oc_password_incorrect', application_required: 'oc_application_required', application_pending: 'oc_application_pending',
  invite_required: 'oc_invite_required', invite_expired: 'oc_invite_invalid', invite_invalid: 'oc_invite_invalid', forbidden: 'oc_forbidden', session_expired: 'oc_session_expired', kicked: 'oc_kicked', deleted: 'oc_deleted',
})[m?.reason] || 'oc_refused');

// ── statuses ──
// my Ember presence -> what is said there (no blue over there: that's online). null = nothing to say (signed out, connection lost)
const STATUS_OUT = { online: 'online', blue: 'online', idle: 'idle', dnd: 'dnd', invisible: 'invisible' };
export function statusOut(p) {
  const status = Object.hasOwn(STATUS_OUT, p?.status || '') ? STATUS_OUT[p.status] : null;
  return status && { status, text: status === 'invisible' ? '' : [...String(p.custom || '').trim()].slice(0, 100).join('') };
}
// somebody's there -> a presence like Ember's, null when they're away. One kind of device and it's a phone (or a console): that mark
export function statusIn(u) {
  const st = u?.status?.status || 'offline';
  if (st === 'offline' || st === 'invisible') return null;
  const on = Array.isArray(u.devices) && u.devices.length ? new Set(u.devices) : null, only = k => on?.size === 1 && on.has(k);
  const text = String(u.status.text || '').replace(/<emoji:[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
  return { status: ['idle', 'dnd'].includes(st) ? st : 'online', custom: text, mobile: only('mobile'), console: only('console') };
}
