import test from 'node:test';
import assert from 'node:assert/strict';
import { isOver, leftText, mergePoll, percents, pick } from '../src/chat/pollsCore.js';

const poll = (votes, x = {}) => ({ answers: votes.map((v, i) => ({ id: i + 1, text: 'a' + i, votes: v })), voters: votes.reduce((a, b) => a + b, 0), multiple: false, ends_at: null, closed_at: null, ...x });
test('percents add up to 100 with one answer each', () => {
  assert.deepEqual(percents(poll([1, 1, 1])), [34, 33, 33]);
  assert.deepEqual(percents(poll([0, 0])), [0, 0]);
  assert.deepEqual(percents(poll([2, 1], { multiple: true, voters: 2 })), [100, 50]);
});
test('picking: one answer moves and comes off again, several add up', () => {
  assert.deepEqual(pick(poll([0, 0], { mine: [1] }), 2), [2]);
  assert.deepEqual(pick(poll([0, 0], { mine: [1] }), 1), []);
  assert.deepEqual(pick(poll([0, 0], { mine: [2], multiple: true }), 1), [1, 2]);
});
test('my answers stay when an update is for everyone', () => {
  assert.deepEqual(mergePoll({ a: 1 }, { mine: [2] }), { a: 1, mine: [2] });
  assert.deepEqual(mergePoll({ mine: [] }, { mine: [2] }), { mine: [] });
});
test('the time left', () => {
  const at = m => leftText(poll([0, 0], { ends_at: m * 60000 }), 0);
  assert.equal(at(0.5), 'Less than a minute left'); assert.equal(at(30), '30 minutes left'); assert.equal(at(60), '1 hour left'); assert.equal(at(1440), '24 hours left'); assert.equal(at(10080), '7 days left');
  assert.equal(leftText(poll([0, 0]), 0), ''); assert.equal(isOver(poll([0, 0], { ends_at: 5 }), 5), true); assert.equal(leftText(poll([0, 0], { closed_at: 1 })), 'Ended');
});
