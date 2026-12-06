// The controls an app puts on my status (chat/activityUi.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { activityLine, playhead, splitUi } from '../src/chat/activityUi.js';

const b = (id, x) => ({ type: 'button', id, label: id, icon: 'play', ...x });
test('the first icon buttons go on the row, everything else behind the arrow', () => {
  const s = splitUi([b('back'), b('play'), { type: 'text', text: 'hi' }, b('next'), b('more'), b('plain', { icon: undefined })]);
  assert.deepEqual(s.quick.map(n => n.id), ['back', 'play', 'next']);
  assert.deepEqual(s.rest.map(n => n.id || n.type), ['text', 'more', 'plain']);
  assert.deepEqual(splitUi(undefined), { quick: [], rest: [] });
});
test('a button that sends inputs stays next to them', () => {
  const s = splitUi([{ type: 'slider', id: 'v' }, b('set'), b('play', { submit: false })]);
  assert.deepEqual([s.quick.map(n => n.id), s.rest.map(n => n.id)], [['play'], ['v', 'set']]);
  assert.deepEqual(splitUi([{ type: 'form', id: 'f', children: [{ type: 'slider', id: 'v' }] }, b('play')]).quick.map(n => n.id), ['play']);
});
test('the clock of a song: counted on from what the app said, still while paused', () => {
  const a = { duration: 1000, progress: 100, progress_at: 5000 };
  assert.equal(playhead(a, 5300), 400);
  assert.equal(playhead(a, 99999), 1000);
  assert.equal(playhead({ ...a, paused: true }, 5300), 100);
  assert.equal(playhead({ duration: 1000, since: 5000 }, 5200), 200);
  assert.equal(playhead({}, 5), 0);
});
test('the line under the name', () => {
  assert.equal(activityLine({ type: 'listening', details: 'Someone' }, 'Listening to'), 'Someone');
  assert.equal(activityLine({ type: 'playing', name: 'Game', app: 'Hyperfocus' }, 'Playing'), 'Playing');
  assert.equal(activityLine({ name: 'Roblox', app: 'Bonfire' }), 'Playing');
  assert.equal(activityLine({ type: 'listening', name: 'Song', app: 'Spotify' }, 'Listening to'), 'Listening to via Spotify');
});
