import test from 'node:test';
import assert from 'node:assert/strict';
import { subscriptions, retryDelay, REFUSED } from '../src/chat/voiceSubs.js';

const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
function setup(apply) {
  const timers = [], errors = [], calls = [];
  const s = subscriptions({
    sigOf: l => l.join('|'), apply: l => { calls.push([...l]); return apply(calls.length, l); }, onError: e => errors.push(e.message),
    setTimer: (f, ms) => { const t = { f, ms }; timers.push(t); return t; }, clearTimer: t => timers.splice(timers.indexOf(t), 1),
  });
  return { s, timers, errors, calls, fire: async () => { timers.shift().f(); await tick(); } };
}

test('somebody who just joined and sent nothing yet is asked for again until they are heard', async () => {
  const t = setup(n => { if (n < 8) throw new Error(REFUSED); return false; });
  await t.s.queue(['friend']);
  for (let i = 0; i < 7; i++) { assert.equal(t.timers.length, 1); assert.equal(t.timers[0].ms, retryDelay(i)); await t.fire(); }
  assert.equal(t.calls.length, 8);
  assert.equal(t.timers.length, 0);
  assert.deepEqual(t.errors, [], 'the call is not torn down for it');
  await t.s.queue(['friend']);
  assert.equal(t.calls.length, 8, 'nothing changed: nothing to ask');
});

test('only some refused: asked again too', async () => {
  const t = setup(n => n === 1);
  await t.s.queue(['a', 'b']);
  await t.fire();
  assert.equal(t.calls.length, 2);
  assert.equal(t.timers.length, 0);
});

test('leaving and coming back during a subscribe is a new connection to subscribe to', async () => {
  let free; const t = setup(n => (n === 2 ? new Promise(r => { free = () => r(false); }) : false));
  await t.s.queue(['friend']);
  t.s.queue(['friend', 'other']); await tick();
  t.s.queue(['other']); t.s.queue(['friend', 'other']);
  free(); await tick();
  assert.deepEqual(t.calls.at(-1), ['friend', 'other']);
  assert.equal(t.calls.length, 3);
});

test('other errors go to onError, leaving the call stops retries', async () => {
  const t = setup(n => { throw new Error(n === 1 ? 'voice_upstream' : REFUSED); });
  await t.s.queue(['a']);
  assert.deepEqual(t.errors, ['voice_upstream']);
  await t.s.queue(['a']);
  assert.equal(t.timers.length, 1);
  t.s.reset();
  assert.equal(t.timers.length, 0);
  await t.s.queue([]);
  assert.equal(t.calls.length, 2, 'an empty call has nothing to ask');
});
