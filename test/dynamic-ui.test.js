// What the parts of a plugin's page need that isn't drawing (chat/dynamic/core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { addLines, enterButton, fills, inputsFor, keepTyped, problem, relative, startValue, timeText, valueOf } from '../src/chat/dynamic/core.js';

const page = extra => [
  { type: 'input', id: 'free', value: 'x' }, { type: 'button', id: 'go' },
  { type: 'form', id: 'f', children: [{ type: 'card', children: [{ type: 'input', id: 'name', value: '', required: true, min_length: 2 }, { type: 'toggle', id: 'on', value: true }, ...(extra || [])] }, { type: 'button', id: 'cancel', submit: false }, { type: 'button', id: 'save' }] },
];
test('a button sends the inputs of its form, or the ones in no form', () => {
  assert.deepEqual(inputsFor(page(), 'save').map(n => n.id), ['name', 'on']);
  assert.deepEqual(inputsFor(page(), 'go').map(n => n.id), ['free']);
  assert.equal(enterButton(page(), 'name').id, 'save');
  assert.equal(enterButton(page(), 'free'), null);
});
test('what I typed stays when the page is drawn again, unless the plugin gave that input a new value', () => {
  const typed = { name: 'Ann', on: false, gone: 1 }, after = page();
  assert.deepEqual(keepTyped(page(), after, typed), { name: 'Ann', on: false });
  after[2].children[0].children[0].value = 'Bob';
  assert.deepEqual(keepTyped(page(), after, typed), { on: false });
  assert.equal(valueOf(after[2].children[0].children[0], {}), 'Bob');
  assert.deepEqual(keepTyped(page(), [], typed), {});
});
test('values are checked before they go', () => {
  const n = page()[2].children[0].children[0];
  assert.equal(problem(n, ' '), 'This is needed.');
  assert.equal(problem(n, 'a'), 'At least 2 characters.');
  assert.equal(problem(n, 'ab'), null);
  assert.equal(problem({ type: 'number', min: 1, max: 5 }, '9'), 'At most 5.');
  assert.equal(problem({ type: 'number' }, ''), null);
  assert.equal(problem({ type: 'checkboxes', max: 1 }, ['a', 'b']), 'Pick at most 1.');
  assert.equal(problem({ type: 'select', required: true }, ''), 'Pick one.');
  assert.equal(startValue({ type: 'slider', min: 3, max: 5 }), 3);
});
test('log lines: in order, and one that comes again takes its place', () => {
  let l = addLines([], [{ seq: 1, text: 'a' }, { seq: 3, text: 'c' }]);
  l = addLines(l, [{ seq: 2, text: 'b' }, { seq: 3, text: 'C' }, { seq: 4, text: 'd' }]);
  assert.deepEqual(l.map(x => x.text), ['a', 'b', 'C', 'd']);
  assert.deepEqual(addLines(l, [{ seq: 9, text: 'z' }], true).map(x => x.text), ['z']);
});
test('times', () => {
  const now = 1e12;
  assert.equal(relative(now - 90e3, now), '2 minutes ago'); assert.equal(relative(now + 3600e3, now), 'in 1 hour');
  assert.equal(timeText({ style: 'duration', at: now - 65e3 }, now), '1m 05s'); assert.equal(timeText({ style: 'countdown', at: now - 1 }, now), 'over');
  assert.equal(fills([{ type: 'log', tall: true }]), true);
});
