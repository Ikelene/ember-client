import test from 'node:test';
import assert from 'node:assert/strict';
import { systemFirst, sortBots } from '../src/chat/botOrder.js';

// a server's system bot (system: true) is listed first in the slash picker and the message menu, whatever its name sorts as
test('the system bot sorts before every other bot, the rest by name', () => {
  const bots = [{ id: 'b:1', username: 'Mahi' }, { id: 'b:2', username: 'Zeta Camp', system: true }, { id: 'b:3', username: 'Aardvark' }];
  assert.deepEqual(sortBots(bots).map(b => b.id), ['b:2', 'b:3', 'b:1']);
  assert.equal(systemFirst(bots[1], bots[0]), -1);
  assert.equal(systemFirst(bots[0], bots[1]), 1);
  assert.equal(systemFirst(bots[0], bots[2]), 0);
});
