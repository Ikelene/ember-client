// originChats servers behind Ember's own frames (src/chat/oc): the door, ids, messages, and which servers Discover lists
import { SIDE_MAX, listPosts, sidePosts } from '../src/chat/oc/posts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { OcClient, FRESH, REFUSED, readHandshake } from '../src/chat/oc/client.js';
import { commandsView, callFor, dedupe, removeFrom, interactionIn } from '../src/chat/oc/slash.js';
import { keyIsFor, federates, infoFrom, layout, personOf, FEDERATION_COMMANDS, statusIn, statusOut } from '../src/chat/oc/map.js';
import { ocText, ocAsks, parseOcInvite, ocInviteLink } from '../src/chat/oc/text.js';
import { iconOfName, ocPlaceLink, parseOcLink } from '../src/chat/oc/links.js';
import { loadOcDirectory, filterOc, forgetOcDirectory } from '../src/chat/oc/directory.js';

const ORIGIN = 'https://oc.example.com', KEY = `originChats-${ORIGIN}-${'a'.repeat(32)}`;
const hello = (over = {}) => ({ server: { name: 'Cove', owner: { name: 'mist' }, url: ORIGIN }, validator_key: KEY, limits: { post_content: 2000 }, access_control: { mode: 'open' }, capabilities: [...FEDERATION_COMMANDS], version: '1', ...over });
const ME = { id: '7~nookara.cc', username: 'fox~nookara.cc', roles: ['user'], status: { status: 'online' } };
const MIST = { id: 'abc', username: 'mist', roles: ['owner'] };
const CHANNELS = [{ name: 'general', type: 'text', permissions: { view: ['user'], send: ['user'] } }, { name: 'lounge', type: 'voice' }, { name: 'help', type: 'forum', permissions: { view: ['user'], send: ['user'] }, threads: [{ id: 't1', name: 'First post' }] }];

