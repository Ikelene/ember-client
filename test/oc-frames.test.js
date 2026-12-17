// originChats' 2026-12-17 protocol (payloads in val, user references, new command names): frames.js turns it into the older
// shape client.js reads, and the client speaks the new names to a server that lists them. The old shape is in originchats.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { upgradeFrame } from '../src/chat/oc/frames.js';
import { OcClient, FRESH } from '../src/chat/oc/client.js';
import { FEDERATION_COMMANDS } from '../src/chat/oc/map.js';

const ORIGIN = 'https://oc.example.com', KEY = `originChats-${ORIGIN}-${'a'.repeat(32)}`;
const NEW = ['users_get', 'roles_get', 'assets_get', 'slashes_get', 'slash_use', 'thread_new', 'reaction_new', 'reaction_delete', 'messages_get', 'message_search', 'message_pinning', 'status_edit', 'application_new', 'unreads_get', 'threads_get'];
const hs = { server: { name: 'Cove', owner: { name: 'mist' }, url: ORIGIN }, validator_key: KEY, limits: { post_content: 2000 }, access_control: { mode: 'open' }, capabilities: [...FEDERATION_COMMANDS, ...NEW], version: '1' };
const ME = { id: '7~nookara.cc', username: 'fox~nookara.cc', roles: ['user'], status: { status: 'online' } };
const MIST = { id: 'abc', username: 'mist', roles: ['owner'], status: { status: 'online', text: '' } };
const CHANNELS = [{ name: 'general', type: 'text', permissions: { view: ['user'], send: ['user'], pin: ['user'] } }];
const raw = (i, over = {}) => ({ id: `u${i}`, author_id: 'abc', user: 'mist', content: `n${i}`, timestamp: 1796400000 + i, ...over });

