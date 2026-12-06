import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRequest, isAllowedOrigin, makeSites, openedView, MAX_TEXT, MAX_OPEN } from '../src/keyhelper/policy.js';

test('only listed sites, never null or look-alikes', () => {
  assert.ok(isAllowedOrigin('https://turbowarp.org'));
  assert.ok(isAllowedOrigin('https://studio.penguinmod.com'));
  for (const o of ['null', 'http://turbowarp.org', 'https://turbowarp.org.evil.com', 'https://evilturbowarp.org', 'https://x.turbowarp.org', '', null, undefined]) assert.equal(isAllowedOrigin(o), false, String(o));
  assert.ok(isAllowedOrigin('http://localhost:8601', ['http://localhost:8601']));
});

test('requests are checked and trimmed to what is used', () => {
  assert.equal(parseRequest({ op: 'seal' }), null);
  assert.equal(parseRequest('x'), null);
  assert.deepEqual(parseRequest({ nk: 'keys', id: 1, op: 'export' }), { id: 1, error: 'bad_request' });
  assert.equal(parseRequest({ nk: 'keys', id: 1, op: 'seal', to: 'a b', text: 'hi' }).error, 'bad_request');
  assert.equal(parseRequest({ nk: 'keys', id: 1, op: 'seal', to: 'amp', text: 'x'.repeat(MAX_TEXT + 1) }).error, 'bad_request');
  const s = parseRequest({ nk: 'keys', id: 2, op: 'seal', to: ' Amp ', text: 'hi', fresh: 'yes', junk: 1 });
  assert.deepEqual(s, { id: 2, op: 'seal', to: 'Amp', text: 'hi', fresh: false, user: '' });
  const o = parseRequest({ nk: 'keys', id: 3, op: 'open', messages: [{ id: 1, enc: { ct: 'x' }, from: 'a', from_id: 1, to_id: 2, extra: 'no' }, { id: 2 }, null] });
  assert.deepEqual(o.messages, [{ id: 1, from: 'a', from_id: 1, to_id: 2, edited_at: null, enc: { ct: 'x' } }]);
  assert.equal(parseRequest({ nk: 'keys', id: 4, op: 'open', messages: new Array(MAX_OPEN + 1).fill({}) }).error, 'bad_request');
});

test('approvals are per site and per account, and can be taken back', () => {
  const mem = new Map();
  const sites = makeSites({ getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  assert.equal(sites.approved('https://turbowarp.org', 'nat'), false);
  sites.approve('https://turbowarp.org', 'Nat');
  assert.equal(sites.approved('https://turbowarp.org', 'nat'), true);
  assert.equal(sites.approved('https://turbowarp.org', 'someone'), false);
  assert.equal(sites.approved('https://penguinmod.com', 'nat'), false);
  sites.revoke('https://turbowarp.org');
  assert.equal(sites.approved('https://turbowarp.org', 'nat'), false);
});

test('an opened message gives back text only', () => {
  assert.deepEqual(openedView({ id: 5, body: 'hi', enc: { wraps: {} }, sealed: { state: 'open', signature: 'valid', files: [], wire: 'hi', quote: null } }), { id: 5, state: 'open', body: 'hi', signature: 'valid', files: [] });
  assert.deepEqual(openedView({ id: 6, body: '', sealed: { state: 'failed' } }), { id: 6, state: 'failed', body: '', signature: 'none', files: [] });
});
