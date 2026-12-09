// Name looks (nameLook.jsx, Nookara profile-cosmetics.js): a live user_update carries the font / animation / gradient,
// and null clears them everywhere Ember keeps a copy of the person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyUserUpdate } from '../src/chat/userUpdate.js';

const font = { name: 'Pacifico', file: 'https://cdn.nookara.cc/uploads/fonts/names/pacifico.woff2' };
const grad = { angle: 90, stops: ['#ff0080', '#7928ca'] };
const mk = () => ({
  me: { id: '1', username: 'me' },
  people: { ann: { id: '2', username: 'ann', color: '#aa0000' } },
  nookaraFaces: { 2: { id: '2', username: 'ann', color: '#aa0000' } },
  members: {}, msgs: {}, friends: [], dms: [], groups: [], presence: {}, nookaraNames: {},
});

test('a user_update with a look puts it on the person', () => {
  const s = applyUserUpdate(mk(), { user: { id: '2', username: 'ann', color: '#ff0080', name_font: font, name_effect: 'wave', color_gradient: grad }, changed: ['name_font', 'cosmetics'] });
  assert.deepEqual(s.people.ann.name_font, font);
  assert.equal(s.people.ann.name_effect, 'wave');
  assert.deepEqual(s.people.ann.color_gradient, grad);
  assert.equal(s.people.ann.color, '#ff0080');
});

test('null clears an old look; a payload without the keys leaves it', () => {
  let s = applyUserUpdate(mk(), { user: { id: '2', username: 'ann', name_font: font, name_effect: 'glow', color_gradient: grad }, changed: [] });
  s = applyUserUpdate(s, { user: { id: '2', username: 'ann', bio: 'hi' }, changed: ['bio'] });
  assert.equal(s.people.ann.name_effect, 'glow', 'untouched without the keys');
  s = applyUserUpdate(s, { user: { id: '2', username: 'ann', name_font: null, name_effect: null, color_gradient: null }, changed: ['cosmetics'] });
  assert.equal(s.people.ann.name_font, null);
  assert.equal(s.people.ann.name_effect, null);
  assert.equal(s.people.ann.color_gradient, null);
});

// 'inherit' is not allowed inside a font-family list: the browser drops the whole declaration and no name font shows
test('name fonts use a valid font-family fallback', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/chat/nameLook.jsx', import.meta.url), 'utf8');
  const lists = [...src.matchAll(/fontFamily = `([^`]*)`/g)].map(m => m[1]);
  assert.ok(lists.length > 0);
  for (const l of lists) assert.ok(!/inherit|initial|unset/.test(l), l);
});
