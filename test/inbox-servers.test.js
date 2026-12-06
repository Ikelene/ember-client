import test from 'node:test';
import assert from 'node:assert/strict';
import { notifyingServers, serverMessages } from '../src/chat/inboxServers.js';

const levels = { loud: { level: 'all' }, quiet: { level: 'mentions' }, off: { level: 'none' }, hush: { muted: true, level: 'all' }, mutedsrv: { muted: true } };
const notify = (cid, sid) => ({ muted: false, level: 'mentions', ...(levels[sid] || {}), ...(levels[cid] || {}) });

test('only servers where something notified me', () => {
  const list = notifyingServers({
    servers: [{ sid: 'a', name: 'A' }, { sid: 'b', name: 'B', unread: true, unread_channels: ['quiet'] }, { sid: 'c', name: 'C', unread: true, mentions: 1, unread_channels: ['loud', 'hush'] }, { sid: 'mutedsrv', name: 'M', mentions: 4 }, { sid: 'd', name: 'D' }],
    detail: { a: { channels: [
      { cid: 'quiet', name: 'general', unread: true, unread_count: 9, mentions: 1, last_read_id: '10' },
      { cid: 'loud', name: 'news', unread: true, unread_count: 2, last_read_id: '20' },
      { cid: 'off', name: 'spam', unread: true, unread_count: 3, mentions: 2 },
      { cid: 'hush', name: 'hush', unread: true, unread_count: 3, mentions: 2 }] }, d: { channels: [{ cid: 'quiet', name: 'x', unread: true, unread_count: 5 }] } },
    mentions: { quiet: 0 }, unreadN: { loud: { sid: 'a', n: 1 } }, srvMentions: { c: 1 },
  }, notify);
  assert.deepEqual(list.map(s => [s.sid, s.pings, s.all]), [['a', 1, [{ cid: 'loud', n: 3 }]], ['c', 2, [{ cid: 'loud', n: 1 }]]]);
});

test('the messages under a server: new ones only, mentions first, each once', () => {
  const srv = { sid: 'a', pings: 2, all: [{ cid: 'loud', n: 2 }], read: { quiet: '10', loud: '20' } };
  const m = (id, channel, x = {}) => ({ id: String(id), channel, author: { username: 'bea' }, ...x });
  const rows = serverMessages(srv, {
    pinged: [m(30, 'loud'), m(15, 'quiet'), m(14, 'off'), m(9, 'quiet')],
    byChannel: { loud: [m(19, 'loud'), m(21, 'loud'), m(30, 'loud'), m(31, 'loud', { author: { username: 'me' } })] },
  }, notify, x => x.author.username === 'me');
  assert.deepEqual(rows.map(r => [r.id, !!r.ping]), [['30', true], ['15', true], ['21', false]]);
});

test('a ping found twice (search, live, its channel) shows once, and the newest ones win', () => {
  const srv = { sid: 'a', pings: 2, all: [], read: { quiet: '10' } };
  const m = (id, channel) => ({ id: String(id), channel, author: { username: 'bea' } });
  const rows = serverMessages(srv, { pinged: [m(12, 'quiet'), m(15, 'quiet'), m(12, 'quiet'), m(18, 'quiet'), m(15, 'quiet')] }, notify);
  assert.deepEqual(rows.map(r => r.id), ['18', '15']);
});

test('a server says which channels its mentions are in', () => {
  const [a] = notifyingServers({
    servers: [{ sid: 'a', name: 'A' }],
    detail: { a: { channels: [{ cid: 'quiet', name: 'general', mentions: 1 }, { cid: 'loud', name: 'vc' }, { cid: 'hush', name: 'h', mentions: 3 }] } },
    mentions: { loud: 1 },
  }, notify);
  assert.deepEqual(a.pingChans, ['quiet', 'loud']);
  assert.equal(a.pings, 2);
});
