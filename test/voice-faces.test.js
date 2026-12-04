import test from 'node:test';
import assert from 'node:assert/strict';
import { voicePfp } from '../src/chat/voiceFaces.js';

const faceOf = (u, s) => ({ ...u, pfp: s.nookaraFaces?.[u.id]?.pfp || u.pfp });
const s = {
  me: { username: 'nat', pfp: 'me.png' },
  people: { jarvis: { username: 'jarvis', pfp: 'someone-else.png' }, ann: { username: 'ann', pfp: 'ann.png' } },
  nookaraFaces: { 'v:2': { pfp: 'live.png' } },
  members: {
    ember: [{ id: 'b:1', kind: 'bot', username: 'jarvis', pfp: 'bot.png', inst: 'x' }, { id: 'v:2', username: 'ann', pfp: 'old.png', inst: 'x' }, { id: 'b:3', kind: 'bot', username: 'plain', pfp: null, inst: 'x' }],
    nookara: [{ id: 9, username: 'helper', pfp: 'helper.png' }],
  },
};

test('a bot in voice on an Ember server has its own picture, not that of a Nookara account with its name', () => {
  assert.equal(voicePfp(s, 'ember', 'jarvis', faceOf), 'bot.png');
  assert.equal(voicePfp({ ...s, people: {} }, 'ember', 'jarvis', faceOf), 'bot.png');
  assert.equal(voicePfp(s, 'ember', 'plain', faceOf), null);
});
test('Nookara people keep their live picture there', () => assert.equal(voicePfp(s, 'ember', 'ann', faceOf), 'live.png'));
test('no member list yet, Nookara servers and DM calls work as before', () => {
  assert.equal(voicePfp(s, 'other', 'ann', faceOf), 'ann.png');
  assert.equal(voicePfp(s, null, 'nat', faceOf), 'me.png');
  assert.equal(voicePfp(s, 'nookara', 'helper', faceOf), 'helper.png');
  assert.equal(voicePfp(s, null, 'nobody', faceOf), null);
});
