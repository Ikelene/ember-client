// One originChats server, dressed up as an Ember one. socket() gives instances.js something that looks like the WebSocket of an
// ember-server (it takes and sends Ember's frames), request() answers the REST calls api.js would have sent there. Behind both is
// one real WebSocket speaking originChats' protocol, and what this device knows about that server (channels, people, roles,
// messages it has seen). It lives as long as the connection does, so ids and messages survive a reconnect.
// Nothing of the app is imported: env brings what it needs (index.js), which is also how the node tests drive it.
import {
  NOOKARA_HOST, BASE_PERMS, MessageIds, allows, attachmentIn, attachmentOut, authCode, bitNames, channelBits, cidOf, eidOf, embedIn, infoFrom, keyIsFor, layout, overwriteFor, threadTags,
  personOf, reactionIn, rolesFrom, sidOf, splitHost, statusIn, textIn, textOut,
} from './map.js';
import { asNumber, emberEmoji } from './emojiLinks.js';
import { callFor, commandsView, dedupe, interactionIn, removeFrom } from './slash.js';
import { upgradeFrame } from './frames.js';

export const FRESH = 'oc:new'; // the "session" of a server this device has no originChats session for yet: sign in with a validator
export const REFUSED = 4020; // the virtual socket's close code for "it won't let me in" (reason = the code): no retries
const SLASH_WAIT = 12000, ASK_TIMEOUT = 15000, READY_TIMEOUT = 25000, KEEP = 4000, PAGE = 100, POSTS = 50;
// the events this understands (the server sends the older names without it)
// (frames of the 2026-12-17 protocol are turned into the older shape first: frames.js)
const CAPABILITIES = ['message_new', 'message_edit', 'message_delete', 'message_pin', 'message_unpin', 'reaction_add', 'reaction_remove', 'reaction_new', 'reaction_delete', 'typing', 'unreads_update',
  'user_connect', 'user_disconnect', 'user_join', 'user_leave', 'user_update', 'user_get', 'nickname_update', 'nickname_remove', 'status_get', 'user_clients', 'server_update', 'channels_get', 'mention_tokens_v1',
  'server_side_embeds', 'slash_list', 'slashes_get', 'slash_add', 'slash_remove', 'thread_new', 'thread_edit']; // (a link's preview is made after the message went out and comes as an edit, only to apps that say this)
// answers to my own commands that are news as well (the rest only answer the question)
const NEWS = /^(message_(edit|delete|pin|unpin)|reaction_(add|remove)|unreads_ack)$/;

class OcError extends Error { constructor(code, status = 400) { super(code); this.status = status; } }
const said = text => `oc:${String(text || "The originChats server didn't accept that.").slice(0, 300)}`; // (errorText shows it as it is)
const answer = (status, data) => {
  const body = JSON.stringify(data ?? {});
  const r = { ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => JSON.parse(body), text: async () => body, clone: () => r };
  return r;
};
const ms = t => { const n = Number(t) || 0; return n > 1e11 ? Math.round(n) : Math.round(n * 1000); };
const cleanName = n => String(n || 'emoji').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[^A-Za-z0-9_]/g, '_').slice(0, 32) || 'emoji';
const isOn = u => !!statusIn(u);
const isHttp = u => /^https?:/i.test(u || '');

export class OcClient {
  // env: { WebSocket, validator(key) -> Promise<string>, onSession(token | null), onEmojis({ eid: url }), device, via,
  //        load(name) / save(name, value): small things kept on this device for this server (its password, notification settings) }
  constructor(origin, env) {
    this.origin = origin; this.env = env; this.host = new URL(origin).host; this.sid = sidOf(this.host);
    this.hs = null; this.me = null; this.ws = null; this.sock = null; this.ready = false; this.refusal = null; this.waiting = new Set();
    this.asks = new Map(); this.n = 0;
    this.raw = []; this.channels = []; this.places = new Map(); // cid -> place
    this.wanted = new Map(); this.hasMore = new Set(); this.extra = new Map(); // forums: name -> how many posts to list / names of those with older ones / posts that aren't in the list, by id
    this.users = new Map(); this.byName = new Map(); this.byEmber = new Map(); // originChats id -> user / lower username -> id / Ember id -> id
    this.roles = []; this.unreads = {}; this.emojis = []; this.stickers = []; this.emojiRefs = new Map();
    this.ids = new MessageIds(); this.msgs = new Map(); // uuid -> { raw, cid }
    this.timers = new Map();
    this.password = env.load?.('password') || null; this.invite = null; this.application = null; // what to say at the door
    this.status = null; // my status as it should be there ({ status, text }, index.js), null = leave it alone
    this.slash = []; this.slashWaits = new Set(); // its slash commands (slash.js), as it lists them / commands I ran that wait for their answer
  }
  get info() { return this.hs ? infoFrom(this.hs, this.origin) : null; }
  can(what) { return !!this.hs?.capabilities?.includes?.(what); }
  // a command by its current name when the server has it, else the older one (servers from before 2026-12-17)
  name(now, before) { return this.can(now) ? now : before; }
  // messages_get also does windows (around), lists by id, pins and searches (message_search came with that, 2026-12-15/17)
  get folded() { return this.can('message_search'); }
  get makesPreviews() { return this.can('server_side_embeds'); }
  get myRoles() { return this.me?.roles?.length ? this.me.roles : ['user']; }
  setPassword(p) { this.password = p || null; this.env.save?.('password', this.password); }

