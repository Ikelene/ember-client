import test from 'node:test';
import assert from 'node:assert/strict';
import { voiceSince, fmtVoiceTime, voiceLimit } from '../src/chat/voiceRow.js';

test('a voice channel has been going since its earliest joiner', () => {
  assert.equal(voiceSince([{ since: 5000 }, { since: 2000 }, { since: 9000 }]), 2000);
  assert.equal(voiceSince([{ username: 'a' }]), null); // older servers send no `since`
  assert.equal(voiceSince([]), null);
  assert.equal(voiceSince(undefined), null);
});
test('the timer reads m:ss, then h:mm:ss', () => {
  assert.equal(fmtVoiceTime(7000), '0:07');
  assert.equal(fmtVoiceTime(750000), '12:30');
  assert.equal(fmtVoiceTime(3909000), '1:05:09');
  assert.equal(fmtVoiceTime(-5), '0:00');
});
test('user limit comes from the channel config, 0 = none', () => {
  assert.equal(voiceLimit({ config: { user_limit: 10 } }), 10);
  assert.equal(voiceLimit({ config: { user_limit: 0 } }), 0);
  assert.equal(voiceLimit({}), 0);
});
