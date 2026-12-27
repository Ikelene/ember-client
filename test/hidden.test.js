import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenKeys, hiddenEntry, setHiddenIn, nookaraName } from '../src/chat/hidden.js';

const inst = 'https://chat.example.org';
const rotur = { kind: 'remote', id: 'abc-1@rotur.dev', username: 'cardinal@rotur.dev' };
const local = { kind: 'local', id: 'l:5', username: 'ann' };

test('who can be hidden on this device', () => {
  assert.deepEqual(hiddenKeys(rotur, inst), ['abc-1@rotur.dev']);
  assert.deepEqual(hiddenKeys(local, inst, 'example.org'), ['l:5@example.org', `${inst}|l:5`]);
  // Nookara accounts use Nookara's own block; bridged names, webhooks and bots aren't people here
  for (const u of [{ kind: 'velora', id: 'v:7', nookara_id: '7' }, { kind: 'remote', id: 'v:7@nookara.cc' }, { kind: 'bot', id: 'b:1' }, { ...rotur, webhook: true }, null]) assert.deepEqual(hiddenKeys(u, inst), []);
});

test('block, then ignore, then take off', () => {
  let list = setHiddenIn([], rotur, inst, null, 'block');
  assert.equal(hiddenEntry(list, rotur, 'https://elsewhere.example').mode, 'block', 'the same account on another server');
  list = setHiddenIn(list, rotur, inst, null, 'ignore');
  assert.equal(list.length, 1);
  assert.equal(list[0].mode, 'ignore');
  assert.deepEqual(setHiddenIn(list, rotur, inst, null, null), []);
});

test('a local account blocked here matches as the remote account elsewhere, and not a same-numbered one', () => {
  const list = setHiddenIn([], local, inst, 'example.org', 'block');
  assert.ok(hiddenEntry(list, { kind: 'remote', id: 'l:5@example.org' }, 'https://other.example'));
  assert.ok(hiddenEntry(list, local, inst), 'before the domain is known');
  assert.equal(hiddenEntry(list, local, 'https://other.example', 'other.example'), null);
});

test('nookaraName', () => assert.equal(nookaraName({ username: 'nat@nookara.cc' }), 'nat'));
