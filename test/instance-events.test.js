// A homeserver's events only reach Ember's handlers when store.js lists them (INSTANCE_EVENTS). chat_read_sync was missing there,
// so a channel read on one device stayed unread on the others
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../src/chat/store.js', import.meta.url), 'utf8');
const listed = new Set([.../const INSTANCE_EVENTS = new Set\(\[([^\]]*)\]/.exec(src)[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
const body = src.slice(src.indexOf('function onEvent('), src.indexOf('function addMessage('));
// Nookara's own socket only, or handled before this list (instances.js)
const ELSEWHERE = new Set(['chat_ready', 'chat_settings_changed']);

test('every chat event Ember handles is let through from a homeserver', () => {
  const handled = [...body.matchAll(/case '(chat_[a-z_]+)'/g)].map(m => m[1]);
  assert.ok(handled.includes('chat_read_sync') && handled.length > 20);
  assert.deepEqual(handled.filter(t => !listed.has(t) && !ELSEWHERE.has(t)), []);
});