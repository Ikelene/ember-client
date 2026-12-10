// What the parts of a plugin's page need that isn't drawing (chat/dynamic/core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { niceTicks, formatValue, extent, labelStep, compact } from '../src/chat/dynamic/chartMath.js';
import { bestUnit, fromInput, lengthText, toInput } from '../src/chat/dynamic/core.js';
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

test('pickers, duration and date inputs: start values and what is wrong', () => {
  const multi = { type: 'select', multiple: true, source: 'roles', min: 1, max: 2, value: ['a'] };
  assert.deepEqual(startValue(multi), ['a']);
  assert.equal(problem({ ...multi, value: [] }, []), 'Pick at least one.');
  assert.equal(problem(multi, ['a', 'b', 'c']), 'Pick at most 2.');
  assert.equal(problem(multi, ['a']), null);
  assert.equal(problem({ type: 'select', source: 'channels', required: true }, ''), 'Pick one.');
  const d = { type: 'duration', min: 3600, max: 604800 };
  assert.equal(problem(d, 60), 'At least 1 hours.'); assert.equal(problem(d, 1e7), 'At most 1 weeks.'); assert.equal(problem(d, 7200), null); assert.equal(problem({ type: 'duration' }, ''), null);
  assert.equal(problem({ type: 'duration', required: true }, ''), 'This is needed.');
  assert.equal(problem({ type: 'datetime', mode: 'time' }, 90000), 'This needs to be a time of day.');
  assert.equal(problem({ type: 'datetime', min: 100 }, 50), 'That is too early.');
  assert.equal(startValue({ type: 'duration' }), '');
});
test('duration units and date text', () => {
  assert.equal(bestUnit(7200), 'hours'); assert.equal(bestUnit(172800), 'days'); assert.equal(bestUnit(1209600), 'weeks'); assert.equal(bestUnit(90, ['minutes', 'hours']), 'minutes'); assert.equal(bestUnit(0), 'hours');
  assert.equal(lengthText(7200), '2 hours'); assert.equal(lengthText(90), '90 seconds');
  assert.equal(toInput('time', 3661), '01:01'); assert.equal(fromInput('time', '01:01'), 3660); assert.equal(fromInput('time', ''), '');
  const at = new Date(2026, 11, 8, 14, 30).getTime();
  assert.equal(toInput('datetime', at), '2026-12-08T14:30'); assert.equal(toInput('date', at), '2026-12-08'); assert.equal(fromInput('datetime', '2026-12-08T14:30'), at);
  assert.equal(fromInput('date', '2026-12-08'), new Date(2026, 11, 8).getTime());
});
test('chart maths: nice ticks, number text, stacking', () => {
  assert.deepEqual(niceTicks(0, 97, 5).ticks, [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(niceTicks(0, 1, 4).ticks, [0, 0.5, 1]);
  assert.equal(niceTicks(5, 5).ticks.length > 1, true);
  assert.deepEqual(niceTicks(-30, 70, 5).ticks, [-40, -20, 0, 20, 40, 60, 80]);
  assert.equal(compact(1500), '1500'); assert.equal(compact(15000), '15k'); assert.equal(compact(2500000), '2.5M');
  assert.equal(formatValue(42, 'percent'), '42%'); assert.equal(formatValue(3 * 3600 + 12 * 60, 'duration'), '3h 12m'); assert.equal(formatValue(45, 'duration'), '45s'); assert.equal(formatValue(1234.567, 'number', true), '1234.57');
  const e = extent([{ values: [1, 2] }, { values: [3, -1] }], 2, { stacked: true });
  assert.deepEqual(e.parts[1], [[1, 4], [0, -1]]); assert.equal(e.hi, 4); assert.equal(e.lo, -1);
  assert.equal(extent([{ values: [5, 9] }], 2).hi, 9);
  assert.equal(labelStep(10, 500, 40), 1); assert.equal(labelStep(100, 500, 40), 8);
});

test('large countdown: clock tiles with seconds, days only when there are any', async () => {
  const { clockParts } = await import('../src/chat/dynamic/core.js');
  const now = 1_800_000_000_000;
  const at = now + ((2 * 24 + 4) * 3600 + 12 * 60 + 9) * 1000;
  assert.deepEqual(clockParts({ style: 'countdown', at }, now), [{ v: '2', u: 'days' }, { v: '04', u: 'hours' }, { v: '12', u: 'min' }, { v: '09', u: 'sec' }]);
  assert.deepEqual(clockParts({ style: 'countdown', at: now + 65_000 }, now).map(p => p.v), ['00', '01', '05']);
  assert.equal(clockParts({ style: 'countdown', at: now - 1 }, now), null);
  assert.equal(clockParts({ style: 'relative', at }, now), null);
  assert.equal(clockParts({ style: 'duration', at: now - 86_400_000 }, now)[0].u, 'day');
});
