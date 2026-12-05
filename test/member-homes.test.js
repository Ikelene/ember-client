import test from 'node:test';
import assert from 'node:assert/strict';
import { homeOfMember, nameClashes } from '../src/chat/memberHomes.js';

test('where a member comes from', () => {
  assert.equal(homeOfMember({ kind: 'remote', domain: 'rotur.dev' }), 'rotur.dev');
  assert.equal(homeOfMember({ kind: 'remote', id: 'abc@Chat.Example.org' }), 'chat.example.org');
  assert.equal(homeOfMember({ kind: 'nookara' }, 'chat.nookara.cc'), 'nookara.cc');
  assert.equal(homeOfMember({ kind: 'velora' }, 'chat.nookara.cc'), 'nookara.cc');
  assert.equal(homeOfMember({ kind: 'local' }, 'chat.nookara.cc'), 'chat.nookara.cc');
});

test('only names that clash get a label', () => {
  const ms = [
    { username: 'baron', kind: 'nookara' },
    { username: 'sophie', kind: 'nookara', display_name: 'Sophie' },
    { username: 'sophie@rotur.dev', kind: 'remote', domain: 'rotur.dev', display_name: 'Sophie' },
  ];
  const c = nameClashes(ms, m => m.display_name || m.username, 'chat.nookara.cc');
  assert.equal(c.has('baron'), false);
  assert.equal(c.get('sophie'), 'nookara.cc');
  assert.equal(c.get('sophie@rotur.dev'), 'rotur.dev');
});

test('same name on the same homeserver: their usernames', () => {
  const ms = [{ username: 'a', kind: 'local', display_name: 'Sam' }, { username: 'b', kind: 'local', display_name: 'sam' }];
  const c = nameClashes(ms, m => m.display_name, 'x.org');
  assert.equal(c.get('a'), '@a');
  assert.equal(c.get('b'), '@b');
});
