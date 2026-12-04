// originChats servers behind Ember's own frames (src/chat/oc): the door, ids, messages, and which servers Discover lists
import test from 'node:test';
import assert from 'node:assert/strict';
import { OcClient, FRESH, REFUSED, readHandshake } from '../src/chat/oc/client.js';
import { keyIsFor, federates, infoFrom, layout, personOf, FEDERATION_COMMANDS } from '../src/chat/oc/map.js';
import { ocText, ocAsks, parseOcInvite, ocInviteLink } from '../src/chat/oc/text.js';
import { iconOfName, ocPlaceLink, parseOcLink } from '../src/chat/oc/links.js';
import { loadOcDirectory, filterOc, forgetOcDirectory } from '../src/chat/oc/directory.js';

const ORIGIN = 'https://oc.example.com', KEY = `originChats-${ORIGIN}-${'a'.repeat(32)}`;
const hello = (over = {}) => ({ server: { name: 'Cove', owner: { name: 'mist' }, url: ORIGIN }, validator_key: KEY, limits: { post_content: 2000 }, access_control: { mode: 'open' }, capabilities: [...FEDERATION_COMMANDS], version: '1', ...over });
const ME = { id: '7~nookara.cc', username: 'fox~nookara.cc', roles: ['user'], status: { status: 'online' } };
const MIST = { id: 'abc', username: 'mist', roles: ['owner'] };
const CHANNELS = [{ name: 'general', type: 'text', permissions: { view: ['user'], send: ['user'] } }, { name: 'lounge', type: 'voice' }, { name: 'help', type: 'forum', permissions: { view: ['user'], send: ['user'] }, threads: [{ id: 't1', name: 'First post' }] }];

// a server that answers like originChats does
function rig({ hs = hello(), auth = () => ({ cmd: 'ready', user: ME, channels: CHANNELS, unreads: {}, session_token: 's1' }) } = {}) {
  const sent = [], frames = [], asked = [], sessions = [];
  let sock = null;
  class WS {
    constructor(url) { this.url = url; this.readyState = 1; sock = this; queueMicrotask(() => this.say({ cmd: 'handshake', val: hs })); }
    say(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
    close() { this.readyState = 3; }
    send(t) {
      const m = JSON.parse(t); sent.push(m);
      const back = { auth: () => auth(m), users_list: () => ({ cmd: 'users_list', users: [ME, MIST] }), roles_list: () => ({ cmd: 'roles_list', val: {} }), emoji_list: () => ({ cmd: 'emoji_list', emojis: {} }), sticker_list: () => ({ cmd: 'sticker_list', stickers: {} }), unreads_get: () => ({ cmd: 'unreads_get', unreads: {} }), threads_get: () => ({ cmd: 'threads_get', val: [{ id: 't1', name: 'First post' }, { id: 't2', name: 'Not mine' }] }),
        message_new: () => ({ cmd: 'message_new', channel: m.channel, message: { id: 'u-mine', author_id: ME.id, user: ME.username, content: m.content, attachments: m.attachments, timestamp: 1796400001 } }) }[m.cmd];
      if (back) queueMicrotask(() => this.say({ ...back(), listener: m.listener }));
    }
  }
  const c = new OcClient(ORIGIN, { WebSocket: WS, validator: async k => { asked.push(k); return 'v'; }, onSession: t => sessions.push(t) });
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
  assert.deepEqual(d.channels.map(x => [x.category, x.name]), [['', 'general'], ['help', 'First post'], ['help', 'Not mine']]); // (no voice, a forum is a category of its posts)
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
  const E = 'e0123456789', yes = () => true, no = () => false;
  assert.deepEqual(linkOf(E, 'blob_cat', `https://nookara.cc/uploads/emojis/${E}.png`, no), { host: 'nookara.cc', id: `blob_cat-${E}` });
  assert.deepEqual(linkOf(E, 'x', `https://cdn.nookara.cc/uploads/emojis/${E}.gif`, no), { host: 'nookara.cc', id: `x-${E}` });
  assert.deepEqual(linkOf(E, 'x', `https://chat.example.org/uploads/emojis/${E}.png`, yes), { host: 'chat.example.org', id: `x-${E}` });
  assert.equal(linkOf(E, 'x', `https://chat.example.org/uploads/emojis/${E}.png`, no), null); // (that server is too old to answer)
  assert.deepEqual(linkOf('eaaaaaaaaaa', 'x', 'https://other.example.com/emojis/12', no), { host: 'other.example.com', id: '12' });
  assert.equal(linkOf(E, 'x', undefined, yes), null);
  const urls = { [E]: `https://nookara.cc/uploads/emojis/${E}.png` }, urlOf = x => urls[x];
  assert.deepEqual(emberEmoji('nookara.cc', `blob-${E}`, urlOf), { name: 'blob', eid: E });
  assert.deepEqual(emberEmoji('evil.example', `blob-${E}`, urlOf), { name: 'blob', eid: null }); // (not that emoji: another host says it)
  assert.equal(emberEmoji('nookara.cc', '12', urlOf), null);

  const r = rig(); r.go(); await r.c.whenReady();
  r.c.env.emojiUrl = urlOf; r.c.env.emojiLink = (eid, name) => linkOf(eid, name, urlOf(eid), no);
  assert.equal(r.c.out(`hi <:blob:${E}> <:gone:e9999999999>`), `hi <emoji:nookara.cc/blob-${E}> :gone:`);
  const { servers: [s] } = await (await r.c.request('/chat/servers')).json(), d = await (await r.c.request(`/chat/servers/${s.sid}`)).json();
  const m = r.c.message({ id: 'u-e', author_id: MIST.id, user: 'mist', content: `<emoji:nookara.cc/blob-${E}> <emoji:evil.example/cat-${E}>`, timestamp: 1796400001, reactions: { [`<emoji:nookara.cc/blob-${E}>`]: ['mist'] } }, d.channels[0].cid);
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
  const ch = (name, icon) => layout([{ name, type: 'text', icon }]).list[0].icon;
  assert.equal(ch('rules', 'https://a.b/i.png'), 'https://a.b/i.png'); assert.equal(ch('rules', 'javascript:1'), 'scroll-text');
  assert.equal(ch('general'), null); assert.equal(iconOfName('announcements'), 'megaphone'); assert.equal(iconOfName('bot-commands'), null);
});
