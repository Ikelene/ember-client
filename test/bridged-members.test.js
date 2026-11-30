import test from 'node:test';
import assert from 'node:assert/strict';
import * as BM from '../src/chat/bridgedMembers.js';

const ns = x => `https://hs.example|${x}`;
const answer = {
  server: 's1',
  bridges: [
    { platform: 'discord', platform_name: 'Discord', guild_name: 'Den', channels: ['c1'], presence: true, big: false, count: 3, members: [
      { id: 'discord:2', name: 'bea', status: 'offline' },
      { id: 'discord:1', name: 'Zed', status: 'dnd', custom_status: 'busy', activity: { type: 'playing', name: 'Minecraft' } },
      { id: 'discord:3', name: 'amy', status: 'online' },
    ] },
    { platform: 'matrix', platform_name: 'Matrix', guild_name: 'Matrix rooms', channels: ['c2'], presence: true, members: [{ id: 'matrix:@a:x', name: 'A', status: null, username: '@a:x', platform: 'matrix' }] },
    { platform: 'irc', members: [{ id: 'irc:1' }] }, // not a platform Ember knows: dropped
    { platform: 'fluxer', unavailable: 'members_off', channels: [], members: [] },
  ],
};

test('bridges: cleaned, channel ids namespaced, unknown platforms dropped', () => {
  const b = BM.cleanBridges(answer, ns);
  assert.deepEqual(b.map(x => x.platform), ['discord', 'matrix', 'fluxer']);
  assert.deepEqual(b[0].channels, ['https://hs.example|c1']);
  assert.equal(b[0].guild, 'Den');
  assert.equal(b[2].unavailable, 'members_off');
  assert.deepEqual(BM.cleanBridges(null), []);
});

test('sections: only with people, only in the linked channels, sorted by status then name', () => {
  const b = BM.cleanBridges(answer);
  assert.deepEqual(BM.sectionsFor(b, null).map(x => x.platform), ['discord', 'matrix']);
  assert.deepEqual(BM.sectionsFor(b, 'c1').map(x => x.platform), ['discord']);
  assert.deepEqual(BM.sectionsFor(b, 'c9').map(x => x.platform), []);
  assert.deepEqual(BM.sectionsFor(b, 'c1')[0].members.map(p => p.name), ['amy', 'Zed', 'bea']);
  assert.equal(BM.onlineCount(b[0]), 2);
});

test('live frames: changed people replaced, new ones added, gone ones removed, other platforms untouched', () => {
  const b = BM.cleanBridges(answer);
  const next = BM.applyFrame(b, { platform: 'discord', members: [{ id: 'discord:2', name: 'bea', status: 'idle' }, { id: 'discord:9', name: 'new', status: 'online' }], gone: ['discord:3'] });
  const d = next.find(x => x.platform === 'discord');
  assert.deepEqual(d.members.map(p => p.id).sort(), ['discord:1', 'discord:2', 'discord:9']);
  assert.equal(d.members.find(p => p.id === 'discord:2').status, 'idle');
  assert.equal(next.find(x => x.platform === 'matrix'), b.find(x => x.platform === 'matrix'));
  assert.equal(BM.applyFrame(undefined, { platform: 'discord' }), undefined);
});

test('subtitle, dot and handle', () => {
  assert.equal(BM.bridgedSubtitle({ custom_status: 'busy', activity: { type: 'playing', name: 'X' } }), 'busy');
  assert.equal(BM.bridgedSubtitle({ activity: { type: 'listening', name: 'Spotify' } }), 'Listening to Spotify');
  assert.equal(BM.bridgedSubtitle({}), '');
  assert.equal(BM.dotOf({ status: 'dnd' }), 'dnd');
  assert.equal(BM.dotOf({ status: null }), undefined);
  assert.equal(BM.handleOf({ platform: 'discord', username: 'zed' }), '@zed');
  assert.equal(BM.handleOf({ platform: 'matrix', username: '@a:x' }), '@a:x');
});

test('a bridge splits into online, no-status and offline groups (status hidden: one group)', () => {
  const [d, m] = BM.sectionsFor(BM.cleanBridges(answer), null);
  assert.deepEqual(BM.splitBridge(d).map(g => [g.label, g.members.map(p => p.name)]), [['Den · Online', ['amy', 'Zed']], ['Den · Offline', ['bea']]]);
  assert.equal(BM.splitBridge(d).at(-1).offline, true);
  assert.deepEqual(BM.splitBridge(m).map(g => g.label), ['Matrix rooms']);
  assert.deepEqual(BM.splitBridge({ ...d, presence: false }).map(g => [g.label, g.members.length]), [['Den', 3]]);
});
