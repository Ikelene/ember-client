// the quick reaction row only ranks emojis it can draw (an originChats server's raw <emoji:host/id> showed as text)
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
globalThis.dispatchEvent = () => true;
const { recordReaction, frequentReactions, DEFAULT_REACTIONS } = await import('../src/chat/reactionUsage.js');

test('raw originChats emoji keys never rank, and old saved ones are dropped', () => {
  for (const e of ['<emoji:chats.mistium.com/1>', 'originChats://chats.mistium.com/emojis/1', '⭐']) recordReaction('a', e);
  assert.deepEqual(frequentReactions('a'), DEFAULT_REACTIONS);
  recordReaction('a', '<:wave:e0123456789>'); recordReaction('a', '🦊');
  assert.deepEqual(frequentReactions('a', 2).sort(), ['<:wave:e0123456789>', '🦊'].sort());
  store.set('ember.reaction-usage.v1:b', JSON.stringify([{ emoji: '<emoji:chats.mistium.com/1>', count: 9, last: 1 }, { emoji: '🌱', count: 2, last: 1 }]));
  assert.deepEqual(frequentReactions('b', 2), ['🌱', '👍']);
});