// a server that answers the way originChats does since 2026-12-17
function rig() {
  const sent = [], frames = [];
  let sock = null;
  class WS {
    constructor() { this.readyState = 1; sock = this; queueMicrotask(() => this.say({ cmd: 'handshake', val: hs })); }
    say(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
    close() { this.readyState = 3; }
    send(t) {
      const m = JSON.parse(t); sent.push(m);
      const back = {
        auth: () => [{ cmd: 'auth_success', val: true }, { cmd: 'ready', val: { user: ME, channels: CHANNELS, unreads: {}, session_token: 's1' } }],
        users_get: () => ({ cmd: 'users_get', val: [ME, MIST] }),
        roles_get: () => ({ cmd: 'roles_get', val: { payee: '', roles: { owner: { id: 'r1', name: 'owner', color: '#ff0000', position: 0, permissions: ['owner'] }, user: { id: 'r2', name: 'user', position: 1, permissions: [] } } } }),
        assets_get: () => ({ cmd: 'assets_get', val: m.type === 'emoji' ? { type: 'emoji', emojis: { 4: { name: 'party', fileName: '4.gif' } } } : { type: 'sticker', stickers: { 2: { name: 'cat', fileName: '2.png' } } } }),
        slashes_get: () => ({ cmd: 'slashes_get', val: [{ name: 'nick', description: 'Set your nickname', options: [], registeredBy: 'originChats' }] }),
        unreads_get: () => ({ cmd: 'unreads_get', val: { general: { last_viewed: null, unread_count: 2, ping_count: 1 } } }),
        status_edit: () => ({ cmd: 'status_edit', val: { status: m.status, text: m.text } }),
        message_new: () => ({ cmd: 'message_new', channel: m.channel, val: { id: 'u-mine', author_id: ME.id, user: ME.username, content: m.content, timestamp: 1796400100 } }),
        messages_get: () => (m.around ? { cmd: 'messages_get', channel: m.channel, val: { messages: [4, 5, 6].map(i => raw(i)), range: { start: 0, end: 3, limit: 3 }, at_start: true, at_end: false } }
          : m.pinned ? { cmd: 'messages_get', channel: m.channel, val: [raw(5, { pinned: true })] }
            : m.ids ? { cmd: 'messages_get', channel: m.channel, val: m.ids.map(id => raw(Number(id.slice(1)))) }
              : m.query || m.filters ? { cmd: 'messages_get', channel: m.channel, val: { query: m.query, results: [raw(3)], total: 1, offset: 0, limit: 25, has_more: false } }
                : { cmd: 'messages_get', channel: m.channel, val: { messages: [1, 2].map(i => raw(i)), range: { start: 0, end: 2, limit: 50 }, at_start: true, at_end: true } }),
        reaction_new: () => ({ cmd: 'reaction_new', channel: m.channel, val: { id: m.id, emoji: m.emoji, user: { id: ME.id, username: ME.username }, total: 1 } }),
        message_edit: () => ('pinned' in m ? { cmd: 'message_edit', channel: m.channel, val: { id: m.id, pinned: m.pinned } } : { cmd: 'message_edit', channel: m.channel, val: { ...raw(5), content: m.content, edited: true } }),
      }[m.cmd];
      if (back) queueMicrotask(() => { for (const f of [].concat(back())) this.say({ ...f, listener: m.listener }); });
    }
  }
  const c = new OcClient(ORIGIN, { WebSocket: WS, validator: async () => 'v', onSession: () => {} });
  const go = () => { const s = c.socket(); s.onopen = () => s.send(JSON.stringify({ type: 'auth', session: FRESH })); s.onmessage = e => frames.push(JSON.parse(e.data)); return s; };
  return { c, go, sent, frames, say: m => sock.say(m) };
}
const tick = () => new Promise(r => setTimeout(r, 10));
const json = async p => (await p).json();

test('frames of the new shape come out in the old one, and old ones go through untouched', () => {
  const old = { cmd: 'message_new', channel: 'general', message: raw(1) };
  assert.equal(upgradeFrame(old), old);
  assert.deepEqual(upgradeFrame({ cmd: 'message_delete', channel: 'general', val: 'u1' }).id, 'u1');
  assert.deepEqual(upgradeFrame({ cmd: 'message_edit', channel: 'general', val: { id: 'u1', pinned: true } }), { cmd: 'message_pin', channel: 'general', val: { id: 'u1', pinned: true }, id: 'u1', pinned: true });
  const r = upgradeFrame({ cmd: 'reaction_delete', channel: 'general', val: { id: 'u1', emoji: 'x', user: { id: 'abc', username: 'mist' }, total: 0 } });
  assert.equal(r.cmd, 'reaction_remove'); assert.equal(r.from, 'mist'); assert.equal(r.id, 'u1');
  assert.equal(upgradeFrame({ cmd: 'message_react_add', val: { id: 'u1', emoji: 'x', user: { id: 'abc', username: 'mist' } } }).cmd, 'reaction_add');
  assert.equal(upgradeFrame({ cmd: 'typing', channel: 'general', val: { user: { id: 'abc', username: 'mist' }, duration: 5000 } }).user, 'mist');
  assert.equal(upgradeFrame({ cmd: 'unreads_update', channel: 'general', val: 1796400000 }).last_viewed, 1796400000);
  assert.equal(upgradeFrame({ cmd: 'user_leave', val: { id: 'abc', username: 'mist' } }).username, 'mist');
  assert.equal(upgradeFrame({ cmd: 'user_kick', val: { user: { id: 'abc', username: 'mist' }, kicked: true } }).username, 'mist');
  const st = upgradeFrame({ cmd: 'status_get', val: { user: { id: 'abc', username: 'mist' }, status: { status: 'idle', text: 'brb' } } });
  assert.equal(st.username, 'mist'); assert.equal(st.status.status, 'idle');
  assert.equal(upgradeFrame({ cmd: 'nickname_remove', val: { id: 'abc', username: 'mist' } }).username, 'mist');
  const up = upgradeFrame({ cmd: 'user_update', val: { user: { id: 'abc', username: 'mist' }, roles: ['admin', 'user'], color: '#00ff00' } });
  assert.deepEqual([up.username, up.roles, up.color, 'nickname' in up], ['mist', ['admin', 'user'], '#00ff00', false]);
  const au = upgradeFrame({ cmd: 'auth_error', val: { message: 'Kicked: spam', reason: 'kicked' } });
  assert.equal(au.reason, 'kicked'); assert.equal(au.val, 'Kicked: spam');
  assert.equal(upgradeFrame({ cmd: 'auth_error', val: 'Wrong password' }).val, 'Wrong password');
  const rl = upgradeFrame({ cmd: 'rate_limit', val: { reason: 'Slow down', length: 4000 } });
  assert.equal(rl.reason, 'Slow down'); assert.equal(rl.length, 4000);
  assert.deepEqual(upgradeFrame({ cmd: 'server_update', val: { name: 'New name', icon: '' } }).name, 'New name');
  const th = upgradeFrame({ cmd: 'threads_get', channel: 'help', val: { threads: [{ id: 't1' }], has_more: true, next_cursor: 'c2' } });
  assert.deepEqual([th.val, th.has_more, th.next_cursor], [[{ id: 't1' }], true, 'c2']);
  assert.equal(upgradeFrame({ cmd: 'thread_edit', channel: 'help', thread_id: 't1', val: true }).cmd, 'thread_update');
  assert.equal(upgradeFrame({ cmd: 'thread_new', channel: 'help', val: { id: 't9', name: 'x' } }).thread.id, 't9');
  assert.deepEqual(upgradeFrame({ cmd: 'slash_add', val: [{ name: 'x' }] }).commands, [{ name: 'x' }]);
  // (a frame from before the change that happened to carry val keeps it)
  assert.deepEqual(upgradeFrame({ cmd: 'channels_get', val: CHANNELS }).val, CHANNELS);
});

test('a server on the new protocol: sign-in, members, roles, emojis, commands, unreads', async () => {
  const r = rig(); r.go(); await r.c.whenReady();
  const names = r.sent.map(m => m.cmd);
  for (const n of ['users_get', 'roles_get', 'assets_get', 'slashes_get']) assert.ok(names.includes(n), n);
  for (const n of ['users_list', 'roles_list', 'emoji_list', 'sticker_list', 'slash_list']) assert.ok(!names.includes(n), n);
  assert.deepEqual(r.sent.filter(m => m.cmd === 'assets_get').map(m => m.type).sort(), ['emoji', 'sticker']);
  assert.equal(r.c.users.size, 2); assert.equal(r.c.roles.length, 2);
  assert.equal(r.c.emojis.length, 1); assert.equal(r.c.emojis[0].animated, true); assert.equal(r.c.stickers[0].name, 'cat');
  assert.equal(r.c.slash.length, 1);
  const d = await json(r.c.request(`/chat/servers/${r.c.sid}`));
  assert.equal(d.channels[0].unread_count, 2); assert.equal(d.channels[0].mentions, 1);
  assert.ok(r.frames.some(f => f.type === 'auth_success'));
});

test('messages on the new protocol: history, sending, live ones, edits, deletes, reactions, typing, pins, search, jumping', async () => {
  const r = rig(); r.go(); await r.c.whenReady();
  const cid = (await json(r.c.request(`/chat/servers/${r.c.sid}`))).channels[0].cid;
  const page = await json(r.c.request(`/chat/channels/${cid}/messages?limit=50`));
  assert.deepEqual(page.messages.map(m => m.body), ['n1', 'n2']); assert.equal(page.has_more, false);
  const { message } = await json(r.c.request(`/chat/channels/${cid}/messages`, { method: 'POST', body: JSON.stringify({ message: 'yo' }) }));
  assert.equal(message.body, 'yo'); assert.equal(message.author.id, 'v:7');

  r.say({ cmd: 'message_new', channel: 'general', val: raw(5) });
  const live = r.frames.filter(f => f.type === 'chat_message').at(-1).message;
  assert.equal(live.body, 'n5'); assert.equal(live.author.id, 'abc@rotur.dev');
  r.say({ cmd: 'message_edit', channel: 'general', val: { ...raw(5), content: 'changed', edited: true } });
  assert.equal(r.frames.filter(f => f.type === 'chat_message_update').at(-1).message.body, 'changed');
  r.say({ cmd: 'reaction_new', channel: 'general', val: { id: 'u5', emoji: '👍', user: { id: 'abc', username: 'mist' }, total: 1 } });
  assert.deepEqual(r.frames.filter(f => f.type === 'chat_reactions').at(-1).reactions.map(x => [x.emoji, x.count]), [['👍', 1]]);
  r.say({ cmd: 'reaction_delete', channel: 'general', val: { id: 'u5', emoji: '👍', user: { id: 'abc', username: 'mist' }, total: 0 } });
  assert.deepEqual(r.frames.filter(f => f.type === 'chat_reactions').at(-1).reactions, []);
  r.say({ cmd: 'typing', channel: 'general', val: { user: { id: 'abc', username: 'mist' }, duration: 3000 } });
  assert.equal(r.frames.filter(f => f.type === 'chat_typing').at(-1).user_id, 'abc@rotur.dev');
  r.say({ cmd: 'message_edit', channel: 'general', val: { id: 'u5', pinned: true } });
  assert.ok(r.frames.some(f => f.type === 'chat_pins_update'));
  assert.equal(r.frames.filter(f => f.type === 'chat_message_update').at(-1).message.pinned, true);

  // reacting / pinning myself: the new names
  await json(r.c.request(`/chat/messages/${live.id}/reactions/${encodeURIComponent('🦊')}`, { method: 'PUT' }));
  assert.equal(r.sent.at(-1).cmd, 'reaction_new');
  await json(r.c.request(`/chat/messages/${live.id}/pin`, { method: 'PUT' }));
  assert.deepEqual([r.sent.at(-1).cmd, r.sent.at(-1).pinned], ['message_edit', true]);

  const pins = await json(r.c.request(`/chat/channels/${cid}/pins`));
  assert.deepEqual(pins.messages.map(m => [m.body, m.pinned]), [['n5', true]]); assert.equal(r.sent.at(-1).pinned, true);
  const found = await json(r.c.request(`/chat/channels/${cid}/search?q=${encodeURIComponent('n3')}`));
  assert.deepEqual(found.messages.map(m => m.body), ['n3']); assert.equal(r.sent.at(-1).cmd, 'messages_get'); assert.equal(r.sent.at(-1).query, 'n3');
  const around = await json(r.c.request(`/chat/channels/${cid}/messages?around=${live.id}&limit=10`));
  assert.deepEqual(around.messages.map(m => m.body), ['n4', 'n5', 'n6']); assert.equal(around.has_more, false);

  const gone = r.frames.length;
  r.say({ cmd: 'message_delete', channel: 'general', val: 'u5' });
  assert.equal(r.frames.slice(gone).find(f => f.type === 'chat_message_delete').id, live.id);
  await tick();
});

test('people on the new protocol: joining, presence, statuses, nicknames, roles, leaving', async () => {
  const r = rig(); r.go(); await r.c.whenReady();
  r.say({ cmd: 'user_join', val: { id: 'z9', username: 'zed', roles: ['user'], status: { status: 'online' } } });
  assert.equal(r.frames.filter(f => f.type === 'chat_member_update').at(-1).change, 'joined');
  r.say({ cmd: 'status_get', val: { user: { id: 'z9', username: 'zed' }, status: { status: 'dnd', text: 'busy' } } });
  assert.equal(r.c.named('zed').status.status, 'dnd');
  r.say({ cmd: 'nickname_update', val: { user: { id: 'z9', username: 'zed' }, nickname: 'Zeddy' } });
  assert.equal(r.c.named('zed').nickname, 'Zeddy');
  r.say({ cmd: 'nickname_remove', val: { id: 'z9', username: 'zed' } });
  assert.equal(r.c.named('zed').nickname, undefined);
  r.say({ cmd: 'user_update', val: { user: { id: 'z9', username: 'zed' }, roles: ['owner', 'user'], color: '#ff0000' } });
  assert.deepEqual(r.c.named('zed').roles, ['owner', 'user']);
  r.say({ cmd: 'user_leave', val: { id: 'z9', username: 'zed' } });
  assert.equal(r.frames.filter(f => f.type === 'chat_member_update').at(-1).change, 'left');
  assert.equal(r.c.named('zed'), null);
});

test('my status goes out as status_edit there', async () => {
  const r = rig(); r.go(); await r.c.whenReady();
  r.c.setStatus({ status: 'idle', text: 'brb' });
  await new Promise(res => setTimeout(res, 450));
  const s = r.sent.filter(m => m.cmd === 'status_edit').at(-1);
  assert.deepEqual([s.status, s.text], ['idle', 'brb']);
  await tick();
  assert.equal(r.c.me.status.status, 'idle');
});
