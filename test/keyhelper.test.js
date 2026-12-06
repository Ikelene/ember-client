import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRequest, isAllowedOrigin, sameUser } from '../src/keyhelper/policy.js';

test('only listed sites, never null or look-alikes', () => {
  assert.ok(isAllowedOrigin('https://turbowarp.org'));
  assert.ok(isAllowedOrigin('https://studio.penguinmod.com'));
  for (const o of ['null', 'http://turbowarp.org', 'https://turbowarp.org.evil.com', 'https://evilturbowarp.org', 'https://x.turbowarp.org', '', null, undefined]) assert.equal(isAllowedOrigin(o), false, String(o));
  assert.ok(isAllowedOrigin('http://localhost:8601', ['http://localhost:8601']));
});

test('requests are checked and trimmed to what is used', () => {
  assert.equal(parseRequest({ op: 'keys' }), null);
  assert.equal(parseRequest('x'), null);
  assert.deepEqual(parseRequest({ nk: 'keys', id: 1, op: 'export' }), { id: 1, error: 'bad_request' });
  assert.deepEqual(parseRequest({ nk: 'keys', id: 2, op: 'keys', user: 'Amp', junk: 1 }), { id: 2, op: 'keys', user: 'Amp' });
  assert.deepEqual(parseRequest({ nk: 'keys', id: 3, op: 'hello', user: 'not a name!' }), { id: 3, op: 'hello', user: '' });
});

test('keys only go to the same account', () => {
  assert.ok(sameUser('Nat', 'nat'));
  assert.equal(sameUser('nat', 'amp'), false);
  assert.equal(sameUser('', ''), false);
});
