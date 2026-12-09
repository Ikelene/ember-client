// Server tags (serverTagCore.js, ServerTag.jsx): what a typed tag becomes, whose tag goes on a name, the invite code in Nookara's
// invite link, and that a live user_update carries the tag (null takes it off).
import test from 'node:test';
import assert from 'node:assert/strict';
import { typedTag, tagSource, inviteCodeOf, okTag } from '../src/chat/serverTagCore.js';
import { applyUserUpdate } from '../src/chat/userUpdate.js';

const tag = { id: 'abcdef0123456789:s1', sid: 's1', home: 'nookara.cc', home_url: 'https://chat.nookara.cc', tag: 'NK', icon_url: 'https://chat.nookara.cc/i.png' };

test('typing a tag: capitals, letters and digits only, 6 at most, needs a letter', () => {
  assert.deepEqual(typedTag('nook'), { tag: 'NOOK', ok: true });
  assert.deepEqual(typedTag('a b-c!'), { tag: 'ABC', ok: true });
  assert.deepEqual(typedTag('abcdefgh'), { tag: 'ABCDEF', ok: true });
  assert.deepEqual(typedTag('123'), { tag: '123', ok: false });
  assert.deepEqual(typedTag(''), { tag: '', ok: true }); // (empty = remove it)
  assert.equal(okTag(tag), true);
  assert.equal(okTag({ ...tag, tag: '<script>' }), false);
  assert.equal(okTag(null), false);
});

test('whose tag: the person, else their Nookara face, else their profile; never bots, bridged people or local accounts', () => {
  const s = { nookaraFaces: { 5: { id: '5', server_tag: tag } }, people: { ann: { username: 'ann', server_tag: tag } } };
  assert.equal(tagSource({ username: 'x', server_tag: tag }, s), tag);
  assert.equal(tagSource({ username: 'ann', server_tag: null }, s), null); // (the person object says none: that wins)
  assert.equal(tagSource({ username: 'ann' }, s), tag);
  assert.equal(tagSource({ inst: 'https://chat.nookara.cc', kind: 'nookara', id: 'v:5', nookara_id: '5', username: 'z' }, s), tag);
  assert.equal(tagSource({ inst: 'https://chat.nookara.cc', kind: 'local', id: 'l:5', username: 'z' }, s), null);
  assert.equal(tagSource({ username: 'ann', bot: true }, s), null);
  assert.equal(tagSource({ username: 'ann', bridge: { platform: 'discord' } }, s), null);
});

test('invite code out of the link Nookara hands out', () => {
  assert.equal(inviteCodeOf('https://ember.nookara.cc/#/i/https%3A%2F%2Fchat.nookara.cc/invite/Ab3dEf9h'), 'Ab3dEf9h');
  assert.equal(inviteCodeOf('https://example.com/'), null);
  assert.equal(inviteCodeOf(null), null);
});

test('a live user_update puts the tag on (and takes it off) everywhere Ember keeps the person', () => {
  const st = { me: { id: '1', username: 'me' }, people: { ann: { id: '2', username: 'ann' } }, nookaraFaces: { 2: { id: '2', username: 'ann' } }, members: {}, msgs: {}, friends: [], dms: [], groups: [], presence: {}, nookaraNames: {} };
  const on = applyUserUpdate(st, { user: { id: '2', username: 'ann', server_tag: tag }, changed: ['server_tag'] });
  assert.deepEqual(on.people.ann.server_tag, tag);
  assert.deepEqual(on.nookaraFaces[2].server_tag, tag);
  const off = applyUserUpdate(on, { user: { id: '2', username: 'ann', server_tag: null }, changed: ['server_tag'] });
  assert.equal(off.people.ann.server_tag, null);
  assert.equal(off.nookaraFaces[2].server_tag, null);
  const same = applyUserUpdate(on, { user: { id: '2', username: 'ann', color: '#fff' }, changed: ['color'] }); // (no server_tag in it: left alone)
  assert.deepEqual(same.people.ann.server_tag, tag);
});
