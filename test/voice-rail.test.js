import test from 'node:test';
import assert from 'node:assert/strict';
import { voiceFromList, voiceOwners, serverVoiceUsers } from '../src/chat/voiceRail.js';

test('the server list fills in who is in voice, and drops channels it no longer names', () => {
  let s = voiceFromList({ voiceStates: {}, voiceSrv: {} }, [{ sid: 'a', voice: { c1: [{ username: 'x' }], c2: [] } }, { sid: 'b' }]);
  assert.equal(serverVoiceUsers(s.voiceStates, s.voiceSrv, 'a').length, 1);
  assert.equal(serverVoiceUsers(s.voiceStates, s.voiceSrv, 'b').length, 0);
  s = voiceFromList(s, [{ sid: 'a', voice: { c2: [{ username: 'y' }] } }]);
  assert.deepEqual(serverVoiceUsers(s.voiceStates, s.voiceSrv, 'a').map(u => u.username), ['y']);
  assert.equal(s.voiceStates.c1, undefined);
});

test('channels learned later count for their server', () => {
  const voiceSrv = voiceOwners({}, 'a', ['c9']);
  assert.equal(serverVoiceUsers({ c9: [{ username: 'z' }] }, voiceSrv, 'a').length, 1);
  assert.equal(serverVoiceUsers({ c9: [{ username: 'z' }] }, voiceSrv, undefined).length, 0);
});
