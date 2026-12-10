import test from 'node:test';
import assert from 'node:assert/strict';
import { botCustomOf, withBotNotice } from '../src/chat/botStatus.js';

test("a bot's custom status shows only while it's online", () => {
  const mahi = { kind: 'bot', id: 'b:32', presence: 'online', custom_status: '\u{1F380} ikelene.net' };
  assert.equal(botCustomOf(mahi), '\u{1F380} ikelene.net');
  assert.equal(botCustomOf({ ...mahi, presence: 'offline' }), null);
  assert.equal(botCustomOf({ ...mahi, custom_status: '  ' }), null);
  assert.equal(botCustomOf({ ...mahi, kind: 'local' }), null, 'people get theirs from Nookara');
  assert.equal(botCustomOf(null), null);
});

test('every chat_presence notice for a bot sets or clears its custom status', () => {
  const mahi = { kind: 'bot', id: 'b:32', presence: 'online', custom_status: 'old' };
  assert.equal(withBotNotice(mahi, { custom_status: 'new' }).custom_status, 'new');
  assert.equal(withBotNotice(mahi, { presence: 'online' }).custom_status, undefined);
  const person = { kind: 'local', id: 'l:1' };
  assert.equal(withBotNotice(person, { custom_status: 'x' }), person);
});