  // ── the virtual socket (what instances.js holds) ──
  socket() {
    const s = {
      readyState: 0, onopen: null, onmessage: null, onclose: null, onerror: null,
      send: text => { if (this.sock === s) this.#fromEmber(JSON.parse(text)); },
      close: (code = 1000, reason = '') => { if (this.sock === s) this.#end(code, reason); },
    };
    if (this.sock) this.#end(1000, 'replaced');
    this.sock = s; this.ready = false; this.refusal = null;
    const ws = new this.env.WebSocket(this.origin.replace(/^http/, 'ws'));
    this.ws = ws;
    ws.onmessage = e => {
      if (this.ws !== ws || typeof e.data !== 'string') return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      this.#fromServer(upgradeFrame(m));
    };
    ws.onclose = () => { if (this.ws === ws) this.#end(1006, ''); };
    ws.onerror = () => {};
    return s;
  }
  #end(code, reason) {
    const s = this.sock, ws = this.ws;
    this.sock = null; this.ws = null; this.ready = false;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    for (const a of this.asks.values()) { clearTimeout(a.t); a.no(new OcError('instance_unreachable', 0)); }
    this.asks.clear();
    if (code === REFUSED) this.refusal = reason;
    for (const w of [...this.waiting]) w(this.refusal ? new OcError(this.refusal, 403) : new OcError('instance_unreachable', 0));
    try { ws?.close(); } catch { /* gone */ }
    if (s && s.readyState < 3) { s.readyState = 3; queueMicrotask(() => s.onclose?.({ code, reason })); }
  }
  emit(m) { const s = this.sock; if (s?.readyState === 1) s.onmessage?.({ data: JSON.stringify(m) }); }
  #put(m) { if (this.ws?.readyState !== 1) throw new OcError('offline', 0); this.ws.send(JSON.stringify(m)); }
  // a command and its answer (the server copies `listener` onto every reply, errors included)
  // news: its answer is news as well (a slash command's answer is the bot's message, with my listener on it)
  ask(cmd, args = {}, timeout = ASK_TIMEOUT, news = false) {
    return new Promise((yes, no) => {
      const listener = `e${++this.n}`;
      const t = setTimeout(() => { this.asks.delete(listener); no(new OcError('instance_unreachable', 0)); }, timeout);
      this.asks.set(listener, { yes, no, t, news });
      try { this.#put({ cmd, ...args, listener }); } catch (e) { clearTimeout(t); this.asks.delete(listener); no(e); }
    });
  }
  whenReady(timeout = READY_TIMEOUT) {
    if (this.ready) return Promise.resolve();
    if (this.refusal) return Promise.reject(new OcError(this.refusal, 403));
    return new Promise((yes, no) => {
      const done = e => { clearTimeout(t); this.waiting.delete(done); if (e) no(e); else yes(); };
      const t = setTimeout(() => done(new OcError('instance_unreachable', 0)), timeout);
      this.waiting.add(done);
    });
  }

  // ── signing in ──
  async #signIn(session) {
    const ws = this.ws;
    try {
      const door = { ...(this.password ? { server_password: this.password } : {}), ...(this.invite ? { invite_code: this.invite } : {}) };
      const who = { client: 'ember.nookara.cc', device: this.env.device || 'computer', ...(this.env.via ? { via: this.env.via } : {}) };
      this.resuming = !!session && session !== FRESH;
      if (this.resuming) { this.#put({ cmd: 'auth', session, ...door, ...who }); return; }
      const key = this.hs?.validator_key;
      if (!keyIsFor(key, this.origin)) { this.#end(REFUSED, 'oc_bad_key'); return; } // (never hand Nookara a key that names some other server)
      const validator = await this.env.validator(key);
      if (this.ws !== ws) return;
      this.#put({ cmd: 'auth', home_server: NOOKARA_HOST, validator, ...door, ...who });
    } catch (e) {
      if (this.ws !== ws) return;
      if (e?.status >= 400 && e.status < 500 && e.status !== 429) this.#end(REFUSED, e.message || 'oc_refused'); else this.#end(1006, '');
    }
  }
  async #signedIn(m) {
    const ws = this.ws;
    if (m.session_token) this.env.onSession?.(m.session_token);
    this.invite = null; this.application = null;
    this.me = m.user; this.unreads = m.unreads || {};
    this.#put({ cmd: 'capabilities', val: CAPABILITIES });
    this.#sendStatus(); // (first: it remembers the one from last time, and I may be invisible now)
    await Promise.all([this.#withThreads(m.channels).then(l => this.#setChannels(l)), this.#loadUsers(), this.#loadRoles(), this.#loadEmojis(), this.#loadSlash()].map(p => p.catch(() => {})));
    if (this.ws !== ws) return;
    if (!this.users.has(m.user?.id)) this.#user(m.user);
    this.ready = true;
    this.emit({ type: 'auth_success', user: this.view(this.me), instance_admin: false, instance_owner: false });
    for (const w of [...this.waiting]) w();
  }

  // ── my status there ── (follows my Ember one and never the other way round: two devices would keep changing it back)
  setStatus(want) {
    this.status = want;
    if (this.ready) this.#soon('status', async () => this.#sendStatus(), want?.status === 'invisible' ? 0 : 400);
  }
  #sendStatus() {
    const want = this.status, now = this.me?.status;
    if (!want || (now?.status === want.status && (now.text || '') === want.text)) return;
    this.ask(this.name('status_edit', 'status_set'), want).then(d => { if (/^status_(set|edit)$/.test(d.cmd) && this.me) this.me = { ...this.me, status: d.status || want }; }, () => {}); // (timed out there: the next change tries again)
  }

  // ── what it knows ──
  #user(u) {
    if (!u?.id) return null;
    const old = this.users.get(u.id);
    const next = { ...old, ...u, nickname: 'nickname' in u ? u.nickname : undefined };
    this.users.set(u.id, next);
    if (next.username) this.byName.set(next.username.toLowerCase(), u.id);
    this.byEmber.set(this.view(next).id, u.id);
    if (this.me?.id === u.id) this.me = { ...next, status: next.status || this.me.status };
    return next;
  }
  named(username) { return this.users.get(this.byName.get(String(username || '').toLowerCase())) || null; }
  view(u) { return personOf(u, this.host); }
  // someone by id, also when they have left (an account from elsewhere says who it is by itself)
  person(oid, username) {
    const u = this.users.get(oid) || this.named(username);
    if (u) return this.view(u);
    return oid && username ? this.view({ id: oid, username }) : null;
  }
  async #loadUsers() {
    const r = await this.ask(this.name('users_get', 'users_list'), {}, 30000), list = r.users || r.val;
    if (!Array.isArray(list)) return;
    this.users.clear(); this.byName.clear(); this.byEmber.clear();
    for (const u of list) this.#user(u);
  }
  async #loadSlash() { if (this.can('slashes_get') || this.can('slash_list')) this.slash = dedupe((await this.ask(this.name('slashes_get', 'slash_list'))).commands); }
  #slashChanged(list) { this.slash = dedupe(list); this.emit({ type: 'chat_commands_update', server: this.sid }); }
  #slashView() { return commandsView(this.slash, { roles: this.myRoles, botOf: name => { const u = this.named(name); return u ? { ...this.view(u), online: isOn(u) } : null; } }); }
  // Ember's / menu ran one: slash_call. An originChats server answers a bot's command "sent on", and one of its own with the
  // answer itself (my listener on it); neither may come quickly, so no answer in time is no error
  async #slashCall(data) {
    const p = this.#place(data.channel), nameOf = id => { const u = [...this.users.values()].find(x => this.view(x).id === id); return u?.username || null; };
    const call = callFor(this.slash, String(data.command || ''), data.values || {}, { nameOf });
    if (!call) throw new OcError('unknown_command', 404);
    // its answer: a message that says I ran it, or anything from that bot in that channel (some answer with a plain message).
    // Waited for here, so a bot that never answers says so instead of the command just vanishing
    const who = call.username || 'originChats', mine = i => i && (i.user_id === this.me?.id || String(i.username || '').toLowerCase() === String(this.me?.username || '').toLowerCase());
    let done;
    const answered = new Promise((yes, no) => {
      const t = setTimeout(() => { this.slashWaits.delete(done); no(new OcError(said(`${splitHost(who).id || who} didn't answer /${call.command}.${who === 'originChats' ? '' : " Some bots only answer Rotur accounts, and you're on this server with your Nookara account."}`), 504)); }, this.env.slashWait || SLASH_WAIT);
      done = raw => {
        const hit = (raw.interaction?.command === call.command && mine(raw.interaction)) || (String(raw.user || '').toLowerCase() === who.toLowerCase() && raw.channel === p.channel);
        if (hit) { clearTimeout(t); this.slashWaits.delete(done); yes(); }
      };
      this.slashWaits.add(done);
    });
    answered.catch(() => {});
    const sent = this.ask(this.name('slash_use', 'slash_call'), { ...this.#at(p), ...call }, this.env.slashWait || SLASH_WAIT, true).catch(e => { if (e.status !== 0 || e.message !== 'instance_unreachable') { this.slashWaits.delete(done); throw e; } });
    await Promise.race([answered, sent.then(() => answered)]);
    return { id: null };
  }
  async #loadRoles() { const r = await this.ask(this.name('roles_get', 'roles_list')); this.roles = rolesFrom(r.roles || r.val); }
  async #loadEmojis() {
    const typed = this.can('assets_get'), get = type => (typed ? this.ask('assets_get', { type }) : this.ask(`${type}_list`)).catch(() => null);
    const [e, s] = await Promise.all([get('emoji'), get('sticker')]);
    if (e) this.emojis = Object.entries(e.emojis || {}).map(([id, x]) => this.#emoji(this.host, id, x?.name || 'emoji', /\.gif$/i.test(x?.fileName || '')));
    if (s) this.stickers = Object.entries(s.stickers || {}).map(([id, x]) => ({ tid: this.#stickerId(this.host, id), name: cleanName(x?.name), url: this.#sticker(this.host, id), animated: /\.gif$/i.test(x?.fileName || ''), oid: id }));
  }
  #web(host) { return host === this.host ? this.origin : `https://${host}`; }
  #sticker(host, id) { return `${this.#web(host)}/stickers/${encodeURIComponent(id)}`; }
  #stickerId(host, id) { return `t${eidOf(host, `sticker:${id}`).slice(1)}`; }
  #emoji(host, id, name, animated) {
    // (one of Ember's own, from one of our homeservers: its name is in the id, and if I have it too it's the same emoji)
    const ours = host === this.host ? null : emberEmoji(host, id, x => this.env.emojiUrl?.(x));
    const eid = ours?.eid || eidOf(host, id), old = this.emojiRefs.get(eid);
    if (old && !name) return old;
    if (ours) name ||= (ours.eid && this.env.emojiName?.(ours.eid)) || ours.name;
    if (ours?.eid) { const e = { eid, name: cleanName(name), url: this.env.emojiUrl(eid), animated: false, host, id }; this.emojiRefs.set(eid, e); return e; }
    const e = { eid, name: cleanName(name), url: `${this.#web(host)}/emojis/${encodeURIComponent(id)}`, animated: !!animated, host, id };
    this.emojiRefs.set(eid, e);
    if (host !== this.host) this.env.onEmojis?.({ [eid]: e.url }); // (one from another server: no list here has it)
    return e;
  }
  // a custom emoji from Ember's picker -> { host, id }: this server's own, one seen in a message, or one of my other servers' (emojiLinks.js)
  #emojiRef(eid) { const r = this.emojiRefs.get(eid) || this.env.emojiLink?.(eid); return r ? { host: r.host, id: r.host === this.host ? r.id : asNumber(r.id) } : null; }
  #tokens() {
    return {
      person: oid => this.person(oid, oid.includes('~') ? oid : null), byName: n => { const u = this.named(n); return u ? this.view(u) : null; },
      role: id => this.roles.find(x => x.oid === id || x.key === id)?.view.rid || null, emoji: (host, id) => this.#emoji(host, id),
      host: this.host, place: cid => (this.places.get(cid)?.type || 'voice') !== 'voice',
    };
  }
  // text from Ember's composer -> what their clients read
  out(text) {
    return textOut(text, {
      oidOf: id => this.byEmber.get(id) || null, roleId: rid => this.roles.find(r => r.view.rid === rid)?.oid || null,
      place: cid => this.places.get(cid) || null, host: this.host, emojiRef: eid => this.#emojiRef(eid),
    });
  }

  // the channel list only has the forum posts I'm part of: the rest are asked for, as many as were asked to be shown
  async #withThreads(list) {
    if (!Array.isArray(list)) return list;
    return Promise.all(list.map(async c => {
      if (c?.type !== 'forum') return c;
      const want = this.wanted.get(c.name) || POSTS, rows = new Map();
      let cursor = '', got = null;
      while (rows.size < want) {
        got = await this.ask('threads_get', { channel: c.name, limit: Math.min(100, want - rows.size), ...(cursor ? { cursor } : {}) }, 6000).catch(() => null);
        if (!Array.isArray(got?.val)) break;
        const before = rows.size;
        for (const t of got.val) if (t?.id) rows.set(String(t.id), t);
        cursor = typeof got.next_cursor === 'string' && got.has_more !== false ? got.next_cursor : '';
        if (!cursor || rows.size === before) break;
      }
      if (!rows.size && !got) return c;
      if (cursor) this.hasMore.add(c.name); else if (got) this.hasMore.delete(c.name);
      return { ...c, threads: [...rows.values()] };
    }));
  }
  #setChannels(list) {
    if (Array.isArray(list)) this.raw = list;
    // (a post a link led to, or that I just made, stays when it's too old for the list)
    this.channels = layout((this.raw || []).map(c => {
      const more = c?.type === 'forum' ? [...this.extra.values()].filter(t => t.parent_channel === c.name && !(c.threads || []).some(x => String(x?.id) === String(t.id))) : [];
      return more.length ? { ...c, threads: [...(c.threads || []), ...more] } : c;
    }));
    this.places = new Map(this.channels.map(c => [c.cid, c]));
  }
  #addPost(t, channel) { if (t?.id) { this.extra.set(String(t.id), { ...t, parent_channel: t.parent_channel || channel }); this.#setChannels(); this.#channelsChanged(); } }
  async #newPost(p, { name, message, tags }) {
    if (p.type !== 'forum') throw new OcError('oc_unsupported', 404);
    const d = await this.ask(this.name('thread_new', 'thread_create'), { channel: p.channel, name: String(name || '').trim(), ...(Array.isArray(tags) && tags.length ? { tags } : {}) });
    if (!d.thread?.id) throw new OcError(said(d.val || d.reason));
    this.#addPost(d.thread, p.channel);
    const cid = cidOf(p.channel, d.thread.id);
    // (the post is there by now: a first message that didn't go through is told apart, so nobody makes the post twice)
    let failed = null;
    if (String(message || '').trim()) await this.#post(cid, { message }).catch(e => { failed = e.message; });
    return { cid, failed };
  }
  #channelView(c, i) {
    const bits = channelBits(c.permissions, this.myRoles, c), u = this.#unreadOf(c), n = Number(u?.unread_count) || 0;
    const last = c.last && c.lastAt ? this.ids.add(c.last, c.lastAt, { cid: c.cid }) : null;
    return {
      cid: c.cid, server: this.sid, name: c.name, topic: c.topic || '', category: '', position: i, locked: c.locked || !allows(c.permissions?.send, ['user']), icon: c.icon || null,
      last_message_id: last, type: ['link', 'forum'].includes(c.type) ? c.type : 'text', config: c.type === 'link' ? { url: c.url } : {}, private: !allows(c.permissions?.view, ['user']),
      overwrites: [], permission_overwrites: overwriteFor(this.view(this.me).id, bits), perms_synced: false,
      unread: n > 0, last_read_id: u?.last_viewed ? String(ms(u.last_viewed) * 1000 + 999) : last || '0', mentions: Number(u?.ping_count) || 0, unread_count: n,
      can_post: c.type === 'text' && (bits & 1) !== 0,
      ...(c.type === 'forum' ? { can_create: allows(c.permissions?.create_thread, this.myRoles), tags: threadTags(this.hs?.server?.thread_tags), more: this.hasMore.has(c.channel) } : {}),
      ...(c.forum ? { forum: c.forum, post: this.#postView(c) } : {}),
    };
  }
  // (a post's is under "thread/<id>", its id alone on older servers). One I never opened, wrote in or was named in isn't unread: a server
  // counts every post it ever had, so somebody new would have all of them waiting
  #unreadOf(c) {
    if (!c.thread) return this.unreads[c.channel];
    const u = this.unreads[`thread/${c.thread}`] || this.unreads[c.thread];
    return u && !u.last_viewed && !(Number(u.ping_count) > 0) && !c.post.people.includes(this.me?.username) ? { ...u, unread_count: 0 } : u;
  }
  #postView(c) {
    const { people, by, at, ...post } = c.post, me = this.me?.username, known = threadTags(this.hs?.server?.thread_tags);
    const who = by ? this.person(null, by) || { username: by, display_name: splitHost(by).id, name_only: true } : null;
    return { ...post, tags: post.tags.map(t => known.find(k => k.id === t.id) || t), /* (a post only has their ids) */ by: who && { id: who.id, username: who.username, display_name: who.display_name, pfp: who.pfp || null, velora_id: who.velora_id || null }, created_at: ms(at), joined: !!me && people.includes(me) };
  }
  // (voice channels are left out: their calls run over something Ember can't join)
  channelViews() { return this.channels.filter(c => c.type !== 'voice').map((c, i) => this.#channelView(c, i)); }
  serverView() {
    const i = this.info, ch = this.channelViews(), un = ch.filter(c => c.unread);
    return {
      sid: this.sid, slug: null, address: null, name: i.name, description: '', icon: i.icon_url, banner: i.banner_url, is_default: false, discoverable: false, member_count: this.users.size, member_cap: null, read_only: false,
      max_message_length: i.oc.max_length, link_previews: false, allow_cloning: true, timeout_until: null, role: 'member', perms: BASE_PERMS, allow_accent: false, invite: null, invite_url: null, // (nothing of Ember's server settings works over there, not even for its owner)
      join_policy: i.community.join_policy, allow_signing: false, my_upload_max_mb: null, upload_ceiling_mb: null, allow_uploads: true, upload_max_mb: null, listed: false,
      mentions: ch.reduce((n, c) => n + c.mentions, 0), online: [...this.users.values()].filter(isOn).length, unread: un.length > 0, unread_channels: un.map(c => c.cid), unread_count: un.reduce((n, c) => n + c.unread_count, 0),
    };
  }
  #views(p) { return [...this.users.values()].filter(x => allows(p.permissions?.view, x.roles?.length ? x.roles : ['user'])); }
  roleViews() { return this.roles.map(r => r.view); }
  memberView(u) {
    const roles = (u.roles || []).map(n => this.roles.find(r => r.key === n)).filter(Boolean);
    const top = roles.filter(r => r.view.color && !r.view.is_default).sort((a, b) => b.view.position - a.view.position)[0];
    return { ...this.view(u), nick: u.nickname || null, color: top?.view.color || (/^#[0-9a-f]{6}$/i.test(u.color || '') ? u.color : null), role: (u.roles || []).includes('owner') ? 'owner' : 'member', roles: roles.filter(r => !r.view.is_default).map(r => r.view.rid), presence: isOn(u) ? 'online' : 'offline', there: statusIn(u), joined_at: null, timeout_until: null };
  }

  // ── messages ──
  #keep(raw, cid) {
    this.msgs.delete(raw.id); this.msgs.set(raw.id, { raw, cid });
    if (this.msgs.size > KEEP) this.msgs.delete(this.msgs.keys().next().value);
    return this.ids.add(raw.id, raw.timestamp, { cid });
  }
  #author(raw) {
    const nobody = (name, pfp, webhook) => ({ id: null, kind: null, username: String(name), display_name: String(name), pfp: pfp || null, velora_id: null, name_only: true, ...(webhook ? { webhook: true } : {}) });
    if (raw.webhook) {
      const w = typeof raw.webhook === 'object' ? raw.webhook : {};
      return nobody(raw.alias?.name || w.name || raw.user || 'Webhook', [raw.alias?.avatar, w.avatar].find(isHttp), true);
    }
    if (raw.author_id === 'originChats') return nobody('originChats', null, true); // (the server itself: welcomes, automod)
    return this.person(raw.author_id, raw.user) || nobody(raw.user || 'originChats', null, true);
  }
  #reactions(raw, keys = false) {
    const x = this.#tokens();
    return Object.entries(raw.reactions || {}).map(([emoji, names]) => {
      const who = (Array.isArray(names) ? names : []).map(n => this.named(n)).filter(Boolean).map(u => this.view(u));
      return { emoji: reactionIn(emoji, x), count: Array.isArray(names) ? names.length : Number(names) || 0, users: who.map(p => p.username), user_ids: who.map(p => p.id), ...(keys ? { key: emoji } : {}) };
    }).filter(r => r.count > 0);
  }
  message(raw, cid) {
    const id = this.#keep(raw, cid), x = this.#tokens();
    const own = raw.author_id === 'originChats' && !raw.webhook; // (its notices name people the long way: "fox~nookara.cc")
    const t = textIn(own ? String(raw.content || '').replace(/([^\s~]+)~[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?/gi, '$1') : raw.content, x, raw.pings), author = this.#author(raw);
    const atts = (Array.isArray(raw.attachments) ? raw.attachments : []).map(attachmentIn).filter(Boolean);
    const embeds = (Array.isArray(raw.embeds) ? raw.embeds : []).map(embedIn).filter(Boolean);
    const s = t.stickers[0], reactions = this.#reactions(raw);
    const r = raw.reply_to && typeof raw.reply_to === 'object' ? raw.reply_to : raw.reply_to ? { id: String(raw.reply_to) } : null;
    const to = r?.id ? this.msgs.get(r.id)?.raw : null, toId = (r?.id && this.ids.num(r.id)) || '0';
    const toBody = to ? textIn(to.content, x, to.pings).body : r?.preview ? textIn(r.preview, x).body : '';
    const toWho = to ? this.#author(to) : r?.user ? this.person(null, r.user) || { username: String(r.user), display_name: splitHost(r.user).id, name_only: true } : null;
    return {
      id, channel: cid, server: this.sid, author, body: t.body, attachments: atts, system: false, pinned: !!raw.pinned, embeds: embeds.length ? embeds : undefined,
      alias: raw.alias?.name && author.bot ? { name: String(raw.alias.name), avatar_url: isHttp(raw.alias.avatar) ? raw.alias.avatar : null } : null,
      reply_to: r ? toId : null, reply: r ? { id: toId, author: toWho, body: toBody.slice(0, 200) } : null,
      mention_everyone: raw.pings?.everyone ? 'everyone' : raw.pings?.here ? 'here' : null, mention_roles: (Array.isArray(raw.pings?.roles) ? raw.pings.roles : []).map(x.role).filter(Boolean),
      created_at: ms(raw.timestamp), edited_at: raw.edited ? ms(raw.edited_at) || ms(raw.timestamp) : null,
      ...(reactions.length ? { reactions } : {}), ...(s ? { sticker: { tid: this.#stickerId(s.host, s.id), name: this.stickers.find(k => k.oid === s.id)?.name || 'sticker', url: this.#sticker(s.host, s.id), animated: false } } : {}),
      suppress_embeds: this.makesPreviews, verified: null, // (link previews are the server's own embeds there; one that makes none: Ember's)
      interaction: interactionIn(raw.interaction, (oid, name) => this.person(oid, name)), // ("X used /cmd")
      ...(raw.ephemeral ? { ephemeral: true, interaction_id: id } : {}), // (a private answer: only I got it, it's never stored there)
    };
  }
  // a page for the app, oldest first. Replies to messages that aren't here are asked for too, so the reply can be jumped to
  async #page(rows, place) {
    const list = (rows || []).filter(m => m?.id && m.timestamp).sort((a, b) => a.timestamp - b.timestamp);
    for (const m of list) this.#keep(m, place.cid);
    const want = [...new Set(list.map(m => (typeof m.reply_to === 'string' ? m.reply_to : m.reply_to?.id)).filter(id => id && !this.ids.num(id)))].slice(0, 100);
    if (want.length) {
      const d = await this.ask(this.folded ? 'messages_get' : 'messages_batch', { ...this.#at(place), ids: want }, 6000).catch(() => null);
      for (const m of d?.messages || []) if (m?.id && m.timestamp) this.#keep(m, place.cid);
    }
    return list.map(m => this.message(m, place.cid));
  }
  #at(p) { return { channel: p.channel, ...(p.thread ? { thread_id: p.thread } : {}) }; }
  #place(cid) { const p = this.places.get(cid); if (!p) throw new OcError('channel_not_found', 404); return p; }
  #where(m) { return this.places.get(cidOf(m.channel, m.thread_id || null)) || null; }
  // a link to a place here -> { cid, mid }: cid is null when it doesn't show in Ember, mid when the message isn't there (any more)
  async placeOf({ channel, thread, message }) {
    await this.whenReady();
    let p = channel && this.places.get(cidOf(channel, thread));
    if (!p && channel && thread) { // (a post too old for the list)
      const d = await this.ask('thread_get', { thread_id: thread }, 6000).catch(() => null);
      if (d?.thread?.parent_channel === channel) { this.#addPost(d.thread, channel); p = this.places.get(cidOf(channel, thread)); }
    }
    if (!p || !['text', 'forum'].includes(p.type)) return { cid: null, mid: null };
    if (p.type === 'forum') return { cid: p.cid, mid: null };
    if (message && !this.ids.num(message)) {
      const d = await this.ask(this.folded ? 'messages_get' : 'messages_batch', { ...this.#at(p), ids: [message] }, 6000).catch(() => null);
      for (const m of d?.messages || []) if (m?.id && m.timestamp) this.#keep(m, p.cid);
    }
    return { cid: p.cid, mid: (message && this.ids.num(message)) || null };
  }
  // a message by the app's number
  #found(num) {
    const at = this.ids.get(num), place = at && this.places.get(at.cid);
    if (!place) throw new OcError('message_not_found', 404);
    return { uuid: at.uuid, place, raw: this.msgs.get(at.uuid)?.raw || null };
  }
  async #messages(cid, q) {
    const place = this.#place(cid), limit = Math.min(Math.max(Number(q.get('limit')) || 50, 1), 100);
    if (place.type !== 'text') return { messages: [], has_more: false };
    const before = q.get('before'), after = q.get('after'), around = q.get('around');
    if (around || (after && q.get('page'))) { // a window around a message, or the page right after one (jumping to a message)
      const at = this.ids.get(around || after);
      if (!at || !(this.folded || this.can('messages_around'))) throw new OcError('oc_unsupported', 400);
      const d = await this.ask(this.folded ? 'messages_get' : 'messages_around', { ...this.#at(place), around: at.uuid, bounds: { above: limit, below: around ? limit : 0 } }); // (above = newer)
      const list = await this.#page((d.messages || []).filter(m => around || m.id !== at.uuid), place);
      return { messages: list, has_more: around ? !d.at_start : !d.at_end, has_newer: !d.at_end };
    }
    const from = start => this.ask('messages_get', { ...this.#at(place), start, limit: PAGE });
    if (after) { // what came in since (a reconnect): from the newest back until it
      let rows = [];
      for (let start = 0; start < 300; start += PAGE) {
        const d = await from(start), got = d.val || [];
        rows = rows.concat(got);
        if (d.at_start || !got.length || got.some(m => Number(this.ids.add(m.id, m.timestamp, { cid })) <= Number(after))) break;
      }
      const list = (await this.#page(rows, place)).filter(m => Number(m.id) > Number(after));
      return { messages: list.slice(-limit), has_more: list.length > limit };
    }
    const known = before && this.ids.get(before);
    if (before && !known) { // (a number this device hasn't met: its time says how far back it is)
      const at = MessageIds.msOf(before);
      for (let start = 0; start < 2000; start += PAGE) {
        const d = await from(start), rows = (d.val || []).filter(m => ms(m.timestamp) < at);
        if (rows.length || d.at_start || !(d.val || []).length) return { messages: (await this.#page(rows, place)).slice(-limit), has_more: !d.at_start || rows.length > limit };
      }
      return { messages: [], has_more: false };
    }
    const d = await this.ask('messages_get', { ...this.#at(place), start: known ? known.uuid : 0, limit });
    return { messages: await this.#page(d.val, place), has_more: !d.at_start };
  }
  async #post(cid, { message, attachments, reply_to: reply, sticker }) {
    const place = this.#place(cid);
    let content = this.out(message);
    if (sticker) { const s = this.stickers.find(x => x.tid === sticker); if (!s) throw new OcError('unknown_sticker', 404); content = `<sticker:${this.host}/${s.oid}>`; }
    const files = (attachments || []).map(a => attachmentOut(a, `ember-${crypto.randomUUID()}`));
    const to = reply && this.ids.get(reply)?.uuid;
    const d = await this.ask('message_new', { ...this.#at(place), content, ...(files.length ? { attachments: files } : {}), ...(to ? { reply_to: to, ping: true } : {}) }, 20000);
    if (d.cmd !== 'message_new' || !d.message) throw new OcError(said(d.val || d.reason));
    this.#newest(place, d.message);
    return this.message(d.message, cid);
  }
  #newest(p, m) {
    if (p.last === m.id) return;
    p.last = m.id; p.lastAt = m.timestamp;
    if (p.raw) { p.post.count++; Object.assign(p.raw, { last_message_id: m.id, last_message: m.timestamp, message_count: p.post.count }); }
  }
  async #react(num, emoji, on) {
    const { uuid, place, raw } = this.#found(num);
    const eid = /^c:(e[0-9a-f]{10})$/.exec(emoji)?.[1] || /^<a?:[^:]+:(e[0-9a-f]{10})>$/.exec(emoji)?.[1], ref = eid && this.#emojiRef(eid);
    if (eid && !ref) throw new OcError('oc_emoji');
    const there = raw && this.#reactions(raw, true).find(x => x.emoji === emoji || (eid && x.emoji.includes(eid))); // (written the way the message has it)
    await this.ask(on ? this.name('reaction_new', 'reaction_add') : this.name('reaction_delete', 'reaction_remove'), { ...this.#at(place), id: uuid, emoji: there?.key || (ref ? `<emoji:${ref.host}/${ref.id}>` : emoji) });
    const now = this.msgs.get(uuid)?.raw;
    return { ok: true, reactions: now ? this.#reactions(now) : [] };
  }
  // it searches one channel at a time, so "the whole server" is the 20 channels used last
  async #search(places, text) {
    const f = {}, words = [], one = places.length === 1;
    for (const part of String(text || '').match(/\w+:"[^"]*"|\S+/g) || []) {
      const m = /^(from|in|has|mentions|pinned):"?([^"]*)"?$/i.exec(part);
      if (!m) { words.push(part); continue; }
      const v = m[2].replace(/^[@#]/, ''), k = m[1].toLowerCase();
      if (k === 'in') places = places.filter(p => p.name.toLowerCase() === v.toLowerCase());
      else if (k === 'from' || k === 'mentions') {
        const u = v === 'me' ? this.me : this.named(v) || [...this.users.values()].find(x => [this.view(x).username, x.nickname].some(n => String(n || '').toLowerCase() === v.toLowerCase()));
        f[k] = u?.username || v;
      } else if (k === 'has') f.has = { file: 'attachment', files: 'attachment', sound: 'audio', gif: 'image' }[v.toLowerCase()] || v.toLowerCase();
      else f.pinned = v.toLowerCase() !== 'false';
    }
    const query = words.join(' '), out = [];
    if (!query && !Object.keys(f).length) return { messages: [], total: 0 };
    // my mentions in the whole server (the Inbox asks after I was away): the server's own list, which has replies and role or
    // everyone pings too, where a search finds only my name
    if (!one && !query && Object.keys(f).length === 1 && this.me && f.mentions === this.me.username && this.can('pings_get')) {
      const d = await this.ask('pings_get', { limit: 50, offset: 0 }).catch(() => null);
      if (d) {
        const where = new Set(places.map(p => p.cid));
        for (const m of d.messages || []) { const p = m?.id && m.timestamp ? this.#where(m) : null; if (p && where.has(p.cid)) out.push({ ...this.message(m, p.cid), channel_name: p.name }); }
        out.sort((a, b) => b.created_at - a.created_at);
        return { messages: out.slice(0, 50), total: Number(d.total) || out.length };
      }
    }
    let total = 0;
    const queue = [...places].sort((a, b) => (Number(b.lastAt) || 0) - (Number(a.lastAt) || 0)).slice(0, 20);
    const run = async () => {
      for (let p; (p = queue.shift());) {
        const d = await this.ask(this.folded ? 'messages_get' : 'messages_search', { ...this.#at(p), ...(query ? { query } : {}), filters: f, limit: 25 }).catch(e => { if (one) throw e; return null; });
        const rows = d?.results || d?.val || [];
        total += Number(d?.total) || rows.length;
        for (const m of rows) if (m?.id && m.timestamp) out.push({ ...this.message(m, p.cid), channel_name: p.name });
      }
    };
    await Promise.all([run(), run(), run()]);
    out.sort((a, b) => b.created_at - a.created_at);
    return { messages: out.slice(0, 50), total };
  }

  // ── frames from Ember ──
  #fromEmber(m) {
    switch (m.type) {
      case 'auth': this.#signIn(m.session); return;
      case 'ping': try { this.#put({ cmd: 'ping' }); } catch { /* it closes by itself */ } return; // (its answer is the pong below)
      case 'chat_hello': if (this.ready) queueMicrotask(() => this.emit({ type: 'chat_ready', you: this.view(this.me) })); return;
      case 'chat_send':
        this.#post(m.channel, m).then(message => this.emit({ type: 'chat_ack', nonce: m.nonce, message }))
          .catch(e => this.emit({ type: 'chat_error', nonce: m.nonce, error: e.status === 0 ? 'offline' : e.message, request: 'chat_send' }));
        return;
      case 'chat_typing': {
        const p = this.places.get(m.channel);
        if (p?.type === 'text' && m.typing !== false) try { this.#put({ cmd: 'typing', ...this.#at(p), duration: 6000 }); } catch { /* not worth a word */ }
        return;
      }
      case 'chat_read': this.#read(m.channel, m.id).catch(() => {}); return;
      default: // (profile refreshes, client watches, voice: nothing there for them)
        if (/^chat_(rtc|voice)/.test(m.type)) this.emit({ type: 'chat_error', error: 'oc_unsupported', request: m.type });
    }
  }
  async #read(cid, num) {
    const p = this.#place(cid), uuid = num ? this.ids.get(num)?.uuid : null;
    if (p.type === 'text') await this.ask('unreads_ack', { ...this.#at(p), ...(uuid ? { message_id: uuid } : {}) });
  }

  // ── frames from the server ──
  #fromServer(m) {
    if (m.cmd === 'handshake') {
      this.hs = m.val;
      const s = this.sock;
      if (s?.readyState === 0) { s.readyState = 1; s.onopen?.(); }
      return;
    }
    if (m.cmd === 'ping' || m.cmd === 'pong') { this.emit({ type: 'pong' }); return; }
    if (m.cmd === 'auth_error') { this.#authError(m); return; }
    if (m.cmd === 'ready') { this.#signedIn(m).catch(() => this.#end(1006, '')); return; }
    const a = m.listener && this.asks.get(m.listener);
    if (a) {
      clearTimeout(a.t); this.asks.delete(m.listener);
      if (m.cmd === 'error') a.no(new OcError(said(m.val)));
      else if (m.cmd === 'rate_limit') a.no(new OcError(said(`${m.reason || 'Slow down'}${m.length > 0 ? ` (try again in ${Math.ceil(m.length / 1000)} s)` : ''}`), 429));
      else { if (NEWS.test(m.cmd) || (a.news && m.cmd === 'message_new')) this.#event(m); a.yes(m); }
      return;
    }
    if (this.ready) this.#event(m);
  }
  #authError(m) {
    const code = authCode(m);
    if (!this.ready && this.resuming && (code === 'oc_session_expired' || code === 'oc_refused')) { this.env.onSession?.(null); this.#signIn(FRESH); return; } // (that session is over: a new one)
    if (code === 'oc_password_incorrect') this.setPassword(null);
    if ((code === 'oc_application_required' || code === 'oc_not_whitelisted') && this.application != null) { // I'm asking to be let in: on the socket that was just turned away
      const message = this.application; this.application = null;
      const neu = this.can('application_new');
      this.ask(neu ? 'application_new' : 'application_submit', { message: message.slice(0, neu ? 500 : 1000) }).then(() => this.#end(REFUSED, 'oc_application_pending'), e => this.#end(REFUSED, e.message));
      return;
    }
    if (this.ready) { // out while I was in: never walk straight back in (signing in is joining over there)
      this.env.onSession?.(null);
      this.emit({ type: 'chat_server_removed', server: this.sid, reason: code === 'oc_banned' ? 'banned' : 'kicked' });
    }
    this.#end(REFUSED, code);
  }

  #soon(key, f, wait = 800) { clearTimeout(this.timers.get(key)); this.timers.set(key, setTimeout(() => { this.timers.delete(key); if (this.ready) f().catch(() => {}); }, wait)); }
  #member(u, change = 'role') { this.emit({ type: 'chat_member_update', server: this.sid, member: this.memberView(u), user_id: this.view(u).id, change, member_count: this.users.size }); }
  #presence(u) { this.emit({ type: 'chat_presence', server: this.sid, user_id: this.view(u).id, presence: isOn(u) ? 'online' : 'offline', there: statusIn(u) }); }
  // a message I have: changed, then shown again
  #changed(uuid, f) { const k = this.msgs.get(uuid); if (k) k.raw = f(k.raw); return k || null; }
  #event(m) {
    const at = m.channel || m.thread_id ? this.#where(m) : null;
    switch (m.cmd) {
      case 'message_new':
        if (!m.message?.id) return;
        if (!at) { if (m.thread_id) this.#refreshChannels(); return; } // (an old post somebody wrote in again: it's back on the list)
        this.#newest(at, m.message);
        for (const w of [...this.slashWaits]) w({ ...m.message, channel: m.message.channel || m.channel });
        this.emit({ type: 'chat_message', message: this.message(m.message, at.cid) });
        return;
      case 'message_edit': {
        // (the server adding a link's preview comes as an edit too: that isn't one by the author)
        const full = m.message?.content != null;
        const k = this.#changed(m.id || m.message?.id, raw => {
          const edited = !full || !!m.message.edited || m.message.content !== raw.content;
          return { ...raw, ...(m.message || { content: m.content }), ...(full ? { embeds: m.message.embeds || [] } : {}), reactions: m.message?.reactions || raw.reactions, edited: edited || !!raw.edited, edited_at: edited ? m.message?.edited_at || Date.now() / 1000 : raw.edited_at };
        });
        if (k) this.emit({ type: 'chat_message_update', message: this.message(k.raw, k.cid) });
        return;
      }
      case 'message_delete': {
        const num = this.ids.num(m.id), cid = this.msgs.get(m.id)?.cid || at?.cid;
        this.msgs.delete(m.id);
        if (num && cid) this.emit({ type: 'chat_message_delete', channel: cid, id: num });
        return;
      }
      case 'message_pin': case 'message_unpin': {
        const k = this.#changed(m.id, raw => ({ ...raw, pinned: m.pinned ?? m.cmd === 'message_pin' })), cid = k?.cid || at?.cid;
        if (k) this.emit({ type: 'chat_message_update', message: this.message(k.raw, k.cid) });
        if (cid) this.emit({ type: 'chat_pins_update', channel: cid });
        return;
      }
      case 'reaction_add': case 'reaction_remove': {
        const k = this.#changed(m.id, raw => {
          if (m.reactions && typeof m.reactions === 'object' && !Array.isArray(m.reactions)) return { ...raw, reactions: m.reactions };
          const r = { ...(raw.reactions || {}) }, list = (Array.isArray(r[m.emoji]) ? r[m.emoji] : []).filter(n => n !== m.from);
          if (m.cmd === 'reaction_add') list.push(m.from);
          if (list.length) r[m.emoji] = list; else delete r[m.emoji];
          return { ...raw, reactions: r };
        });
        if (k) this.emit({ type: 'chat_reactions', channel: k.cid, id: this.ids.num(m.id), reactions: this.#reactions(k.raw) });
        return;
      }
      case 'typing': {
        const u = this.named(m.user);
        if (!at || !u || u.id === this.me?.id) return;
        const p = this.view(u), key = `t:${at.cid}:${u.id}`, f = typing => this.emit({ type: 'chat_typing', channel: at.cid, username: p.username, user_id: p.id, typing });
        f(true);
        clearTimeout(this.timers.get(key));
        this.timers.set(key, setTimeout(() => { this.timers.delete(key); f(false); }, Math.min(Number(m.duration) || 6000, 15000)));
        return;
      }
      case 'unreads_update': case 'unreads_ack': {
        const key = m.thread_id ? `thread/${m.thread_id}` : m.channel;
        if (!key) return;
        this.unreads[key] = { ...(this.unreads[key] || {}), last_viewed: m.last_viewed, unread_count: 0, ping_count: 0 };
        if (at && m.cmd === 'unreads_update') this.emit({ type: 'chat_read_sync', sid: this.sid, channel: at.cid, id: String(ms(m.last_viewed) * 1000 + 999) });
        return;
      }
      case 'user_join': case 'user_connect': case 'user_disconnect': {
        if (!m.user?.id) return;
        const isNew = !this.users.has(m.user.id), u = this.#user(m.user);
        if (isNew) this.#member(u, 'joined'); else this.#presence(u);
        return;
      }
      case 'user_leave': case 'user_kick': {
        const u = this.named(m.username || m.user);
        if (!u || u.id === this.me?.id) return;
        this.users.delete(u.id); this.byName.delete(u.username.toLowerCase());
        this.emit({ type: 'chat_member_update', server: this.sid, user_id: this.view(u).id, username: this.view(u).username, change: 'left', member_count: this.users.size });
        return;
      }
      case 'status_get': {
        const u = this.named(m.username);
        if (u && m.status) this.#presence(this.#user({ ...u, status: m.status }));
        return;
      }
      case 'user_clients': { // somebody is on another device now
        const u = this.named(m.username);
        if (u) this.#presence(this.#user({ ...u, clients: m.clients, devices: m.devices }));
        return;
      }
      case 'nickname_update': case 'nickname_remove': case 'user_update': {
        const u = this.named(m.username || (typeof m.user === 'string' ? m.user : m.user?.username));
        if (!u) return;
        const nickname = m.cmd === 'nickname_remove' ? undefined : 'nickname' in m ? m.nickname || undefined : u.nickname;
        // (since 2026-12-15 a member's roles change with user_update too, and a server account can be renamed)
        const roles = Array.isArray(m.roles) ? { roles: m.roles, color: 'color' in m ? m.color : u.color } : {};
        if (m.renamed) this.byName.delete(u.username.toLowerCase());
        this.#member(this.#user({ ...u, nickname, ...(m.pfp ? { pfp: m.pfp } : {}), ...roles, ...(m.renamed ? { username: m.renamed } : {}) }));
        return;
      }
      case 'user_get': // somebody as they are now (after changing their own roles)
        if (m.user?.id && this.users.has(m.user.id)) this.#member(this.#user(m.user));
        return;
      case 'server_update': {
        this.hs = { ...this.hs, server: { ...this.hs?.server, ...Object.fromEntries(['name', 'icon', 'banner', 'thread_tags'].filter(k => k in m).map(k => [k, m[k]])) } };
        const { role: _r, perms: _p, invite: _i, ...server } = this.serverView(), i = this.info;
        this.emit({ type: 'instance_update', settings: { name: i.name, icon_url: i.icon_url, community: i.community } });
        this.emit({ type: 'chat_server_update', server });
        if ('thread_tags' in m) this.#refreshChannels();
        return;
      }
      case 'channels_get': this.#refreshChannels(); return;
      case 'slash_list': this.#slashChanged(m.commands); return;
      case 'slash_add': this.#slashChanged([...this.slash, ...(m.commands || (m.command ? [m.command] : []))]); return;
      case 'slash_remove': this.#slashChanged(removeFrom(this.slash, [...(m.commands || []), ...(m.command ? [m.command] : [])])); return;
      case 'thread_delete': this.extra.delete(String(m.thread_id || m.id)); this.#refreshChannels(); return;
      case 'thread_update': if (m.thread?.id && this.extra.has(String(m.thread.id))) this.extra.set(String(m.thread.id), { ...this.extra.get(String(m.thread.id)), ...m.thread }); this.#refreshChannels(); return;
      default:
        if (/^(channel|threads?)_/.test(m.cmd)) this.#refreshChannels();
        else if (/^(roles?_|user_roles?_|self_role)/.test(m.cmd)) this.#refreshRoles();
        else if (/^(emoji|sticker|assets?)_/.test(m.cmd)) this.#soon('emojis', async () => {
          await this.#loadEmojis();
          this.emit({ type: 'chat_emojis_update', server: this.sid });
          this.emit({ type: 'chat_stickers_update', server: this.sid, stickers: this.stickerViews() });
        });
    }
  }
  stickerViews() { return this.stickers.map(({ oid: _, ...s }) => s); }
  #channelsChanged() { this.emit({ type: 'chat_channels_update', server: this.sid, categories: [], channels: this.channelViews() }); }
  #refreshChannels() { this.#soon('channels', async () => { const d = await this.ask('channels_get'); await this.#counts(); this.#setChannels(await this.#withThreads(d.val)); this.#channelsChanged(); }); }
  #refreshRoles() {
    this.#soon('roles', async () => {
      const [d] = await Promise.all([this.ask('channels_get'), this.#loadRoles(), this.#loadUsers()]);
      this.#setChannels(await this.#withThreads(d.val));
      this.emit({ type: 'chat_roles_update', server: this.sid, roles: this.roleViews() });
      this.emit({ type: 'chat_members_stale', server: this.sid });
      this.emit({ type: 'chat_perms_changed', server: this.sid });
    });
  }
  async #counts() { const d = await this.ask('unreads_get', {}, 5000).catch(() => null); if (d?.unreads) this.unreads = d.unreads; }

  // ── the REST calls an ember-server would get ──
  async request(rel, options = {}) {
    try { return answer(200, await this.#rest(rel, options)); }
    catch (e) {
      if (!(e instanceof OcError)) { console.error('originChats', e); return answer(500, { error: 'request_failed' }); }
      if (e.status === 0) throw Object.assign(new Error('instance_unreachable'), { status: 0 });
      return answer(e.status, { error: e.message });
    }
  }
  async #rest(rel, { method = 'GET', body } = {}) {
    const u = new URL(rel, 'http://x'), q = u.searchParams;
    const [a, b, c, d, e] = u.pathname.replace(/^\/(chat|api\/v1)(?=\/)/, '').split('/').slice(1).map(decodeURIComponent);
    const data = (() => { try { return typeof body === 'string' ? JSON.parse(body) || {} : {}; } catch { return {}; } })();
    const get = method === 'GET', none = () => { throw new OcError(get ? 'not_found' : 'oc_unsupported', 404); };
    if (a === 'notify') return this.#notify(b, data, get);
    await this.whenReady();
    if (a === 'me' && get && !b) return { user: this.view(this.me), instance_admin: false, instance_owner: false, scopes: [] };
    if (a === 'emojis' && get) return { servers: [{ sid: this.sid, name: this.info.name, icon: this.info.icon_url || null, emojis: this.emojis.map(({ eid, name, url, animated }) => ({ eid, name, url, animated })) }] };
    if (a === 'servers' && !b && get) { await this.#counts(); return { servers: [this.serverView()] }; }
    if (a === 'servers' && b) {
      if (b !== this.sid) throw new OcError('server_not_found', 404);
      if (!c && get) { await this.#counts(); return { server: this.serverView(), categories: [], roles: this.roleViews(), voice: {}, channels: this.channelViews() }; }
      if (c === 'join') return { server: this.serverView() }; // (signed in is joined)
      if (c === 'leave') { await this.ask('user_leave'); this.env.onSession?.(null); this.setPassword(null); this.emit({ type: 'chat_server_removed', server: this.sid, reason: 'left' }); this.#end(REFUSED, 'oc_left'); return { ok: true }; }
      if (get && c === 'search') return this.#search(this.channels.filter(x => x.type === 'text'), q.get('q'));
      if (get && c === 'members' && !d) return { members: [...this.users.values()].map(x => this.memberView(x)) };
      if (get && c === 'stickers') return { stickers: this.stickerViews(), max: this.stickers.length };
      if (get && c === 'commands' && !d) return this.#slashView();
      if (c === 'interactions' && method === 'POST' && !d) {
        if (Number(data.type) === 4) return { choices: [] }; // (no suggestions as you type over there)
        if (Number(data.type) === 2) return this.#slashCall(data);
        throw new OcError('oc_unsupported', 404); // (no buttons, menus or forms in originChats messages)
      }
      if (c === 'interactions' && d === 'messages' && method === 'DELETE') return { ok: true }; // (a private answer: Ember already took it off the screen)
      if (get && c === 'bridged-members') return { bridges: [] };
      if (get && c === 'roles' && !d) return { roles: this.roleViews() };
      if (get && c === 'channels' && e === 'permissions') { const p = this.#place(d); return { names: bitNames(channelBits(p.permissions, this.myRoles, p)), owner: false, administrator: false }; }
    }
    if (a === 'channels' && b) {
      const p = this.#place(b);
      if (c === 'messages' && get) return this.#messages(b, q);
      if (c === 'messages' && method === 'POST') { const message = await this.#post(b, data); this.emit({ type: 'chat_message', message }); return { message }; }
      if (c === 'read') { await this.#read(b, data.id); return { ok: true }; }
      if (c === 'pins' && get) { const r = this.folded ? await this.ask('messages_get', { ...this.#at(p), pinned: true }) : await this.ask('messages_pinned', this.#at(p)); return { messages: (await this.#page(r.messages || r.val, p)).map(m => ({ ...m, pinned: true })).reverse() }; }
      if (c === 'search' && get) return this.#search(p.type === 'forum' ? this.channels.filter(x => x.forum === p.cid) : [p], q.get('q'));
      if (c === 'posts' && method === 'POST') return this.#newPost(p, data);
      if (c === 'posts' && get && p.type === 'forum') { // the next ones down
        this.wanted.set(p.channel, (this.wanted.get(p.channel) || POSTS) + POSTS);
        this.#setChannels(await this.#withThreads(this.raw));
        this.#channelsChanged();
        return { more: this.hasMore.has(p.channel) };
      }
      if (c === 'viewers' && get) {
        const sees = this.#views(p);
        return sees.length === this.users.size ? { all: true } : { all: false, ids: sees.map(x => this.view(x).id) };
      }
    }
    if (a === 'messages' && b) {
      const f = this.#found(b), at = { ...this.#at(f.place), id: f.uuid };
      if (!c && get && f.raw) return { message: this.message(f.raw, f.place.cid) };
      if (!c && method === 'PATCH') {
        const r = await this.ask('message_edit', { ...at, content: this.out(data.message) }), raw = this.msgs.get(f.uuid)?.raw || r.message;
        return { message: this.message(raw, f.place.cid) };
      }
      if (!c && method === 'DELETE') { await this.ask('message_delete', at); return { ok: true }; }
      if (c === 'pin' && !get) { await (this.can('message_pinning') ? this.ask('message_edit', { ...at, pinned: method !== 'DELETE' }) : this.ask(method === 'DELETE' ? 'message_unpin' : 'message_pin', at)); return { ok: true, pinned: method !== 'DELETE' }; }
      if (c === 'reactions' && d && !get) return this.#react(b, d, method !== 'DELETE');
    }
    return none();
  }
  // mute / notification settings: kept on this device (an originChats server has nothing to keep them in)
  #notify(target, patch, get) {
    const all = this.env.load?.('notify') || {};
    if (get) return { notify: all };
    const n = { level: 'default', muted_until: null, push: false, ...(all[target] || {}) };
    if (patch.level !== undefined) n.level = patch.level;
    if (patch.mute_minutes !== undefined) n.muted_until = patch.mute_minutes === 0 ? null : patch.mute_minutes < 0 ? 4102444800000 : Date.now() + patch.mute_minutes * 60000;
    this.env.save?.('notify', { ...all, [target]: n });
    return { notify: n };
  }
}

// just the handshake: what's at an address, without signing in. -> the handshake; throws when nothing there speaks originChats
export function readHandshake(origin, WS = globalThis.WebSocket, timeout = 8000) {
  return new Promise((yes, no) => {
    let ws = null;
    const done = () => { clearTimeout(t); if (ws) { ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch { /* gone */ } } };
    const fail = () => { done(); no(new Error('not_an_instance')); };
    const t = setTimeout(fail, timeout);
    try { ws = new WS(origin.replace(/^http/, 'ws')); } catch { fail(); return; }
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { fail(); return; }
      if (m?.cmd !== 'handshake' || !m.val?.server || typeof m.val.validator_key !== 'string') { fail(); return; }
      done(); yes(m.val);
    };
    ws.onclose = ws.onerror = fail;
  });
}
