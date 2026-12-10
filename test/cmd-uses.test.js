import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { noteCommandUse, frequentEntries } = await import('../src/chat/cmdUses.js');

const E = ['a', 'b', 'c', 'd'].map(key => ({ key }));

test('frequently used: most used first, per server, only entries that still exist', () => {
  noteCommandUse('s1', 'b'); noteCommandUse('s1', 'b'); noteCommandUse('s1', 'c'); noteCommandUse('s1', 'gone');
  noteCommandUse('s2', 'a');
  assert.deepEqual(frequentEntries('s1', E).map(e => e.key), ['b', 'c']);
  assert.deepEqual(frequentEntries('s2', E).map(e => e.key), ['a']);
  assert.deepEqual(frequentEntries('s3', E), []);
  assert.deepEqual(frequentEntries(null, E), []);
});

test('frequently used: capped at n', () => {
  for (const k of ['a', 'b', 'c', 'd']) noteCommandUse('s4', k);
  assert.equal(frequentEntries('s4', E, 2).length, 2);
});