// a server that answers like originChats does
function rig({ hs = hello(), auth = () => ({ cmd: 'ready', user: ME, channels: CHANNELS, unreads: {}, session_token: 's1' }), slash = [], slashWait } = {}) {
  const sent = [], frames = [], asked = [], sessions = [];
  let sock = null;
  class WS {
    constructor(url) { this.url = url; this.readyState = 1; sock = this; queueMicrotask(() => this.say({ cmd: 'handshake', val: hs })); }
    say(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
    close() { this.readyState = 3; }
    send(t) {
      const m = JSON.parse(t); sent.push(m);
      const back = { auth: () => auth(m), users_list: () => ({ cmd: 'users_list', users: [ME, MIST] }), roles_list: () => ({ cmd: 'roles_list', val: {} }), emoji_list: () => ({ cmd: 'emoji_list', emojis: {} }), sticker_list: () => ({ cmd: 'sticker_list', stickers: {} }), unreads_get: () => ({ cmd: 'unreads_get', unreads: {} }), threads_get: () => ({ cmd: 'threads_get', val: [{ id: 't1', name: 'First post' }, { id: 't2', name: 'Not mine' }] }), slash_list: () => ({ cmd: 'slash_list', commands: slash }),
        message_new: () => ({ cmd: 'message_new', channel: m.channel, message: { id: 'u-mine', author_id: ME.id, user: ME.username, content: m.content, attachments: m.attachments, timestamp: 1796400001 } }) }[m.cmd];
      if (back) queueMicrotask(() => this.say({ ...back(), listener: m.listener }));
    }
  }
  const c = new OcClient(ORIGIN, { WebSocket: WS, validator: async k => { asked.push(k); return 'v'; }, onSession: t => sessions.push(t), slashWait });
  const go = (session = FRESH) => { const s = c.socket(); s.onopen = () => s.send(JSON.stringify({ type: 'auth', session })); s.onmessage = e => frames.push(JSON.parse(e.data)); s.onclose = e => frames.push({ type: 'closed', ...e }); return s; };
  return { c, go, sent, frames, asked, sessions, say: m => sock.say(m) };
}
const tick = () => new Promise(r => setTimeout(r, 10));

test('a sign-in key has to name the server it came from', async () => {
  assert.ok(keyIsFor(KEY, ORIGIN));
  for (const k of [`originChats-https://evil.example-${'a'.repeat(32)}`, `originChats-${'a'.repeat(32)}`, '', null]) assert.ok(!keyIsFor(k, ORIGIN), String(k));
  const r = rig({ hs: hello({ validator_key: `originChats-https://other.example.com-${'a'.repeat(32)}` }) });
  r.go();
  await assert.rejects(r.c.whenReady(), /oc_bad_key/);
  assert.deepEqual(r.asked, []); // (Nookara was never asked to sign it)
});

test('signing in: the validator goes with nookara.cc, the session is kept', async () => {
  const r = rig(); r.go(); await r.c.whenReady();
  const a = r.sent.find(m => m.cmd === 'auth');
  assert.equal(a.home_server, 'nookara.cc'); assert.equal(a.validator, 'v'); assert.deepEqual(r.asked, [KEY]); assert.deepEqual(r.sessions, ['s1']);
  const { servers: [s] } = await (await r.c.request('/chat/servers')).json();
  assert.equal(s.name, 'Cove');
  const d = await (await r.c.request(`/chat/servers/${s.sid}`)).json();
  const help = d.channels.find(x => x.type === 'forum').cid;
  assert.deepEqual(d.channels.map(x => [x.type, x.name, x.forum]), [['text', 'general', undefined], ['forum', 'help', undefined], ['text', 'First post', help], ['text', 'Not mine', help]]); // (no voice, a forum is a channel and its posts say which one they're in)
  assert.deepEqual(d.categories, []);
});

test('a refusal says why and asks for the right thing', async () => {
  const r = rig({ auth: () => ({ cmd: 'auth_error', val: 'x', reason: 'password_required' }) }); r.go();
  await assert.rejects(r.c.whenReady(), /oc_password_required/);
  await tick();
  assert.equal(r.frames.at(-1).code, REFUSED);
  assert.equal(ocAsks('oc_password_required'), 'password'); assert.equal(ocAsks('oc_invite_invalid'), 'invite'); assert.equal(ocAsks('oc_banned'), null);
  assert.equal(ocText('oc:Slow down'), 'Slow down'); assert.notEqual(ocText('oc_banned'), ocText('oc_refused'));
});

test('a session that ran out becomes a new sign-in; a kick does not', async () => {
  let n = 0;
  const r = rig({ auth: m => (m.session ? { cmd: 'auth_error', reason: 'session_expired' } : (n++, { cmd: 'ready', user: ME, channels: CHANNELS, unreads: {}, session_token: 's2' })) });
  r.go('old'); await r.c.whenReady();
  assert.equal(n, 1); assert.deepEqual(r.sessions, [null, 's2']);
  r.say({ cmd: 'auth_error', val: 'You were kicked', reason: 'kicked' }); await tick();
  assert.ok(r.frames.some(f => f.type === 'chat_server_removed')); assert.equal(r.frames.at(-1).reason, 'oc_kicked'); assert.equal(n, 1);
});

test('messages both ways: people, files, the server itself', async () => {
  const r = rig(); r.go(); await r.c.whenReady();
  const { channels } = await (await r.c.request(`/chat/servers/${r.c.sid}`)).json(), cid = channels[0].cid;
  r.say({ cmd: 'message_new', channel: 'general', message: { id: 'u1', author_id: 'abc', user: 'mist', content: 'hi', timestamp: 1796400000 } });
  const m = r.frames.find(f => f.type === 'chat_message').message;
  assert.equal(m.channel, cid); assert.equal(m.author.id, 'abc@rotur.dev'); assert.equal(m.created_at, 1796400000000);
  r.say({ cmd: 'message_new', channel: 'general', message: { id: 'u2', author_id: 'originChats', user: 'originChats', content: 'Welcome', timestamp: 1796400000.5 } });
  assert.equal(r.frames.filter(f => f.type === 'chat_message')[1].message.author.name_only, true);
  const { message } = await (await r.c.request(`/chat/channels/${cid}/messages`, { method: 'POST', body: JSON.stringify({ message: 'yo', attachments: [{ url: 'https://nookara.cc/uploads/a.png', name: 'a.png', type: 'image/png', size: 5 }] }) })).json();
  assert.equal(message.author.id, 'v:7'); assert.equal(message.attachments[0].url, 'https://nookara.cc/uploads/a.png');
  assert.ok(BigInt(message.id) > BigInt(m.id));
  const no = await r.c.request('/chat/polls', { method: 'POST', body: '{}' });
  assert.equal((await no.json()).error, 'oc_unsupported');
});

test('nobody can pass for a Nookara account', () => {
  assert.equal(personOf({ id: '7~nookara.cc', username: 'fox~nookara.cc' }, 'oc.example.com').id, 'v:7');
  for (const u of [{ id: '7~evil.example', username: 'fox~evil.example' }, { id: '7', username: 'fox' }, { id: 'v:7', username: 'fox' }, { id: 'USR:local_7~nookara.cc', username: 'fox' }]) assert.equal(personOf(u, 'oc.example.com').kind, 'remote', u.id);
});

test('Discover lists only servers that show the federation commands', async () => {
  forgetOcDirectory();
  const rows = ['a', 'b', 'c', 'd'].map(h => ({ url: `https://${h}.example`, websocket_url: `wss://${h}.example`, name: h, description: `about ${h}`, tags: ['cosy'] })).concat({ websocket_url: 'ws://plain.example', name: 'plain' });
  const asked = [];
  const hi = async o => { asked.push(o); if (o.includes('//c.')) throw new Error('down'); return hello({ server: { name: o[8].toUpperCase() }, capabilities: o.includes('//b.') ? ['message_new'] : [...FEDERATION_COMMANDS] }); };
  const list = await loadOcDirectory(() => {}, { fetch: async () => ({ ok: true, json: async () => ({ servers: rows }) }), hello: hi });
  assert.deepEqual(list.map(r => r.origin), ['https://a.example', 'https://d.example']); assert.equal(asked.length, 4);
  assert.equal(filterOc(list, 'about D').length, 1); assert.equal(filterOc(list, 'cosy').length, 2);
  assert.ok(!federates(hello({ capabilities: FEDERATION_COMMANDS.slice(1) })));
  assert.equal(infoFrom(hello({ access_control: { mode: 'password' } }), ORIGIN).community.join_policy, 'password');
});

test('originChats invite links', () => {
  assert.deepEqual(parseOcInvite('https://originchats.com/invite/chats.mistium.com/AB12'), { origin: 'https://chats.mistium.com', invite: 'AB12' });
  assert.deepEqual(parseOcInvite(ocInviteLink(ORIGIN)), { origin: ORIGIN, invite: null });
  for (const x of ['https://evil.com/invite/a.b', 'https://originchats.com/app/a.b', 'https://originchats.com/invite/a%2F@b', 'x', '']) assert.equal(parseOcInvite(x), null, x);
});

test('something that is not originChats is not taken for it', async () => {
  class WS { constructor() { queueMicrotask(() => this.onmessage?.({ data: '{"type":"hello"}' })); } close() {} }
  await assert.rejects(readHandshake(ORIGIN, WS), /not_an_instance/);
});

test("Ember's emojis are written with the homeserver that has them, and come back as the same emoji", async () => {
  const { linkOf, emberEmoji } = await import('../src/chat/oc/emojiLinks.js');
  const E = 'e0123456789', N = String(0x0123456789), yes = () => true, no = () => false;
  assert.deepEqual(linkOf(E, `https://nookara.cc/uploads/emojis/${E}.png`, no), { host: 'nookara.cc', id: N });
  assert.deepEqual(linkOf(E, `https://cdn.nookara.cc/uploads/emojis/${E}.gif`, no), { host: 'nookara.cc', id: N });
  assert.deepEqual(linkOf(E, `https://chat.example.org/uploads/emojis/${E}.png`, yes), { host: 'chat.example.org', id: N });
  assert.equal(linkOf(E, `https://chat.example.org/uploads/emojis/${E}.png`, no), null); // (that server is too old to answer)
  assert.deepEqual(linkOf('eaaaaaaaaaa', 'https://other.example.com/emojis/12', no), { host: 'other.example.com', id: '12' });
  assert.equal(linkOf(E, undefined, yes), null);
  const urls = { [E]: `https://nookara.cc/uploads/emojis/${E}.png` }, urlOf = x => urls[x];
  assert.deepEqual(emberEmoji('nookara.cc', `blob-${E}`, urlOf), { name: 'blob', eid: E });
  assert.deepEqual(emberEmoji('evil.example', `blob-${E}`, urlOf), { name: 'blob', eid: null }); // (not that emoji: another host says it)
  assert.deepEqual(emberEmoji('nookara.cc', N, urlOf), { name: null, eid: E });
  assert.equal(emberEmoji('evil.example', N, urlOf), null);
  assert.equal(emberEmoji('nookara.cc', '12', urlOf), null);

  const r = rig(); r.go(); await r.c.whenReady();
  r.c.env.emojiUrl = urlOf; r.c.env.emojiLink = eid => linkOf(eid, urlOf(eid), no); r.c.env.emojiName = () => 'blob';
  assert.equal(r.c.out(`hi <:blob:${E}> <:gone:e9999999999>`), `hi <emoji:nookara.cc/${N}> :gone:`);
  const { servers: [s] } = await (await r.c.request('/chat/servers')).json(), d = await (await r.c.request(`/chat/servers/${s.sid}`)).json();
  const m = r.c.message({ id: 'u-e', author_id: MIST.id, user: 'mist', content: `<emoji:nookara.cc/${N}> <emoji:evil.example/cat-${E}>`, timestamp: 1796400001, reactions: { [`<emoji:nookara.cc/blob-${E}>`]: ['mist'] } }, d.channels[0].cid);
  assert.match(m.body, new RegExp(`^<:blob:${E}> <:cat:e(?!0123456789)[0-9a-f]{10}>$`));
  assert.equal(m.reactions[0].emoji, `<:blob:${E}>`);
});

test('a GIF from the picker goes out as a picture, not as a file', async () => {
  const { attachmentOut } = await import('../src/chat/oc/map.js');
  const name = "Ahoklollmao: Man Explains 'Of C.";
  assert.equal(attachmentOut({ type: 'gif', name, url: 'https://static.klipy.com/a/b.gif' }, 'x').mime_type, 'image/gif');
  assert.equal(attachmentOut({ type: 'gif', name, url: 'https://static.klipy.com/a/b.webp?x=1' }, 'x').mime_type, 'image/webp');
  assert.equal(attachmentOut({ type: 'gif', name, url: 'https://static.klipy.com/a/b' }, 'x').mime_type, 'image/gif');
  assert.equal(attachmentOut({ type: 'file', name: 'a.blend', url: 'https://x/a.blend' }, 'x').mime_type, 'application/octet-stream');
  // (the ones Ember already sent as files show as pictures here too)
  const { attachmentIn } = await import('../src/chat/oc/map.js');
  assert.equal(attachmentIn({ filename: name, mime_type: 'application/octet-stream', url: 'https://static.klipy.com/a/b.gif' }).type, 'image');
  assert.equal(attachmentIn({ filename: 'a.blend', mime_type: 'application/octet-stream', url: 'https://x/a.blend' }).type, 'file');
});

test('links to channels, posts and messages there', () => {
  const at = { origin: 'https://chats.mistium.com', host: 'chats.mistium.com', channel: 'roturboard', thread: null, message: null };
  assert.deepEqual(parseOcLink('https://originchats.com/app/chats.mistium.com/roturboard'), at);
  assert.deepEqual(parseOcLink('https://originchats.com/app/chats.mistium.com/roturboard/a1-b2'), { ...at, thread: 'a1-b2' });
  assert.deepEqual(parseOcLink('https://originchats.com/message/chats.mistium.com/roturboard/m1'), { ...at, message: 'm1' });
  assert.deepEqual(parseOcLink('https://originchats.com/message/chats.mistium.com/roturboard/a1/m1'), { ...at, thread: 'a1', message: 'm1' });
  assert.equal(parseOcLink('https://originchats.com/app/chats.mistium.com').channel, null);
  assert.equal(parseOcLink('https://originchats.com/app/a.b/caf%C3%A9%20chat').channel, 'café chat');
  for (const p of [at, { ...at, channel: 'a b/c', thread: 't' }, { ...at, thread: 't', message: 'm' }]) assert.deepEqual(parseOcLink(ocPlaceLink(p)), p);
  for (const x of ['https://originchats.com/app/shop/a.b', 'https://originchats.com/app', 'https://evil.com/app/a.b/c', 'https://originchats.com/app/a.b/%E0%A4', 'https://originchats.com/app/u%40a.b/c', 'https://originchats.com/message/a.b/c', 'https://originchats.com/invite/a.b', 'x', null]) assert.equal(parseOcLink(x), null, x);
});

test('a channel link in a message is the channel here, and goes out as their link', async () => {
  const r = rig(); r.go(); await r.c.whenReady();
  const { channels } = await (await r.c.request(`/chat/servers/${r.c.sid}`)).json(), [gen, post] = ['general', 'First post'].map(n => channels.find(c => c.name === n).cid);
  const L = `https://originchats.com/app/${r.c.host}`, read = content => { r.say({ cmd: 'message_new', channel: 'general', message: { id: `x${Math.random()}`, author_id: 'abc', user: 'mist', content, timestamp: 1796400000 } }); return r.frames.filter(f => f.type === 'chat_message').at(-1).message.body; };
  assert.equal(read(`see <${L}/general> or ${L}/help/t1.`), `see <#${gen}> or <#${post}>.`);
  for (const same of [`${L}/nope`, `${L}/lounge`, '<https://originchats.com/app/other.example/general>', `[here](${L}/general)`, `\`${L}/general\``]) assert.equal(read(same), same);
  assert.equal(read('originChats:<message>//a.b/general/abcdef12'), 'https://originchats.com/message/a.b/general/abcdef12');
  assert.equal(r.c.out(`<#${gen}> <#${post}>`), `<${L}/general> <${L}/help/t1>`);
  assert.deepEqual(await r.c.placeOf({ channel: 'general' }), { cid: gen, mid: null });
  assert.equal((await r.c.placeOf({ channel: 'lounge' })).cid, null);
});

test('channel icons: their picture, else the one its name gets there', () => {
  const ch = (name, icon) => layout([{ name, type: 'text', icon }])[0].icon;
  assert.equal(ch('rules', 'https://a.b/i.png'), 'https://a.b/i.png'); assert.equal(ch('rules', 'javascript:1'), 'scroll-text');
  assert.equal(ch('general'), null); assert.equal(iconOfName('announcements'), 'megaphone'); assert.equal(iconOfName('bot-commands'), null);
});

test('forums: more posts, an old one by its link, making one', async () => {
  const all = Array.from({ length: 120 }, (_, i) => ({ id: `p${i}`, name: `Post ${i}`, parent_channel: 'help', created_by: 'mist', created_at: 1796400000 - i, message_count: 3, last_message_id: `m${i}`, last_message: 1796400000 - i, participants: i ? ['mist'] : ['mist', ME.username], tags: ['pl', 'old'] }));
  const r = rig({ hs: hello({ server: { name: 'Cove', url: ORIGIN, thread_tags: [{ id: 'pl', name: 'planned', color: '#00ff00' }] } }) }); const WS = r.c.env.WebSocket, plain = WS.prototype.send;
  let made = null;
  WS.prototype.send = function (t) {
    const m = JSON.parse(t), say = x => queueMicrotask(() => this.say({ ...x, listener: m.listener }));
    if (m.cmd === 'threads_get') { const at = Number(m.cursor || 0), val = all.slice(at, at + m.limit); r.sent.push(m); say({ cmd: 'threads_get', val, has_more: at + m.limit < all.length, ...(at + m.limit < all.length ? { next_cursor: String(at + m.limit) } : {}) }); return; }
    if (m.cmd === 'thread_get') { say(m.thread_id === 'p119' ? { cmd: 'thread_get', thread: all[119] } : { cmd: 'error', val: 'Thread not found' }); return; }
    if (m.cmd === 'thread_create') { made = m; say({ cmd: 'thread_create', channel: 'help', thread: { id: 'mine', name: m.name, parent_channel: 'help', created_by: ME.username, created_at: 1796400002, message_count: 0, participants: [ME.username], tags: [] } }); return; }
    plain.call(this, t);
  };
  r.go(); await r.c.whenReady();
  const posts = () => r.c.channelViews().filter(c => c.forum), forum = r.c.channelViews().find(c => c.type === 'forum');
  assert.equal(posts().length, 50); assert.equal(forum.more, true); assert.equal(forum.can_create, true); assert.equal(forum.can_post, false);
  assert.equal(posts()[0].post.joined, true); assert.equal(posts()[1].post.joined, false);
  assert.equal(posts()[0].post.by.display_name, 'mist'); assert.deepEqual(posts()[0].post.tags.map(t => t.name), ['planned', 'old']);
  assert.deepEqual(await (await r.c.request(`/chat/channels/${forum.cid}/posts`)).json(), { more: true });
  assert.equal(posts().length, 100);
  assert.deepEqual(await (await r.c.request(`/chat/channels/${forum.cid}/posts`)).json(), { more: false });
  assert.equal(posts().length, 120);
  r.c.wanted.clear(); r.c.extra.clear();
  // unread: kept under thread/<id>; a post I had nothing to do with isn't, unless it names me
  r.c.unreads = { 'thread/p0': { unread_count: 2 }, 'thread/p1': { unread_count: 3 }, 'thread/p2': { unread_count: 1, ping_count: 1 }, 'thread/p3': { unread_count: 4, last_viewed: 1796300000 } };
  assert.deepEqual(posts().slice(0, 5).map(c => [c.unread, c.unread_count, c.mentions]), [[true, 2, 0], [false, 0, 0], [true, 1, 1], [true, 4, 0], [false, 0, 0]]);
  r.say({ cmd: 'unreads_update', channel: 'help', thread_id: 'p3', last_viewed: 1796400000 }); assert.equal(posts()[3].unread, false);
  // a link to the forum, to a post that's too old for the list, to one that's gone
  assert.equal((await r.c.placeOf({ channel: 'help' })).cid, forum.cid);
  const back = rig(); // (a fresh client only knows the first 50)
  back.c.env.WebSocket.prototype.send = WS.prototype.send; back.go(); await back.c.whenReady();
  const old = await back.c.placeOf({ channel: 'help', thread: 'p119' });
  assert.ok(old.cid); assert.equal(back.c.channelViews().find(c => c.cid === old.cid).name, 'Post 119'); assert.equal(back.frames.at(-1).type, 'chat_channels_update');
  assert.equal((await back.c.placeOf({ channel: 'help', thread: 'nope' })).cid, null);
  // making one: it's there at once, with its first message in it
  const d = await (await r.c.request(`/chat/channels/${forum.cid}/posts`, { method: 'POST', body: JSON.stringify({ name: ' New idea ', message: 'hello', tags: ['planned'] }) })).json();
  assert.deepEqual([made.channel, made.name, made.tags], ['help', 'New idea', ['planned']]);
  const sent = r.sent.findLast(m => m.cmd === 'message_new');
  assert.deepEqual([sent.channel, sent.thread_id, sent.content, d.failed], ['help', 'mine', 'hello', null]);
  const mine = r.c.channelViews().find(c => c.cid === d.cid);
  assert.equal(mine.name, 'New idea'); assert.equal(mine.post.count, 1);
  r.say({ cmd: 'thread_delete', channel: 'help', thread_id: 'mine' });
  assert.equal(r.c.extra.size, 0);
});

test('which posts show under a forum, and their order in it', () => {
  const p = (cid, o = {}) => ({ cid, name: o.name || cid, last_message_id: String((o.at || 1) * 1000), post: { created_at: o.made || 1, joined: !!o.joined, pinned: !!o.pinned, tags: o.tags || [] }, un: o.un, pings: o.pings || 0 });
  const show = (list, open) => sidePosts(list, { open, unread: c => !!c.un, pings: c => c.pings }).map(c => c.cid);
  const list = [p('a'), p('b', { un: true }), p('c', { un: true, joined: true, made: 3 }), p('d', { pings: 2, made: 2 }), p('e', { joined: true })];
  assert.deepEqual(show(list, null), ['d', 'c']);
  assert.deepEqual(show(list, 'a'), ['a', 'd', 'c']);
  const many = Array.from({ length: 20 }, (_, i) => p(`x${i}`, { un: true, joined: true, at: i + 1 }));
  assert.equal(show(many, 'x0').length, SIDE_MAX); assert.ok(show(many, 'x0').includes('x0')); assert.ok(show(many, 'x0').includes('x19'));
  const posts = [p('one', { at: 1, made: 9 }), p('two', { at: 5, made: 2, tags: [{ id: 't' }] }), p('pin', { at: 0, made: 1, pinned: true })];
  const order = o => listPosts(posts, o).map(c => c.cid);
  assert.deepEqual(order(), ['pin', 'two', 'one']); assert.deepEqual(order({ sort: 'new' }), ['pin', 'one', 'two']);
  assert.deepEqual(order({ q: 'TW' }), ['two']); assert.deepEqual(order({ tag: 't' }), ['two']);
});

test('statuses: what goes there and what comes from there', () => {
  assert.deepEqual(statusOut({ status: 'blue', custom: ' hi ' }), { status: 'online', text: 'hi' });
  assert.deepEqual(statusOut({ status: 'idle' }), { status: 'idle', text: '' });
  assert.deepEqual(statusOut({ status: 'invisible', custom: 'secret' }), { status: 'invisible', text: '' });
  assert.equal(statusOut({ status: 'online', custom: 'x'.repeat(140) }).text.length, 100);
  for (const p of [null, {}, { status: 'offline' }, { status: 'constructor' }]) assert.equal(statusOut(p), null);
  assert.deepEqual(statusIn({ status: { status: 'dnd', text: 'busy <emoji:a/b>' }, devices: ['mobile'] }), { status: 'dnd', custom: 'busy', mobile: true, console: false });
  assert.equal(statusIn({ status: { status: 'online' }, devices: ['mobile', 'computer'] }).mobile, false);
  for (const u of [{}, { status: { status: 'offline' } }, { status: { status: 'invisible' } }]) assert.equal(statusIn(u), null);
});

test('statuses on a connection: mine is sent when it differs, theirs reaches the member list', async () => {
  const r = rig(), sets = () => r.sent.filter(m => m.cmd === 'status_set').map(m => [m.status, m.text]);
  r.c.setStatus({ status: 'invisible', text: '' });
  r.go(); await r.c.whenReady();
  assert.deepEqual(sets(), [['invisible', '']]);
  const { listener } = r.sent.find(m => m.cmd === 'status_set');
  r.say({ cmd: 'status_set', status: { status: 'invisible', text: '' }, listener }); await tick();
  r.c.setStatus({ status: 'dnd', text: 'a' }); r.c.setStatus({ status: 'idle', text: 'b' });
  await new Promise(y => setTimeout(y, 450));
  assert.deepEqual(sets(), [['invisible', ''], ['idle', 'b']]); // (one after another: only the last)
  const last = () => r.frames.filter(f => f.type === 'chat_presence').at(-1);
  r.say({ cmd: 'status_get', username: 'mist', status: { status: 'dnd', text: 'busy' } }); await tick();
  assert.equal(last().presence, 'online'); assert.equal(last().there.status, 'dnd'); assert.equal(last().there.custom, 'busy');
  r.say({ cmd: 'user_clients', username: 'mist', clients: [], devices: ['mobile'] }); await tick();
  assert.equal(last().there.mobile, true); assert.equal(last().there.status, 'dnd');
  r.say({ cmd: 'user_disconnect', user: { ...MIST, status: { status: 'offline' } } }); await tick();
  assert.equal(last().presence, 'offline'); assert.equal(last().there, null);
  assert.deepEqual(sets().length, 2); // (what others do never sends mine again)
});

test('invites to originChats servers: the card, from the server or from the invite page', async () => {
  const { inviteFromInfo, inviteFromPage, ocHosted } = await import('../src/chat/oc/text.js');
  const { isHiddenInviteLine, embedLabel } = await import('../src/chat/inviteLink.js');
  const link = 'https://originchats.com/invite/orbit.host.originchats.com';
  assert.equal(isHiddenInviteLine(link), true);
  assert.equal(isHiddenInviteLine(`look ${link}`), false);
  assert.equal(embedLabel(link), 'Server Invite');
  const O = 'https://orbit.host.originchats.com', info = (icon, stats) => inviteFromInfo({ server: { name: 'orbit', icon, banner: '' }, stats }, O);
  assert.deepEqual(info('/icon.png', { connected_users: 3, total_users: 7 }), { name: 'orbit', icon: `${O}/icon.png`, banner: null, online: 3, members: 7 });
  assert.equal(info('https://grabber.example/x.png').icon, null); // (a picture on someone else's site would say who saw the invite)
  assert.equal(info('http://avatars.rotur.dev/x').icon, null);
  assert.equal(info('https://avatars.rotur.dev/x').icon, 'https://avatars.rotur.dev/x');
  assert.equal(inviteFromInfo({}, O), null);
  assert.deepEqual(inviteFromPage({ title: 'orbit | originChats', description: '3 online · 7 members · 1 channels' }), { name: 'orbit', icon: null, banner: null, online: 3, members: 7 });
  assert.equal(inviteFromPage({ title: 'originChats' }), null);
  assert.equal(ocHosted('orbit.host.originchats.com'), true);
  assert.equal(ocHosted('eviloriginchats.com'), false);
});
test("a link's preview from an originChats server is a small card, a bot's embed stays one", async () => {
  const { embedIn } = await import('../src/chat/oc/map.js');
  const e = { type: 'link', url: 'https://a.example/p', title: 'Post', description: 'hi', image: { url: 'https://a.example/i.png' }, site_name: 'a', footer: { text: 'a' }, provider: { name: 'a' } };
  assert.deepEqual(embedIn(e).link, { site: 'a', title: 'Post', url: 'https://a.example/p', description: 'hi', color: null, image: 'https://a.example/i.png' });
  assert.equal(embedIn({ ...e, type: 'rich' }).link, undefined);
});

test("a link's preview comes as an edit, and that's not the author editing", async () => {
  const r = rig({ hs: hello({ capabilities: [...FEDERATION_COMMANDS, 'server_side_embeds'] }) }); r.go(); await r.c.whenReady();
  assert.ok(r.sent.find(m => m.cmd === 'capabilities').val.includes('server_side_embeds')); // (or the server never sends them)
  const raw = { id: 'u1', author_id: 'abc', user: 'mist', content: 'see https://a.example/p', timestamp: 1796400000 };
  r.say({ cmd: 'message_new', channel: 'general', message: raw });
  assert.equal(r.frames.find(f => f.type === 'chat_message').message.suppress_embeds, true);
  const last = () => r.frames.filter(f => f.type === 'chat_message_update').at(-1).message;
  r.say({ cmd: 'message_edit', channel: 'general', id: 'u1', message: { ...raw, embeds: [{ type: 'link', url: 'https://a.example/p', title: 'Post', generated: true }] } });
  assert.equal(last().embeds[0].link.title, 'Post'); assert.equal(last().edited_at, null);
  r.say({ cmd: 'message_edit', channel: 'general', id: 'u1', message: { ...raw, content: 'no link', edited: true, edited_at: 1796400009 } });
  assert.equal(last().embeds, undefined); assert.equal(last().edited_at, 1796400009000);
});

test('a server that makes no previews leaves them to Ember', async () => {
  const r = rig(); r.go(); await r.c.whenReady();
  r.say({ cmd: 'message_new', channel: 'general', message: { id: 'u1', author_id: 'abc', user: 'mist', content: 'https://a.example/p', timestamp: 1796400000 } });
  assert.equal(r.frames.find(f => f.type === 'chat_message').message.suppress_embeds, false);
});

test('links Ember has its own card for', async () => {
  const { hasOwnCard } = await import('../src/chat/inviteLink.js');
  for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ']) assert.ok(hasOwnCard(u), u);
  for (const u of ['https://docs.originchats.com/protocol/', 'https://github.com/a/b', 'https://some.example/invite/abcd']) assert.ok(!hasOwnCard(u), u);
});

test('jumping to a message asks for what is around it', async () => {
  const r = rig({ hs: hello({ capabilities: [...FEDERATION_COMMANDS, 'messages_around'] }) }); r.go(); await r.c.whenReady();
  const cid = (await (await r.c.request(`/chat/servers/${r.c.sid}`)).json()).channels[0].cid;
  const raw = i => ({ id: `u${i}`, author_id: 'abc', user: 'mist', content: `n${i}`, timestamp: 1796400000 + i });
  r.say({ cmd: 'message_new', channel: 'general', message: raw(5) });
  const id = r.frames.find(f => f.type === 'chat_message').message.id;
  const ask = async (q, back) => {
    const p = r.c.request(`/chat/channels/${cid}/messages?${q}`); await tick();
    const m = r.sent.filter(x => x.cmd === 'messages_around').at(-1);
    r.say({ cmd: 'messages_around', channel: 'general', listener: m.listener, ...back });
    return [m, await (await p).json()];
  };
  const [a, d] = await ask(`around=${id}&limit=40`, { messages: [4, 5, 6].map(raw), at_start: true });
  assert.equal(a.around, 'u5'); assert.deepEqual(a.bounds, { above: 40, below: 40 });
  assert.deepEqual(d.messages.map(m => m.body), ['n4', 'n5', 'n6']); assert.equal(d.has_more, false); assert.equal(d.has_newer, true);
  const [b, e] = await ask(`after=${id}&limit=50&page=1`, { messages: [5, 6, 7].map(raw), at_end: true });
  assert.deepEqual(b.bounds, { above: 50, below: 0 }); assert.deepEqual(e.messages.map(m => m.body), ['n6', 'n7']); assert.equal(e.has_more, false);
});

test('an Ember server emoji sent somewhere else carries its server, so everyone sees it', async () => {
  const { portableEmojis } = await import('../src/chat/oc/emojiLinks.js');
  const urls = { e464b14c621: 'https://chat.example.dev/uploads/emojis/e464b14c621.png', e000000000a: 'https://cdn.nookara.cc/uploads/emojis/e000000000a.gif', e0000000001: 'https://old.example/uploads/emojis/e0000000001.png' };
  const urlOf = e => urls[e], answers = h => h === 'chat.example.dev';
  const t = 'hi <:alpha_particle:e464b14c621> <a:cat:e000000000a> <:old:e0000000001> <:unknown:e1111111111>';
  assert.equal(portableEmojis(t, 'nookara.cc', urlOf, answers), 'hi <emoji:chat.example.dev/alpha_particle-e464b14c621> <a:cat:e000000000a> <:old:e0000000001> <:unknown:e1111111111>');
  assert.equal(portableEmojis(t, 'chat.example.dev', urlOf, answers), t); // (on its own server it stays as it is)
});

test("the Inbox's mentions come from the server's own pings when it has them (replies and role pings too)", async () => {
  const r = rig({ hs: hello({ capabilities: [...FEDERATION_COMMANDS, 'pings_get'] }) }); r.go(); await r.c.whenReady();
  const raw = (i, channel = 'general', more = {}) => ({ id: `p${i}`, author_id: 'abc', user: 'mist', content: `ping ${i}`, timestamp: 1796400000 + i, channel, ...more });
  const p = r.c.request(`/chat/servers/${r.c.sid}/search?q=${encodeURIComponent('mentions:me')}`); await tick();
  const asked = r.sent.find(x => x.cmd === 'pings_get');
  assert.ok(asked, r.sent.map(x => x.cmd).join(','));
  assert.equal(r.sent.some(x => x.cmd === 'messages_search'), false);
  r.say({ cmd: 'pings_get', listener: asked.listener, messages: [raw(1), raw(3), raw(2, 'nowhere-here')], total: 3, offset: 0 });
  const d = await (await p).json();
  assert.deepEqual(d.messages.map(m => m.body), ['ping 3', 'ping 1']); // (newest first; a channel Ember doesn't have is left out)
  assert.equal(d.messages[0].channel_name, 'general'); assert.equal(d.total, 3);
  // a search for words, or a server without pings_get: a search as before
  const s = rig(); s.go(); await s.c.whenReady();
  s.c.request(`/chat/servers/${s.c.sid}/search?q=${encodeURIComponent('mentions:me')}`); await tick();
  assert.ok(s.sent.some(x => x.cmd === 'messages_search')); assert.equal(s.sent.some(x => x.cmd === 'pings_get'), false);
  r.c.request(`/chat/servers/${r.c.sid}/search?q=${encodeURIComponent('mentions:me hello')}`); await tick();
  assert.equal(r.sent.filter(x => x.cmd === 'pings_get').length, 1);
});

const QUOTE = { name: 'quote', description: 'Make a quote', registeredBy: 'mist', ephemeral: false, whitelistRoles: null, blacklistRoles: null, options: [
  { name: 'user', description: 'Who', type: 'user', required: true, choices: null }, { name: 'n', description: 'How many', type: 'int', required: false, choices: null },
  { name: 'style', description: 'Style', type: 'enum', required: false, choices: ['dark', 'light'] }, { name: 'loud', description: 'Loud', type: 'bool', required: false, choices: null }] };
const MUTE = { name: 'mute', description: 'Mute someone', registeredBy: 'originChats', options: [{ name: 'user', description: 'Who', type: 'user', required: true, choices: null }], whitelistRoles: ['owner'], blacklistRoles: null, ephemeral: true };

test("an originChats server's slash commands are Ember's / menu: the list, its bots, and what a call sends", () => {
  const v = commandsView([QUOTE, MUTE, { ...QUOTE, description: 'newer' }], { roles: ['user'], botOf: n => (n === 'mist' ? { id: 'oc:abc', username: 'mist', online: false } : null) });
  assert.deepEqual(v.commands.map(c => [c.name, c.description, c.bot]), [['quote', 'newer', 'oc:abc']]); // (mute needs the owner role; the later /quote wins)
  assert.deepEqual(v.commands[0].options.map(o => [o.name, o.type, o.required]), [['user', 6, true], ['n', 4, false], ['style', 3, false], ['loud', 5, false]]);
  assert.deepEqual(v.commands[0].options[2].choices, [{ name: 'dark', value: 'dark' }, { name: 'light', value: 'light' }]);
  assert.deepEqual(v.bots, [{ id: 'oc:abc', username: 'mist', online: false, bot: true }]);
  const own = commandsView([MUTE], { roles: ['owner'] });
  assert.equal(own.bots[0].builtin, true); assert.equal(own.bots[0].username, 'originChats');
  const call = callFor([QUOTE], v.commands[0].id, { user: 'v:7', n: '3', style: 'dark', loud: 'true', extra: 'x' }, { nameOf: id => (id === 'v:7' ? 'fox~nookara.cc' : null) });
  assert.deepEqual(call, { command: 'quote', username: 'mist', args: { user: 'fox~nookara.cc', n: 3, style: 'dark', loud: true } });
  assert.equal(callFor([QUOTE], 'oc:nope', {}), null);
  assert.deepEqual(removeFrom(dedupe([QUOTE, MUTE]), [{ name: 'quote', registeredBy: 'someone-else' }, 'mute']).map(c => c.name), ['quote']);
  assert.deepEqual(removeFrom([QUOTE, MUTE], [{ name: 'quote', registeredBy: 'mist' }]).map(c => c.name), ['mute']);
  assert.equal(interactionIn({ command: 'quote', username: 'fox', user_id: '7~nookara.cc' }, (id, n) => ({ id, username: n })).user.username, 'fox');
  assert.equal(interactionIn(null, () => ({})), undefined);
});

test('slash commands on a connection: listed at sign-in, kept up to date, run as a slash_call, and the answer says who ran it', async () => {
  const r = rig({ hs: hello({ capabilities: [...FEDERATION_COMMANDS, 'slash_list', 'slash_call'] }), slash: [QUOTE] }); r.go(); await r.c.whenReady();
  const view = await (await r.c.request(`/chat/servers/${r.c.sid}/commands`)).json();
  assert.deepEqual(view.commands.map(c => c.name), ['quote']); assert.equal(view.bots[0].id, r.c.view(MIST).id);
  // a new command: Ember is told to load the list again
  r.say({ cmd: 'slash_add', command: { ...QUOTE, name: 'hug' } }); await tick();
  assert.ok(r.frames.some(f => f.type === 'chat_commands_update' && f.server === r.c.sid));
  assert.deepEqual((await (await r.c.request(`/chat/servers/${r.c.sid}/commands`)).json()).commands.map(c => c.name), ['quote', 'hug']);
  r.say({ cmd: 'slash_remove', commands: ['hug'] }); await tick();
  assert.deepEqual((await (await r.c.request(`/chat/servers/${r.c.sid}/commands`)).json()).commands.map(c => c.name), ['quote']);
  // running it: a slash_call in that channel, and the bot's answer (my listener on it) shows with "fox used /quote"
  const general = r.c.channels.find(c => c.channel === 'general').cid;
  const run = r.c.request(`/chat/servers/${r.c.sid}/interactions`, { method: 'POST', body: JSON.stringify({ type: 2, channel: general, command: view.commands[0].id, values: { user: r.c.view(MIST).id } }) });
  await tick();
  const call = r.sent.find(x => x.cmd === 'slash_call');
  assert.deepEqual({ ...call, listener: undefined }, { cmd: 'slash_call', channel: 'general', command: 'quote', username: 'mist', args: { user: 'mist' }, listener: undefined });
  r.say({ cmd: 'message_new', channel: 'general', listener: call.listener, message: { id: 'u-q', author_id: 'abc', user: 'mist', content: 'a quote', timestamp: 1796400005, interaction: { command: 'quote', username: ME.username, user_id: ME.id } } });
  assert.equal((await run).status, 200);
  const shown = r.frames.find(f => f.type === 'chat_message' && f.message.body === 'a quote').message;
  assert.deepEqual([shown.interaction.name, shown.interaction.user.username, shown.interaction.user.id], ['quote', 'fox', 'v:7']);
  // a private answer is marked so, and Dismiss is fine
  r.say({ cmd: 'message_new', channel: 'general', message: { id: 'u-e', author_id: 'abc', user: 'mist', content: 'just you', ephemeral: true, timestamp: 1796400006, interaction: { command: 'quote', username: ME.username, user_id: ME.id } } }); await tick();
  const eph = r.frames.find(f => f.type === 'chat_message' && f.message.body === 'just you').message;
  assert.equal(eph.ephemeral, true); assert.ok(eph.interaction_id);
  assert.equal((await r.c.request(`/chat/servers/${r.c.sid}/interactions/messages/${eph.id}`, { method: 'DELETE' })).status, 200);
  // its refusal is shown as it says it; a command it doesn't have never goes out
  const bad = r.c.request(`/chat/servers/${r.c.sid}/interactions`, { method: 'POST', body: JSON.stringify({ type: 2, channel: general, command: view.commands[0].id, values: {} }) });
  await tick();
  const call2 = r.sent.filter(x => x.cmd === 'slash_call')[1];
  r.say({ cmd: 'error', listener: call2.listener, val: 'Missing required argument: user' });
  assert.equal((await (await bad).json()).error, 'oc:Missing required argument: user');
  assert.equal((await r.c.request(`/chat/servers/${r.c.sid}/interactions`, { method: 'POST', body: JSON.stringify({ type: 2, channel: general, command: 'oc:gone', values: {} }) })).status, 404);
  assert.deepEqual(await (await r.c.request(`/chat/servers/${r.c.sid}/interactions`, { method: 'POST', body: JSON.stringify({ type: 4, channel: general, command: view.commands[0].id }) })).json(), { choices: [] });
});

test("a bot that never answers a command says so, instead of the command just vanishing", async () => {
  const r = rig({ hs: hello({ capabilities: [...FEDERATION_COMMANDS, 'slash_list', 'slash_call'] }), slash: [{ ...QUOTE, name: 'balance', options: [], registeredBy: 'roturBOT' }, MUTE], slashWait: 60 }); r.go(); await r.c.whenReady();
  const view = await (await r.c.request(`/chat/servers/${r.c.sid}/commands`)).json(), general = r.c.channels.find(c => c.channel === 'general').cid;
  const run = r.c.request(`/chat/servers/${r.c.sid}/interactions`, { method: 'POST', body: JSON.stringify({ type: 2, channel: general, command: view.commands[0].id, values: {} }) });
  await tick();
  const call = r.sent.find(x => x.cmd === 'slash_call');
  r.say({ cmd: 'slash_call', listener: call.listener, id: 'x1', val: true }); // (the server sent it on to the bot, which then says nothing)
  const res = await run;
  assert.equal(res.status, 504);
  assert.match((await res.json()).error, /^oc:roturBOT didn't answer \/balance\. Some bots only answer Rotur accounts/);
  // a bot that answers with a plain message counts as an answer
  const run2 = r.c.request(`/chat/servers/${r.c.sid}/interactions`, { method: 'POST', body: JSON.stringify({ type: 2, channel: general, command: view.commands[0].id, values: {} }) });
  await tick();
  const call2 = r.sent.filter(x => x.cmd === 'slash_call')[1];
  r.say({ cmd: 'slash_call', listener: call2.listener, id: 'x2', val: true });
  r.say({ cmd: 'message_new', channel: 'general', message: { id: 'u-b', user: 'roturBOT', author_id: 'rb', content: 'you have 5 credits', timestamp: 1796400009 } });
  assert.equal((await run2).status, 200);
});
