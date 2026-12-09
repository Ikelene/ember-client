import test from 'node:test';
import assert from 'node:assert/strict';
import { requestKey, requestCards, splitNotifs, dmRequestLine } from '../src/chat/inboxRequests.js';

const friend = { id: 1, kind: 'friend_request', data: { from_username: 'Milo' } };
const far = { id: 2, kind: 'friend_request', data: { from_id: 'u_9@b.example' } };
const dm = { id: 3, kind: 'dm_request', body: '@bea wants to message you.' };
const other = { id: 4, kind: 'friend_accepted', title: 'Friend request accepted', data: { by: 'milo' } };

test('who a request notification is about', () => {
  assert.deepEqual([friend, far, dm, other].map(requestKey), ['f:milo', 'r:u_9@b.example', 'd:bea', null]);
});

test('a request shows as a card, not as a notification too; an answered one is done', () => {
  const cards = requestCards({ friends: [{ id: 7, from_username: 'milo', created_at: '2026-12-01T00:00:00Z' }], dms: [{ id: '8', username: 'Bea', created_at: '2026-12-02T00:00:00Z' }] });
  assert.deepEqual(cards.map(c => c.key), ['d:bea', 'f:milo']);
  const all = new Set(['1', '2', '3', '4']);
  assert.deepEqual(splitNotifs([friend, far, dm, other], cards, all), { list: [other], done: [2] });
});

test('nothing is called answered before the requests loaded, or when it came in after they were asked for', () => {
  assert.deepEqual(splitNotifs([friend, other], null, new Set(['1'])), { list: [other], done: [] });
  assert.deepEqual(splitNotifs([friend], [], new Set()), { list: [], done: [] });
});

test('a request notification that does not say who stays a notification', () => {
  const odd = { id: 5, kind: 'dm_request', body: 'Someone wants to message you.' };
  assert.deepEqual(splitNotifs([odd], [], new Set(['5'])).list, [odd]);
});

test('a message request card says what they sent', () => {
  assert.equal(dmRequestLine({ messages: 0 }), '');
  assert.equal(dmRequestLine({ messages: 1, preview: 'hi  there ' + String.fromCharCode(10) + 'friend' }), 'hi there friend');
  assert.equal(dmRequestLine({ messages: 3, preview: 'yo' }), 'yo (3 messages)');
  assert.equal(dmRequestLine({ messages: 1, encrypted: true }), 'Sent you a message');
  assert.equal(dmRequestLine({ messages: 4, encrypted: true }), 'Sent you 4 messages');
  assert.equal(requestCards({ dms: [{ id: '7', username: 'Bea', messages: 2, preview: 'hey', created_at: 5 }] })[0].note, 'hey (2 messages)');
});
