import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdown, holdFor, release, slowLabel, subscribeSlowmode, waitLeft } from '../src/chat/slowmode.js';

test('a wait counts down and can be given back', () => {
  let told = 0;
  const off = subscribeSlowmode(() => told++);
  holdFor('a', 30000, 1000);
  assert.equal(waitLeft('a', 11000), 20000);
  assert.equal(waitLeft('a', 40000), 0);
  assert.equal(waitLeft('other', 1000), 0);
  release('a');
  assert.equal(waitLeft('a', 2000), 0);
  off();
  assert.equal(told, 2);
});

test('labels and clocks', () => {
  assert.deepEqual([5, 60, 120, 90, 3600, 7200].map(slowLabel), ['5 seconds', '1 minute', '2 minutes', '90 seconds', '1 hour', '2 hours']);
  assert.deepEqual([900, 61000, 3600000].map(countdown), ['0:01', '1:01', '1:00:00']);
});
