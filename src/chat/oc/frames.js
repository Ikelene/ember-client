// originChats' protocol changed on 2026-12-17 (docs.originchats.com/changelog): answers and events carry their payload in `val`,
// people are user references ({ id, username }) instead of loose username / user_id fields, and some names changed
// (reaction_add -> reaction_new, thread_update -> thread_edit, slash_list -> slashes_get ...). client.js was written for the
// older shape, which servers that haven't updated still send. upgradeFrame() turns a frame of the new shape into the older one,
// so one client reads both; a frame already in the older shape goes through as it is.
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const nameOf = u => (typeof u === 'string' ? u : obj(u) ? u.username : undefined);
const idOf = u => (obj(u) ? u.id : undefined);
const has = (m, k) => Object.prototype.hasOwnProperty.call(m, k);

export function upgradeFrame(m) {
  if (!obj(m) || !has(m, 'val')) return m;
  const v = m.val, c = m.cmd;
  switch (c) {
    case 'ready': // { user, channels, unreads, session_token, ... }
      return obj(v) && !m.user ? { ...m, ...v } : m;
    case 'auth_error': // a string, or { message, reason, mode, application_id }
      return obj(v) ? { ...m, val: v.message, reason: m.reason ?? v.reason, mode: v.mode, application_id: v.application_id } : m;
    case 'rate_limit':
      return obj(v) ? { ...m, reason: m.reason ?? v.reason, length: m.length ?? v.length, cooldown: v.cooldown } : m;
    case 'status_set': case 'status_edit': // my saved status
      return obj(v) && !m.status ? { ...m, status: v } : m;
    case 'slash_list': case 'slashes_get':
      return Array.isArray(v) && !m.commands ? { ...m, commands: v } : m;
    case 'slash_add': case 'slash_remove':
      return Array.isArray(v) && !m.commands ? { ...m, commands: v } : m;
    case 'roles_list': case 'roles_get': // { roles: { name: role }, payee }
      return obj(v) && obj(v.roles) && ('payee' in v || Object.keys(v).every(k => k === 'roles' || k === 'payee')) ? { ...m, roles: v.roles, val: v.roles, payee: v.payee } : m;
    case 'emoji_list': case 'sticker_list': case 'assets_get': case 'asset_list':
      return obj(v) && (obj(v.emojis) || obj(v.stickers)) ? { ...m, ...(v.emojis ? { emojis: v.emojis } : {}), ...(v.stickers ? { stickers: v.stickers } : {}) } : m;
    case 'threads_get':
      return obj(v) && Array.isArray(v.threads) ? { ...m, val: v.threads, has_more: v.has_more, next_cursor: v.next_cursor, at_start: v.at_start, at_end: v.at_end } : m;
    case 'thread_create': case 'thread_new': case 'thread_get':
      return obj(v) && v.id && !m.thread ? { ...m, thread: v } : m;
    case 'thread_update': case 'thread_edit': // the thread, or (a pin) its new pinned flag
      return obj(v) ? { ...m, cmd: 'thread_update', thread: m.thread || v } : { ...m, cmd: 'thread_update', pinned: v };
    case 'thread_delete':
      return m;
    case 'messages_get': case 'messages_around': case 'messages_batch': case 'messages_pinned': case 'pings_get':
      if (Array.isArray(v)) return m.messages ? m : { ...m, messages: v }; // (ids, pinned: the list itself)
      if (obj(v) && Array.isArray(v.messages)) return { ...m, val: v.messages, messages: v.messages, at_start: v.at_start, at_end: v.at_end, range: v.range, total: m.total ?? v.total };
      if (obj(v) && Array.isArray(v.results)) return { ...m, val: v.results, results: v.results, total: v.total, has_more: v.has_more };
      return m;
    case 'messages_search':
      return obj(v) && Array.isArray(v.results) ? { ...m, val: v.results, results: v.results, total: v.total, has_more: v.has_more } : m;
    case 'message_new':
      return obj(v) && v.id && !m.message ? { ...m, message: v } : m;
    case 'message_get':
      return obj(v) && v.id && !m.message ? { ...m, message: v } : m;
    case 'message_edit': { // the whole message, or (a pin) { id, pinned }
      if (!obj(v) || m.message) return m;
      if ('pinned' in v && Object.keys(v).every(k => k === 'id' || k === 'pinned')) return { ...m, cmd: v.pinned ? 'message_pin' : 'message_unpin', id: v.id, pinned: v.pinned };
      return v.id ? { ...m, id: v.id, message: v } : m;
    }
    case 'message_delete':
      return typeof v === 'string' && !m.id ? { ...m, id: v } : obj(v) && v.id && !m.id ? { ...m, id: v.id } : m;
    case 'message_pin': case 'message_unpin':
      return obj(v) && !m.id ? { ...m, id: v.id, pinned: v.pinned ?? c === 'message_pin' } : m;
    case 'reaction_new': case 'reaction_delete': case 'reaction_add': case 'reaction_remove': case 'message_react_add': case 'message_react_remove': {
      const on = /_(new|add)$/.test(c);
      const base = { ...m, cmd: on ? 'reaction_add' : 'reaction_remove' };
      return obj(v) ? { ...base, id: m.id ?? v.id, emoji: m.emoji ?? v.emoji, from: m.from ?? nameOf(v.user ?? v.from), total: v.total } : base;
    }
    case 'typing':
      return obj(v) && !m.user ? { ...m, user: nameOf(v.user), duration: m.duration ?? v.duration } : m;
    case 'unreads_update': case 'unreads_ack':
      return (typeof v === 'number' || v === null) && !has(m, 'last_viewed') ? { ...m, last_viewed: v } : m;
    case 'unreads_get':
      return obj(v) && !m.unreads ? { ...m, unreads: v } : m;
    case 'user_join': case 'user_connect': case 'user_disconnect':
      return obj(v) && v.id && !m.user ? { ...m, user: v } : m;
    case 'user_get': // a member snapshot (after a self-role change)
      return obj(v) && v.id && !m.user ? { ...m, user: v } : m;
    case 'user_leave': case 'user_kick': { // a user reference, or { user, kicked / messages_deleted }
      if (!obj(v) || m.username) return m;
      const u = obj(v.user) ? v.user : v;
      return { ...m, username: nameOf(u), user_id: idOf(u) };
    }
    case 'status_get':
      return obj(v) && v.user && !m.username ? { ...m, username: nameOf(v.user), user_id: idOf(v.user), status: v.status, invisible: v.invisible } : m;
    case 'user_clients':
      return obj(v) && v.user && !m.username ? { ...m, username: nameOf(v.user), clients: v.clients, devices: v.devices } : m;
    case 'nickname_update':
      return obj(v) && v.user && !m.username ? { ...m, username: nameOf(v.user), nickname: v.nickname } : m;
    case 'nickname_remove':
      return obj(v) && !m.username ? { ...m, username: nameOf(v.user ?? v) } : m;
    case 'user_update': { // { user, nickname? / username? (a rename) / pfp? / roles, color, gradient? }
      if (!obj(v) || m.username || !v.user) return m;
      const { user, username: renamed, ...rest } = v;
      return { ...m, ...rest, username: nameOf(user), user_id: idOf(user), ...(renamed ? { renamed } : {}) };
    }
    case 'server_update':
      return obj(v) ? { ...v, ...m } : m;
    default:
      return m;
  }
}
