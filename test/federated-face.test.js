// A nookara.cc account signed in to an Ember server from its own homeserver keeps its Nookara look (compat.js faceId)
import test from 'node:test';
import assert from 'node:assert/strict';
import { faceId } from '../src/compat.js';
import { tagSource } from '../src/chat/serverTagCore.js';

test('faceId: Nookara accounts there, and nookara.cc accounts from elsewhere', () => {
  assert.equal(faceId({ kind: 'velora', nookara_id: '7', id: 'v:7' }), '7');
  assert.equal(faceId({ kind: 'remote', id: 'v:7@nookara.cc' }), '7');
});

test('faceId: nobody else', () => {
  for (const u of [{ kind: 'remote', id: 'v:7@example.org' }, { kind: 'remote', id: 'l:7@nookara.cc' }, { kind: 'remote', id: 'v:7@nookara.cc.evil.example' },
    { kind: 'local', id: 'v:7@nookara.cc' }, { kind: 'bot', id: 'b:7' }, null]) assert.equal(faceId(u), '', JSON.stringify(u));
});

test('a federated nookara.cc member shows the server tag from their Nookara face', () => {
  const tag = { id: 's1', tag: 'BIDEN' };
  const s = { nookaraFaces: { 7: { id: '7', server_tag: tag } } };
  assert.deepEqual(tagSource({ inst: 'https://chat.example.org', kind: 'remote', id: 'v:7@nookara.cc' }, s), tag);
});
